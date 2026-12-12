import {describe,expect,test} from 'bun:test';
import {mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {accountDispatch,studioAuditDetail} from './studio-accounts';
import {closePendingCommand,handleDispatchMarker,studioClosePending,type MarkerReviews} from './studio-pending-audit';
import {WorldAccessError} from './world-bridge';

const auditId='11111111-2222-4333-8444-555555555555',closureId='22222222-3333-4444-8555-666666666666';
const json=(body:any,status=200)=>Response.json(body,{status});
const cookie='OpenMU.AdminPanel.Auth=example';
const admin=async()=>({principalId:'33333333-4444-4555-8666-777777777777',cookieKey:'c'.repeat(64)});
const request=(path:string,body:unknown)=>new Request('http://127.0.0.1:8091'+path,{method:'POST',headers:{host:'127.0.0.1:8091',cookie,'Content-Type':'application/json'},body:JSON.stringify(body)});

describe('stale Pending audit closure',()=>{
 test('validates the exact command',()=>{
  const base={auditId,decision:'not_applied',note:'OpenMU se cerró a mitad',operationId:closureId,apply:false};
  expect(closePendingCommand({...base,note:'  OpenMU se cerró a mitad  '}).note).toBe('OpenMU se cerró a mitad');
  for(const bad of [{...base,decision:'unknown'},{...base,note:'abc'},{...base,note:'a\nb c d'},{...base,operationId:auditId},{...base,apply:true},{...base,confirmationToken:'f'.repeat(64)},{...base,extra:1},{...base,auditId:'00000000-0000-0000-0000-000000000000'}])
   expect(()=>closePendingCommand(bad)).toThrow(WorldAccessError);
 });
 test('reviews and applies through OpenMU with the Administrator cookie',async()=>{
  const sent:any[]=[];
  const fetcher=(async(url:string,init:any)=>{
   const body=JSON.parse(init.body);sent.push({url,body,headers:init.headers});
   if(!body.apply)return Response.json({change:{auditId,operation:'studio_account_create',principalName:'admin',startedAt:'2026-12-01T10:00:00Z',decision:body.decision,outcome:'Failed',note:body.note},confirmationToken:'e'.repeat(64),expiresAt:new Date(Date.now()+60000).toISOString()});
   return Response.json({status:'applied',auditId,outcome:'Failed',closureId});
  }) as any;
  const base={auditId,decision:'not_applied',note:'OpenMU se cerró a mitad',operationId:closureId};
  const review=await studioClosePending(request('/api/studio-accounts/close-pending',{}),{...base,apply:false},fetcher);
  expect(review).toMatchObject({operation:'studio_account_create',outcome:'Failed',confirmationToken:'e'.repeat(64)});
  const applied=await studioClosePending(request('/api/studio-accounts/close-pending',{}),{...base,apply:true,confirmationToken:review.confirmationToken},fetcher);
  expect(applied).toEqual({status:'applied',auditId,outcome:'Failed',closureId});
  expect(sent[0].url).toEndWith('/api/studio-accounts/close-pending');
  expect(sent[0].headers.Origin).toBe('http://127.0.0.1:8091');
 });
 test('an unreadable or mismatched receipt is reported as unconfirmed, and missing sign-in as 428',async()=>{
  const base={auditId,decision:'applied',note:'Revisado en el juego',operationId:closureId,apply:true,confirmationToken:'e'.repeat(64)};
  await expect(studioClosePending(request('/x',{}),base,(async()=>Response.json({status:'applied',auditId,outcome:'Failed',closureId})) as any)).rejects.toThrow('no confirmó');
  await expect(studioClosePending(request('/x',{}),base,(async()=>new Response('',{status:302})) as any)).rejects.toMatchObject({status:428});
  const unsigned=new Request('http://127.0.0.1:8091/x',{method:'POST',headers:{host:'127.0.0.1:8091'}});
  await expect(studioClosePending(unsigned,base,(async()=>Response.json({})) as any)).rejects.toMatchObject({status:428});
 });
});

describe('late completion after a manual closure',()=>{
 test('Audit detail passes it through and rejects a malformed one',async()=>{
  const entry={id:auditId,startedAt:'2026-12-01T10:00:00Z',completedAt:'2026-12-01T10:20:00Z',principalName:'admin',frontend:'api',operation:'studio_cash_shop_coins',outcome:'Failed'};
  const read=(body:any)=>studioAuditDetail(request('/x',{}),new URLSearchParams({id:auditId}),(async()=>Response.json(body)) as any);
  expect((await read({entry,details:null})).lateCompletion).toBeNull();
  const late={id:closureId,outcome:'Succeeded',completedAt:'2026-12-01T10:30:00Z'};
  expect((await read({entry,details:null,lateCompletion:late})).lateCompletion).toEqual(late);
  await expect(read({entry,details:null,lateCompletion:{...late,outcome:'Pending'}})).rejects.toThrow();
  await expect(read({entry,details:null,lateCompletion:{...late,id:'x'}})).rejects.toThrow();
 });
});

describe('dispatch marker clearing',()=>{
 async function withMarker(run:(marker:ReturnType<typeof accountDispatch>,file:string)=>Promise<void>){
  const directory=await mkdtemp(join(tmpdir(),'studio-marker-')),file=join(directory,'studio-account-dispatch.id');
  try{await writeFile(file,auditId);await run(accountDispatch(pathToFileURL(file)),file);}finally{await rm(directory,{recursive:true,force:true});}
 }
 const detail=(outcome:string)=>async(id:string)=>({entry:{id,outcome,operation:'studio_channel_start',startedAt:'2026-12-01T10:00:00Z',completedAt:null,principalName:'admin'}});
 test('a Pending attempt is shown but cannot be cleared',async()=>withMarker(async marker=>{
  const reviews:MarkerReviews=new Map();
  const response=await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Pending')});
  expect(await response.json()).toMatchObject({pending:true,operationId:auditId,clearable:false,entry:{outcome:'Pending'}});
  expect(reviews.size).toBe(0);
  await expect(marker.assertClear()).rejects.toThrow();
 }));
 test('a finished attempt clears the marker with a single-use review',async()=>withMarker(async(marker,file)=>{
  const reviews:MarkerReviews=new Map();
  const preview:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).json();
  expect(preview).toMatchObject({clearable:true,operationId:auditId});
  const body={operationId:auditId,confirmationToken:preview.confirmationToken};
  await expect(handleDispatchMarker(request('/api/studio-accounts/dispatch/clear',body),{marker,reviews,session:'s2',json,readAccess:admin,readDetail:detail('Failed')})).rejects.toThrow('venció');
  const again:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).json();
  // The audit outcome must still match the review.
  await expect(handleDispatchMarker(request('/api/studio-accounts/dispatch/clear',{operationId:auditId,confirmationToken:again.confirmationToken}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Succeeded')})).rejects.toThrow('cambió');
  expect(await readFile(file,'utf8')).toBe(auditId);
  const last:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).json();
  const cleared:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/clear',{operationId:auditId,confirmationToken:last.confirmationToken}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).json();
  expect(cleared).toEqual({pending:false,cleared:true,operationId:auditId,outcome:'Failed'});
  await expect(marker.assertClear()).resolves.toBeUndefined();
  await expect(handleDispatchMarker(request('/api/studio-accounts/dispatch/clear',{operationId:auditId,confirmationToken:last.confirmationToken}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).rejects.toThrow('venció');
 }));
 test('the review is bound to the OpenMU Administrator and cookie that saw it',async()=>withMarker(async(marker,file)=>{
  const reviews:MarkerReviews=new Map();
  const preview:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).json();
  const other=async()=>({principalId:'44444444-4444-4555-8666-777777777777',cookieKey:'c'.repeat(64)});
  await expect(handleDispatchMarker(request('/api/studio-accounts/dispatch/clear',{operationId:auditId,confirmationToken:preview.confirmationToken}),{marker,reviews,session:'s1',json,readAccess:other,readDetail:detail('Failed')})).rejects.toThrow('acceso');
  expect(await readFile(file,'utf8')).toBe(auditId);
  const again:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail:detail('Failed')})).json();
  const newCookie=async()=>({principalId:'33333333-4444-4555-8666-777777777777',cookieKey:'d'.repeat(64)});
  await expect(handleDispatchMarker(request('/api/studio-accounts/dispatch/clear',{operationId:auditId,confirmationToken:again.confirmationToken}),{marker,reviews,session:'s1',json,readAccess:newCookie,readDetail:detail('Failed')})).rejects.toThrow('acceso');
  expect(await readFile(file,'utf8')).toBe(auditId);
 }));
 test('a late completion after a manual closure is shown with the marker',async()=>withMarker(async marker=>{
  const reviews:MarkerReviews=new Map(),late={id:closureId,outcome:'Succeeded',completedAt:'2026-12-01T10:30:00Z'};
  const readDetail=async(id:string)=>({...(await detail('Failed')(id)),lateCompletion:late});
  const preview:any=await (await handleDispatchMarker(request('/api/studio-accounts/dispatch/preview',{}),{marker,reviews,session:'s1',json,readAccess:admin,readDetail})).json();
  expect(preview).toMatchObject({clearable:true,entry:{outcome:'Failed'},lateCompletion:late});
 }));
 test('the marker is not removed when it names another attempt',async()=>withMarker(async(marker,file)=>{
  await expect(marker.clear(closureId)).rejects.toThrow('cambió');
  expect(await readFile(file,'utf8')).toBe(auditId);
 }));
});
