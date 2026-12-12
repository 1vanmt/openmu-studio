import {expect,test} from 'bun:test';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {accountChange} from './studio-accounts';
import {createBanReasons,noteForAccount} from './ban-reasons';

const account='0b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b',operation='1b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b',generation='2b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b',second='3b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b';
const token='a'.repeat(64);
const ban={action:'state',loginName:'test9',accountId:account,serverId:null,apply:false,operationId:operation,expectedState:'Normal',targetState:'Banned'};
const disconnect={action:'disconnect',loginName:'test9',accountId:account,serverId:0,apply:false,operationId:operation,generation};

test('account forms are closed: only the known actions with their exact fields',()=>{
 expect(accountChange(ban).targetState).toBe('Banned');
 expect(accountChange(disconnect).generation).toBe(generation);
 expect(accountChange({action:'create',loginName:'newone',accountId:null,serverId:null,apply:false,operationId:operation}).action).toBe('create');
 expect(()=>accountChange({...ban,action:'delete'})).toThrow();
 expect(()=>accountChange({...ban,extra:1})).toThrow('inválido');
 expect(()=>accountChange({...ban,loginName:'ab'})).toThrow();
 expect(()=>accountChange({...ban,accountId:null})).toThrow();
 expect(()=>accountChange({...ban,operationId:'x'})).toThrow();
});

test('a ban needs a legal state change and a temporary ban one of the offered durations',()=>{
 expect(()=>accountChange({...ban,expectedState:'GameMaster'})).toThrow();
 expect(()=>accountChange({...ban,expectedState:'Banned',targetState:'Banned'})).toThrow();
 const temporary={...ban,targetState:'TemporarilyBanned',banHours:24};
 expect(accountChange(temporary).banHours).toBe(24);
 expect(()=>accountChange({...temporary,banHours:5})).toThrow();
 expect(()=>accountChange({...temporary,banHours:null})).toThrow();
 expect(()=>accountChange({...ban,banHours:24})).toThrow();
});

test('disconnecting needs the exact session; applying needs the review token',()=>{
 expect(()=>accountChange({...disconnect,generation:null})).toThrow();
 expect(()=>accountChange({...disconnect,serverId:null})).toThrow();
 expect(()=>accountChange({...disconnect,serverId:300})).toThrow();
 expect(()=>accountChange({...disconnect,apply:true})).toThrow();
 expect(accountChange({...disconnect,apply:true,confirmationToken:token}).confirmationToken).toBe(token);
 expect(()=>accountChange({...disconnect,confirmationToken:token})).toThrow();
 // A ban that follows a disconnect is its own change: it carries no session.
 expect(()=>accountChange({...ban,generation})).toThrow();
});

test('a ban reason waits for its operation and is saved when that operation is confirmed',()=>{
 const dir=mkdtempSync(join(tmpdir(),'ban-staged-')),file=pathToFileURL(join(dir,'r.json'));
 try{
  const store=createBanReasons(file);
  store.stage(operation,account,'hacks','admin','Banned');
  expect(store.get(account)).toBeNull();
  // The note survives a restart while the outcome is uncertain.
  const restarted=createBanReasons(file);
  expect(restarted.commit(second)).toBe(false);
  expect(restarted.commit(operation)).toBe(true);
  expect(restarted.get(account)).toMatchObject({reason:'hacks',state:'Banned',by:'admin',operationId:operation});
  expect(createBanReasons(file).get(account)?.operationId).toBe(operation);
  expect(restarted.commit(operation)).toBe(false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('a failed operation discards its staged note and an unban clears the old one',()=>{
 const store=createBanReasons(null);
 store.stage(operation,account,'hacks','admin','TemporarilyBanned');
 store.discard(operation);
 expect(store.commit(operation)).toBe(false);
 expect(store.get(account)).toBeNull();
 store.set(account,'old reason','admin','Banned',operation);
 store.stage(second,account,null,'admin','Normal');
 expect(store.get(account)?.reason).toBe('old reason');
 expect(store.commit(second)).toBe(true);
 expect(store.get(account)).toBeNull();
});

test('a ban without a reason clears an older note and a new ban replaces it with its own audit id',()=>{
 const store=createBanReasons(null);
 store.set(account,'first ban','admin','Banned',operation);
 store.stage(second,account,'second ban','admin','Banned');
 store.commit(second);
 expect(store.get(account)).toMatchObject({reason:'second ban',operationId:second});
 const third='4b6f0e1c-1d2e-4f30-9a4b-5c6d7e8f9a0b';
 store.stage(third,account,null,'admin','Banned');
 store.commit(third);
 expect(store.get(account)).toBeNull();
});

test('staging ignores invalid ids and states',()=>{
 const store=createBanReasons(null);
 store.stage('bad',account,'x','admin','Banned');
 store.stage(operation,'bad','x','admin','Banned');
 store.stage(operation,account,'x','admin','GameMaster');
 expect(store.commit(operation)).toBe(false);
});

test('a note shows only for the ban it was written for',()=>{
 const note={reason:'hacks',at:'2026-01-01T00:00:00.000Z',by:'admin',state:'TemporarilyBanned' as const,operationId:operation};
 expect(noteForAccount(note,'TemporarilyBanned',{operationId:operation.toUpperCase()})).toBe(note);
 expect(noteForAccount(note,'TemporarilyBanned',{operationId:second})).toBeNull();
 expect(noteForAccount(note,'TemporarilyBanned',null)).toBeNull();
 expect(noteForAccount(note,'Banned',null)).toBeNull();
 expect(noteForAccount(note,'Normal',null)).toBeNull();
 const permanent={...note,state:'Banned' as const};
 expect(noteForAccount(permanent,'Banned',null)).toBe(permanent);
 expect(noteForAccount(null,'Banned',null)).toBeNull();
});
