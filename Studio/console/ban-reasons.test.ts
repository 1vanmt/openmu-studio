import {expect,test} from 'bun:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {banReason,createBanReasons} from './ban-reasons';
import {accountChange} from './studio-accounts';

const id='0b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b';

test('a ban reason is trimmed to one line and limited',()=>{
 expect(banReason('  uso de   hacks  ')).toBe('uso de hacks');
 expect(banReason('')).toBeNull();
 expect(banReason(undefined)).toBeNull();
 expect(()=>banReason('x'.repeat(121))).toThrow();
 expect(()=>banReason(42)).toThrow();
 expect(()=>banReason('ab')).toThrow();
});

test('reasons survive a restart and are removed on unban',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ban-reasons-')),file=pathToFileURL(join(dir,'r.json'));
 try{
  createBanReasons(file).set(id.toUpperCase(),'hacks','admin','TemporarilyBanned');
  expect(createBanReasons(file).get(id)?.state).toBe('TemporarilyBanned');
  expect(createBanReasons(file).get(id)?.reason).toBe('hacks');
  const store=createBanReasons(file);store.set(id,null,'admin');
  expect(createBanReasons(file).get(id)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('the account form accepts a reason only for a ban',()=>{
 const base={action:'state',loginName:'test9',accountId:id,serverId:null,apply:false,operationId:'1b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b',expectedState:'Normal',targetState:'Banned'};
 expect(accountChange({...base,reason:'  hacks '}).reason).toBe('hacks');
 expect(accountChange(base).reason).toBeUndefined();
 expect(()=>accountChange({...base,expectedState:'Banned',targetState:'Normal',reason:'x'})).toThrow();
 expect(()=>accountChange({...base,reason:'x'.repeat(200)})).toThrow();
});

test('a ban staged without a note survives a restart and then clears an old note',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ban-reasons-')),file=pathToFileURL(join(dir,'r.json'));
 const op='1b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b';
 try{
  createBanReasons(file).set(id,'old note','admin','Banned');
  createBanReasons(file).stage(op,id,null,'admin','Banned');
  const after=createBanReasons(file);
  expect(after.commit(op)).toBe(true);
  expect(after.get(id)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('deleteBefore keeps a note written after the read began',()=>{
 let clock=new Date('2026-12-01T10:00:00Z');
 const store=createBanReasons(null,{now:()=>clock});
 store.set(id,'old','admin','Banned');
 const readStartedAt=new Date('2026-12-01T10:00:05Z');
 clock=new Date('2026-12-01T10:00:09Z');
 store.set(id,'fresh','admin','Banned');
 expect(store.deleteBefore(id,readStartedAt)).toBe(false);
 expect(store.get(id)?.reason).toBe('fresh');
 expect(store.deleteBefore(id,new Date('2026-12-01T10:01:00Z'))).toBe(true);
 expect(store.get(id)).toBeNull();
});
