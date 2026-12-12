import {describe,expect,test} from 'bun:test';
import {randomBytes} from 'node:crypto';
import {createMemoryOperationJournal,type OperationJournal,type OperationReceipt} from './operation-journal';
import {boundedSaved,handleManualResolution,type ManualReviews} from './operation-manual';

const owner='b'.repeat(64);
const principal='11111111-2222-4333-8444-555555555555',configuration='99999999-2222-4333-8444-555555555555';
const administrator={role:'Administrator',principalId:principal,configurationId:configuration,cookieKey:'c'.repeat(64)};
const json=(body:any,status=200)=>Response.json(body,{status});
function receiptFixture():OperationReceipt{
 const id=randomBytes(24).toString('hex'),at=new Date().toISOString();
 return {schemaVersion:1,id,ownerId:owner,scope:'items',status:'prepared',request:{action:'itemAdd',characterName:'Hero'},review:{id,scope:'items',title:'Add Item',before:{level:1},after:{level:2}},
  identity:{accountName:'hero01',accountId:'22222222-3333-4444-8555-666666666666',characterName:'Hero',characterId:'33333333-4444-4555-8666-777777777777'},createdAt:at,updatedAt:at};
}
async function blocked(journal:OperationJournal,...path:('dispatched'|'uncertain'|'applied')[]){
 const receipt=receiptFixture();
 await journal.transaction(async tx=>{await tx.create(receipt);for(const status of path)await tx.transition(receipt.id,status);});
 return receipt;
}
// Manual resolution needs the receipt to be at least 10 minutes old; tests run 11 minutes "later".
const settled=()=>Date.now()+11*60_000;
function setup({access=administrator as any,session='s1'}={}){
 const journal=createMemoryOperationJournal(),reviews:ManualReviews=new Map();let currentAccess=access,pendingAudit:number|null=0,clock=settled;
 const call=async(path:string,body:any,options:{session?:string,readOnly?:boolean}={})=>{
  const response=await handleManualResolution(new Request('http://127.0.0.1:8091/api/operations/manual/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),{
   journal,reviews,session:options.session??session,ownerId:owner,json,readOnly:options.readOnly,now:()=>clock(),
   readAccess:async()=>currentAccess,readContext:async()=>({saved:{level:1},savedCheck:'not_applicable',audit:[],pendingAudit}),
  });
  return {status:response.status,body:await response.json() as any};
 };
 return {journal,reviews,call,setAccess:(value:any)=>{currentAccess=value;},setPendingAudit:(value:number|null)=>{pendingAudit=value;},setClock:(value:()=>number)=>{clock=value;}};
}

