import {expect,test} from 'bun:test';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createTemporaryBans,liftWithApiKey} from './temporary-bans';
import {accountChange} from './studio-accounts';

const id='bf4ea201-0000-733a-6055-91e29ccda57f',op='11111111-2222-4333-8444-555555555555';
async function ledger(){
 const folder=await mkdtemp(join(tmpdir(),'studio-bans-'));
 return {file:pathToFileURL(join(folder,'temporary-bans.json')),done:()=>rm(folder,{recursive:true,force:true})};
}

test('accepts a temporary ban only with an allowed duration',()=>{
 const base={action:'state',loginName:'qaone',accountId:id,serverId:null,apply:false,operationId:op,expectedState:'Normal'};
 expect(accountChange({...base,targetState:'TemporarilyBanned',banHours:24}).banHours).toBe(24);
 expect(()=>accountChange({...base,targetState:'TemporarilyBanned'})).toThrow();
 expect(()=>accountChange({...base,targetState:'TemporarilyBanned',banHours:5})).toThrow();
 expect(()=>accountChange({...base,targetState:'Banned',banHours:24})).toThrow();
 expect(()=>accountChange({...base,expectedState:'Banned',targetState:'TemporarilyBanned',banHours:24})).toThrow();
 expect(accountChange({...base,targetState:'Banned'}).banHours).toBeUndefined();
});

test('reserves before the ban and lifts it once it ends',async()=>{
 const {file,done}=await ledger();
 let clock=new Date('2026-12-07T10:00:00Z');
 const bans=createTemporaryBans(file,{now:()=>clock});
 try{
  await bans.reserve({loginName:'qaone',accountId:id.toUpperCase(),operationId:op,hours:24});
  const saved=await bans.forAccount(id);
  expect(saved?.until).toBe('2026-12-08T10:00:00.000Z');
  expect(saved?.confirmed).toBe(false);
  await bans.confirm(op);
  expect((await bans.forAccount(id))?.confirmed).toBe(true);

  let state='TemporarilyBanned';const calls:string[]=[];const logs:any[]=[];
  const call=async(tool:string,args:any)=>{calls.push(tool);if(tool==='accounts_set_state'){expect(args).toEqual({loginName:'qaone',state:'Normal',reason:'Studio: venció el bloqueo temporal '+op});state='Normal';return {};}return {id,state};};
  expect(await bans.sweep(call,liftWithApiKey(call),async entry=>{logs.push(entry);})).toEqual({lifted:0,pending:0});
  expect(calls).toEqual([]);
  clock=new Date('2026-12-08T10:00:01Z');
  expect(await bans.sweep(call,liftWithApiKey(call),async entry=>{logs.push(entry);})).toEqual({lifted:1,pending:0});
  expect(calls).toEqual(['accounts_get','accounts_set_state','accounts_get']);
  expect(logs[0].title).toBe('Fin del bloqueo temporal de qaone');
  expect(await bans.list()).toEqual([]);
 }finally{await done();}
});

test('leaves hand-changed accounts alone and keeps failures for the next pass',async()=>{
 const {file,done}=await ledger();
 let clock=new Date('2026-12-07T10:00:00Z');
 const bans=createTemporaryBans(file,{now:()=>clock});
 try{
  await bans.reserve({loginName:'qaone',accountId:id,operationId:op,hours:1});
  clock=new Date('2026-12-07T12:00:00Z');
  let calls=0;
  const banned=async(tool:string)=>{calls++;if(tool==='accounts_set_state')throw new Error('OpenMU offline');return {id,state:'TemporarilyBanned'};};
  expect(await bans.sweep(banned,liftWithApiKey(banned),async()=>{})).toEqual({lifted:0,pending:1});
  expect((await bans.forAccount(id))?.lastError).toBe('OpenMU offline');
  const permanent=async(tool:string)=>{if(tool!=='accounts_get')throw new Error('must not write');return {id,state:'Banned'};};
  expect(await bans.sweep(permanent,liftWithApiKey(permanent),async()=>{})).toEqual({lifted:1,pending:0});
  expect(await bans.list()).toEqual([]);
  expect(calls).toBe(2);
  expect(await bans.expired()).toEqual([]);
 }finally{await done();}
});

test('refuses a ledger it cannot trust and unknown durations',async()=>{
 const {file,done}=await ledger();
 const bans=createTemporaryBans(file);
 try{
  await expect(bans.reserve({loginName:'qaone',accountId:id,operationId:op,hours:2})).rejects.toThrow();
  await writeFile(file,'[{"loginName":"../x"}]');
  await expect(bans.list()).rejects.toThrow();
  await bans.drop({accountId:id}).catch(()=>{});
  expect(await readFile(file,'utf8')).toBe('[{"loginName":"../x"}]');
 }finally{await done();}
});
