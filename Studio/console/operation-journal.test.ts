import {describe,expect,test} from 'bun:test';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {createMemoryOperationJournal,createOperationJournal,validateReceipt,type ManualResolution,type OperationReceipt} from './operation-journal';

const owner='a'.repeat(64);
const admin='11111111-2222-4333-8444-555555555555';
function receiptFixture(id=randomBytes(24).toString('hex'),ownerId=owner):OperationReceipt{
 const at=new Date().toISOString();
 return {schemaVersion:1,id,ownerId,scope:'items',status:'prepared',request:{action:'itemAdd',characterName:'Hero'},review:{id,scope:'items',title:'Add Item'},
  identity:{accountName:'hero01',accountId:'22222222-3333-4444-8555-666666666666',characterName:'Hero',characterId:'33333333-4444-4555-8666-777777777777'},createdAt:at,updatedAt:at};
}
const manual=(from:ManualResolution['from'],outcome:ManualResolution['outcome']='not_applied',note='Comprobado en el Inventory'):ManualResolution=>({outcome,from,principalId:admin,note});

describe('manual resolution transitions',()=>{
 test('dispatched, uncertain and applied receipts block and only a manual resolution closes a missing receipt',async()=>{
  for(const path of [['dispatched'],['dispatched','uncertain'],['dispatched','applied']] as const){
   const journal=createMemoryOperationJournal(),receipt=receiptFixture();
   await journal.transaction(async tx=>{
    await tx.create(receipt);
    for(const status of path)await tx.transition(receipt.id,status);
    expect(()=>tx.assertClear()).toThrow();
    const from=path.at(-1)!;
    if(from!=='applied')await expect(tx.transition(receipt.id,'resolved','applied')).rejects.toThrow('Illegal');
    await expect(tx.transition(receipt.id,'resolved','manual')).rejects.toThrow('Illegal');
    await expect(tx.transition(receipt.id,'resolved','manual',manual(from==='applied'?'dispatched':'applied'))).rejects.toThrow('Illegal');
    await expect(tx.transition(receipt.id,'resolved','applied',manual(from))).rejects.toThrow('Illegal');
    const resolved=await tx.transition(receipt.id,'resolved','manual',manual(from));
    expect(resolved.status).toBe('resolved');expect(resolved.resolution).toBe('manual');expect(resolved.manual).toEqual(manual(from));
    expect(()=>tx.assertClear()).not.toThrow();
    await expect(tx.transition(receipt.id,'resolved','manual',manual('dispatched'))).rejects.toThrow('Illegal');
    const status=tx.maintenance(owner);expect(status.terminalRecords).toBe(1);expect(status.canArchive).toBe(true);
    expect(tx.history(owner).items[0]).toMatchObject({status:'resolved',resolution:'manual',manualOutcome:'not_applied'});
   });
  }
 });
 test('prepared receipts and bad notes or principals are refused',async()=>{
  const journal=createMemoryOperationJournal(),receipt=receiptFixture();
  await journal.transaction(async tx=>{
   await tx.create(receipt);
   await expect(tx.transition(receipt.id,'resolved','manual',manual('dispatched'))).rejects.toThrow('Illegal');
   await tx.transition(receipt.id,'dispatched');
   for(const bad of [{...manual('dispatched'),note:'abc'},{...manual('dispatched'),note:'x'.repeat(201)},{...manual('dispatched'),note:'línea\nnueva'},{...manual('dispatched'),note:' espacios '},
    {...manual('dispatched'),principalId:'00000000-0000-0000-0000-000000000000'},{...manual('dispatched'),outcome:'maybe'},{...manual('dispatched'),extra:1}] as any[])
    await expect(tx.transition(receipt.id,'resolved','manual',bad)).rejects.toThrow('Illegal');
   expect(tx.get(receipt.id,owner)!.status).toBe('dispatched');
  });
 });
 test('a stored receipt with a manual field but no manual resolution is invalid',()=>{
  const receipt={...receiptFixture(),status:'resolved',resolution:'applied',manual:manual('applied')} as OperationReceipt;
  expect(()=>validateReceipt(receipt)).toThrow();
  expect(()=>validateReceipt({...receipt,resolution:'manual'})).not.toThrow();
  expect(()=>validateReceipt({...receipt,resolution:'manual',manual:undefined})).toThrow();
 });
 test('the largest manual resolution fits in the space an uncertain receipt reserves',async()=>{
  const journal=createMemoryOperationJournal(),receipt=receiptFixture();
  await journal.transaction(async tx=>{
   await tx.create(receipt);await tx.transition(receipt.id,'dispatched');await tx.transition(receipt.id,'uncertain');
   expect(tx.maintenance(owner).reservedBytes).toBe(1024);
   const event={sequence:999999,previous:'f'.repeat(64),event:{kind:'transition',id:receipt.id,status:'resolved',updatedAt:new Date().toISOString(),resolution:'manual',manual:manual('uncertain','not_applied','ñ'.repeat(200))},mac:'f'.repeat(64)};
   expect(Buffer.byteLength(JSON.stringify(event)+'\n')).toBeLessThanOrEqual(1024);
  });
 });
});

describe('durable journal replay',()=>{
 test('a manual resolution survives restart and keeps Studio unblocked',async()=>{
  const directory=await mkdtemp(join(tmpdir(),'studio-journal-'));
  try{
   const receipt=receiptFixture(),blocked=receiptFixture();
   const first=createOperationJournal(directory);
   await first.transaction(async tx=>{
    await tx.create(receipt);await tx.transition(receipt.id,'dispatched');await tx.transition(receipt.id,'uncertain');
    await tx.transition(receipt.id,'resolved','manual',manual('uncertain','applied'));
    await tx.create(blocked);await tx.transition(blocked.id,'dispatched');
   });
   const second=createOperationJournal(directory);
   await second.transaction(async tx=>{
    expect(tx.get(receipt.id,owner)).toMatchObject({status:'resolved',resolution:'manual',manual:manual('uncertain','applied')});
    expect(()=>tx.assertClear()).toThrow();
    expect(tx.pending(owner).items.map(row=>row.id)).toEqual([blocked.id]);
    await tx.transition(blocked.id,'resolved','manual',manual('dispatched'));
   });
   const third=createOperationJournal(directory);
   await third.transaction(async tx=>{
    expect(()=>tx.assertClear()).not.toThrow();
    expect(tx.get(blocked.id,owner)!.manual).toEqual(manual('dispatched'));
    const status=tx.maintenance(owner);expect(status.unresolvedRecords).toBe(0);
    await tx.archive(owner,status.fingerprint);
   });
   // Archived manual resolutions replay from the archive as terminal records.
   await createOperationJournal(directory).transaction(tx=>{expect(tx.history(owner).items.every(row=>row.archived&&row.resolution==='manual')).toBe(true);});
   expect((await readFile(join(directory,'events.jsonl'),'utf8')).split('\n').filter(Boolean).length).toBe(7);
  }finally{await rm(directory,{recursive:true,force:true});}
 });
});