describe('manual resolution review',()=>{
 test('review shows the receipt and saved state; apply records the decision once',async()=>{
  const {journal,call}=setup(),receipt=await blocked(journal,'dispatched','uncertain');
  const preview=await call('preview',{id:receipt.id});
  expect(preview.status).toBe(200);
  expect(preview.body.review).toMatchObject({id:receipt.id,status:'uncertain',title:'Add Item',saved:{level:1},intended:{before:{level:1},after:{level:2}}});
  expect(preview.body.review.token).toMatch(/^[a-f0-9]{64}$/);
  const body={token:preview.body.review.token,id:receipt.id,outcome:'applied',note:'  Item visto en el Inventory  '};
  const applied=await call('apply',body);
  expect(applied.body.operation).toMatchObject({status:'resolved',resolution:'manual',manual:{outcome:'applied',from:'uncertain',principalId:principal,note:'Item visto en el Inventory'}});
  await expect(call('apply',body)).rejects.toThrow('consumió');
  await journal.transaction(tx=>expect(()=>tx.assertClear()).not.toThrow());
 });
 test('non-Administrators cannot review or apply',async()=>{
  const {journal,call,setAccess}=setup({access:{...administrator,role:'Operator'}}),receipt=await blocked(journal,'dispatched');
  await expect(call('preview',{id:receipt.id})).rejects.toThrow('Administrator');
  setAccess(administrator);
  const preview=await call('preview',{id:receipt.id});
  setAccess({...administrator,role:'Operator'});
  await expect(call('apply',{token:preview.body.review.token,id:receipt.id,outcome:'not_applied',note:'No llegó a OpenMU'})).rejects.toThrow('Administrator');
  await journal.transaction(tx=>expect(tx.get(receipt.id,owner)!.status).toBe('dispatched'));
 });
 test('the token is bound to the receipt, its state, the session and the reviewing Administrator',async()=>{
  const {journal,call,setAccess}=setup(),first=await blocked(journal,'dispatched'),second=await blocked(journal,'dispatched');
  const note={outcome:'not_applied',note:'Revisado en Auditoría'};
  let token=(await call('preview',{id:first.id})).body.review.token;
  await expect(call('apply',{token,id:second.id,...note})).rejects.toThrow('venció');
  // A failed attempt consumes the token.
  await expect(call('apply',{token,id:first.id,...note})).rejects.toThrow('venció');
  token=(await call('preview',{id:first.id})).body.review.token;
  await expect(call('apply',{token,id:first.id,...note},{session:'s2'})).rejects.toThrow('venció');
  token=(await call('preview',{id:first.id})).body.review.token;
  setAccess({...administrator,principalId:'44444444-2222-4333-8444-555555555555'});
  await expect(call('apply',{token,id:first.id,...note})).rejects.toThrow('acceso');
  setAccess(administrator);
  token=(await call('preview',{id:first.id})).body.review.token;
  await journal.transaction(tx=>tx.transition(first.id,'uncertain'));
  await expect(call('apply',{token,id:first.id,...note})).rejects.toThrow('cambió');
  await journal.transaction(tx=>expect(tx.get(first.id,owner)!.status).toBe('uncertain'));
 });
 test('applied receipts can be resolved manually; non-blocking ones and invalid input are refused',async()=>{
  const {journal,call}=setup(),applied=await blocked(journal,'dispatched','applied');
  const token=(await call('preview',{id:applied.id})).body.review.token;
  for(const bad of [{outcome:'maybe',note:'Revisado a mano'},{outcome:'applied',note:'abc'},{outcome:'applied',note:'dos\nlíneas'}])
   await expect(call('apply',{token,id:applied.id,...bad})).rejects.toThrow();
  const fresh=(await call('preview',{id:applied.id})).body.review.token;
  expect((await call('apply',{token:fresh,id:applied.id,outcome:'applied',note:'El jugador ya jugó'})).body.operation.manual.from).toBe('applied');
  await expect(call('preview',{id:applied.id})).rejects.toThrow('no está bloqueando');
  const prepared=receiptFixture();await journal.transaction(tx=>tx.create(prepared));
  await expect(call('preview',{id:prepared.id})).rejects.toThrow('no está bloqueando');
  await expect(call('preview',{id:prepared.id,extra:1})).rejects.toThrow('exacta');
 });
 test('preview mode is read-only and cancel discards the token',async()=>{
  const {journal,call,reviews}=setup(),receipt=await blocked(journal,'dispatched');
  expect((await call('preview',{id:receipt.id},{readOnly:true})).status).toBe(403);
  const token=(await call('preview',{id:receipt.id})).body.review.token;
  expect(reviews.size).toBe(1);
  await call('cancel',{token});
  expect(reviews.size).toBe(0);
  await expect(call('apply',{token,id:receipt.id,outcome:'applied',note:'Revisado a mano'})).rejects.toThrow('venció');
 });
 test('a receipt younger than 10 minutes cannot be resolved by hand',async()=>{
  const {journal,call,setClock}=setup(),receipt=await blocked(journal,'dispatched');
  setClock(()=>Date.now()+9*60_000);
  await expect(call('preview',{id:receipt.id})).rejects.toThrow('demasiado reciente');
  setClock(settled);
  const token=(await call('preview',{id:receipt.id})).body.review.token;
  setClock(()=>Date.now()+5*60_000);
  await expect(call('apply',{token,id:receipt.id,outcome:'not_applied',note:'No llegó a OpenMU'})).rejects.toThrow('demasiado reciente');
  await journal.transaction(tx=>expect(tx.get(receipt.id,owner)!.status).toBe('dispatched'));
 });
 test('a Pending or unreadable OpenMU Audit blocks the review and the decision',async()=>{
  const {journal,call,setPendingAudit}=setup(),receipt=await blocked(journal,'dispatched','uncertain');
  setPendingAudit(1);
  await expect(call('preview',{id:receipt.id})).rejects.toThrow('Pending');
  setPendingAudit(null);
  await expect(call('preview',{id:receipt.id})).rejects.toThrow('Auditoría');
  setPendingAudit(0);
  const token=(await call('preview',{id:receipt.id})).body.review.token;
  // The original attempt is still running when the Administrator confirms: refused, and the token is spent.
  setPendingAudit(1);
  const body={token,id:receipt.id,outcome:'not_applied',note:'No llegó a OpenMU'};
  await expect(call('apply',body)).rejects.toThrow('Pending');
  setPendingAudit(0);
  await expect(call('apply',body)).rejects.toThrow('venció');
  await journal.transaction(tx=>expect(tx.get(receipt.id,owner)!.status).toBe('uncertain'));
 });
 test('saved-state copies are bounded and drop secret-looking fields',()=>{
  expect(boundedSaved({name:'Hero',password:'x',sessionId:'y',items:Array.from({length:80},(_,i)=>i)})).toEqual({name:'Hero',items:Array.from({length:50},(_,i)=>i)});
 });
});
