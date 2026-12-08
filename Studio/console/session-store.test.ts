import {expect,test} from 'bun:test';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {createSessionStore,SESSION_HOURS} from './session-store';

const scratch=()=>{const dir=mkdtempSync(join(tmpdir(),'studio-sessions-'));return {dir,file:pathToFileURL(join(dir,'sessions.json'))};};

test('a session survives a new store reading the same file',()=>{
 const {dir,file}=scratch();
 try{
  const id=createSessionStore(file).create('admin',{via:'local'});
  const reopened=createSessionStore(file);
  expect(reopened.get(id)?.user).toBe('admin');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('the file keeps only hashes, never the cookie id',()=>{
 const {dir,file}=scratch();
 try{
  const id=createSessionStore(file).create('admin',{via:'local'});
  const saved=readFileSync(file,'utf8');
  expect(saved.includes(id)).toBe(false);
  expect(Object.keys(JSON.parse(saved).sessions)).toHaveLength(1);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('expired sessions are refused and dropped',()=>{
 const {dir,file}=scratch();
 let now=1_000_000;
 try{
  const store=createSessionStore(file,{now:()=>now});
  const id=store.create('admin',{via:'local'});
  now+=SESSION_HOURS*3600000+1;
  expect(store.get(id)).toBeNull();
  expect(createSessionStore(file,{now:()=>now}).size).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('logout removes the session from the file',()=>{
 const {dir,file}=scratch();
 try{
  const store=createSessionStore(file),id=store.create('admin',{via:'local'});
  store.delete(id);
  expect(createSessionStore(file).get(id)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('malformed ids, rows and files are ignored',()=>{
 const {dir,file}=scratch();
 try{
  writeFileSync(file,JSON.stringify({version:2,sessions:{'not-a-hash':{expires:Date.now()+1000,user:'x'},['a'.repeat(64)]:{expires:'soon',user:'x'}}}));
  const store=createSessionStore(file);
  expect(store.size).toBe(0);
  expect(store.get('../../etc')).toBeNull();
  writeFileSync(file,'{broken');
  expect(createSessionStore(file).size).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('changing the local access ends every saved session',()=>{
 const {dir,file}=scratch();
 try{
  const id=createSessionStore(file,{generation:'old-key'}).create('admin',{via:'local'});
  expect(createSessionStore(file,{generation:'old-key'}).get(id)?.user).toBe('admin');
  expect(createSessionStore(file,{generation:'new-key'}).get(id)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('a store without a file works in memory only',()=>{
 const store=createSessionStore(null),id=store.create('preview',{via:'local'});
 expect(store.get(id)?.user).toBe('preview');
});

test('the number of saved sessions is capped',()=>{
 const {dir,file}=scratch();
 let now=1_000_000;
 try{
  const store=createSessionStore(file,{now:()=>now++});
  const first=store.create('admin',{via:'local'});
  for(let i=0;i<200;i++)store.create('admin',{via:'local'});
  expect(store.size).toBe(200);
  expect(store.get(first)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
const principal={userId:'94fdc146-70ba-4c98-b053-1ddf408a2201',loginName:'Admin',stamp:'a'.repeat(64)};
test('an OpenMU session keeps its principal across a restart, but not the time of the last check',()=>{
 const {dir,file}=scratch();
 try{
  const id=createSessionStore(file).create('Admin',{via:'openmu',principal});
  const saved=readFileSync(file,'utf8');
  expect(saved).not.toContain('checkedAt');
  const row=createSessionStore(file).get(id);
  expect(row).toMatchObject({user:'Admin',via:'openmu',principal});
  expect(row?.checkedAt).toBeUndefined();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('an OpenMU session cannot be opened without a verified principal',()=>{
 const store=createSessionStore(null);
 expect(()=>store.create('Admin',{via:'openmu'})).toThrow();
 expect(()=>(store.create as any)('Admin')).toThrow();
 expect(()=>store.create('Admin',{via:'openmu',principal:{...principal,stamp:'raw'}})).toThrow();
 expect(store.create('Admin',{via:'local'})).toMatch(/^[a-f0-9]{64}$/);
});
test('sessions from the previous format (without principal) are not read again',()=>{
 const {dir,file}=scratch();
 try{
  writeFileSync(file,JSON.stringify({version:1,sessions:{['a'.repeat(64)]:{expires:Date.now()+100000,user:'admin'}}}));
  expect(createSessionStore(file).size).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('confirm binds a local session once and never replaces a different principal',()=>{
 const store=createSessionStore(null,{now:()=>1000}),id=store.create('Admin',{via:'local'});
 expect(store.get(id)?.principal).toBeNull();
 store.confirm(id,principal,2000);
 expect(store.get(id)).toMatchObject({principal,checkedAt:2000});
 store.confirm(id,{...principal,stamp:'b'.repeat(64)},3000);
 expect(store.get(id)).toMatchObject({principal,checkedAt:2000});
});
test('revokeUser ends every session of that OpenMU user, bound or local',()=>{
 const store=createSessionStore(null);
 const a=store.create('Admin',{via:'openmu',principal}),b=store.create('Admin',{via:'local'}),c=store.create('Other',{via:'openmu',principal:{...principal,userId:'94fdc146-70ba-4c98-b053-1ddf408a2202',loginName:'Other'}});
 expect(store.revokeUser({userId:principal.userId.toUpperCase(),loginName:'admin'})).toBe(2);
 expect(store.get(a)).toBeNull();expect(store.get(b)).toBeNull();expect(store.get(c)).not.toBeNull();
 expect(store.revokeUser({userId:null,loginName:null})).toBe(0);
});
