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
  const id=createSessionStore(file).create('admin');
  const reopened=createSessionStore(file);
  expect(reopened.get(id)?.user).toBe('admin');
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('the file keeps only hashes, never the cookie id',()=>{
 const {dir,file}=scratch();
 try{
  const id=createSessionStore(file).create('admin');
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
  const id=store.create('admin');
  now+=SESSION_HOURS*3600000+1;
  expect(store.get(id)).toBeNull();
  expect(createSessionStore(file,{now:()=>now}).size).toBe(0);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('logout removes the session from the file',()=>{
 const {dir,file}=scratch();
 try{
  const store=createSessionStore(file),id=store.create('admin');
  store.delete(id);
  expect(createSessionStore(file).get(id)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('malformed ids, rows and files are ignored',()=>{
 const {dir,file}=scratch();
 try{
  writeFileSync(file,JSON.stringify({version:1,sessions:{'not-a-hash':{expires:Date.now()+1000,user:'x'},['a'.repeat(64)]:{expires:'soon',user:'x'}}}));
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
  const id=createSessionStore(file,{generation:'old-key'}).create('admin');
  expect(createSessionStore(file,{generation:'old-key'}).get(id)?.user).toBe('admin');
  expect(createSessionStore(file,{generation:'new-key'}).get(id)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('a store without a file works in memory only',()=>{
 const store=createSessionStore(null),id=store.create('preview');
 expect(store.get(id)?.user).toBe('preview');
});

test('the number of saved sessions is capped',()=>{
 const {dir,file}=scratch();
 let now=1_000_000;
 try{
  const store=createSessionStore(file,{now:()=>now++});
  const first=store.create('admin');
  for(let i=0;i<200;i++)store.create('admin');
  expect(store.size).toBe(200);
  expect(store.get(first)).toBeNull();
 }finally{rmSync(dir,{recursive:true,force:true});}
});
