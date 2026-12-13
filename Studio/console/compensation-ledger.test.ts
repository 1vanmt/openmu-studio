import {expect,test} from 'bun:test';
import {mkdtempSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {LEDGER_BLOCK_MS,LEDGER_KEEP_MS,LEDGER_MAX_ENTRIES,createCompensationLedger,handleCompensationLedger,validCampaign,validTarget} from './compensation-ledger';
import {campaignId,ledgerTarget,refusedBeforeSending} from './public/studio/compensation-model.js';

const json=(value:unknown,status=200)=>Response.json(value,{status});
const campaign='zen:1000000',target='character:hero';

test('campaign ids and targets come from the reward and the name, in a fixed shape',()=>{
 expect(campaignId({kind:'zen',amount:1000000})).toBe(campaign);
 expect(campaignId({kind:'coins',coinType:'WCoinC',amount:500})).toBe('coins:wcoinc:500');
 expect(campaignId({kind:'item',itemId:'ABCDEF12-0000-4000-8000-000000000001',level:3})).toBe('item:abcdef12-0000-4000-8000-000000000001:3');
 expect(ledgerTarget('character','Hero')).toBe(target);
 for(const reward of [{kind:'zen',amount:5},{kind:'coins',coinType:'GoblinPoints',amount:9},{kind:'item',itemId:'abcdef12-0000-4000-8000-000000000001',level:0}])expect(validCampaign(campaignId(reward))).toBe(true);
 expect(validTarget('account:alpha1')).toBe(true);
 for(const bad of ['character:A','character:hero!','other:hero','hero'])expect(validTarget(bad)).toBe(false);
 expect(()=>campaignId({kind:'bogus'})).toThrow();
});

test('a claim blocks a second delivery to the same target for a day',()=>{
 let time=1_000_000;
 const ledger=createCompensationLedger(null,()=>time);
 ledger.claim(campaign,target);
 expect(()=>ledger.claim(campaign,target)).toThrow('ya se registró');
 ledger.claim(campaign,'character:other');ledger.claim('zen:5',target);
 expect(ledger.list(campaign).map(row=>row.target).sort()).toEqual(['character:hero','character:other']);
 time+=LEDGER_BLOCK_MS+1;
 expect(ledger.list(campaign)).toEqual([]);
 ledger.claim(campaign,target);
});

test('releasing frees only a claim, never a confirmed delivery',()=>{
 const ledger=createCompensationLedger(null,()=>5_000);
 ledger.claim(campaign,target);ledger.release(campaign,target);
 ledger.claim(campaign,target);ledger.confirm(campaign,target);ledger.release(campaign,target);
 expect(ledger.list(campaign)).toMatchObject([{target,state:'delivered'}]);
 expect(()=>ledger.confirm(campaign,'character:nobody')).toThrow('No hay una reserva');
});

test('the record survives a restart and is bounded',()=>{
 const directory=mkdtempSync(join(tmpdir(),'ledger-'));
 try{
  const file=pathToFileURL(join(directory,'ledger.json'));
  const first=createCompensationLedger(file,()=>10_000_000);
  first.claim(campaign,target);first.confirm(campaign,target);
  const second=createCompensationLedger(file,()=>10_000_000+1000);
  expect(second.list(campaign)).toMatchObject([{target,state:'delivered'}]);
  expect(()=>second.claim(campaign,target)).toThrow();
  expect(readFileSync(join(directory,'ledger.json'),'utf8')).not.toContain('confirmationToken');
  const old=createCompensationLedger(file,()=>10_000_000+LEDGER_KEEP_MS+1);
  expect(old.list(campaign)).toEqual([]);
 }finally{rmSync(directory,{recursive:true,force:true});}
 const small=createCompensationLedger(null,()=>1);
 for(let i=0;i<LEDGER_MAX_ENTRIES+10;i++)small.claim('zen:'+(i+1),'character:hero');
 let kept=0;for(let i=0;i<LEDGER_MAX_ENTRIES+10;i++)kept+=small.list('zen:'+(i+1)).length;
 expect(kept).toBe(LEDGER_MAX_ENTRIES);
});

const post=(action:string,body:unknown)=>new Request('http://127.0.0.1:8091/api/studio-compensation/'+action,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
const call=(request:Request,ledger:ReturnType<typeof createCompensationLedger>,extra:any={})=>handleCompensationLedger(request,new URL(request.url),{ledger,json,requireAdmin:async()=>{},...extra});

test('the endpoint claims, refuses a repeat, confirms and lists',async()=>{
 const ledger=createCompensationLedger(null);
 expect((await call(post('claim',{campaign,target}),ledger))!.status).toBe(200);
 const repeat=await call(post('claim',{campaign,target}),ledger);
 expect(repeat!.status).toBe(409);expect((await repeat!.json()).error).toContain('already recorded');
 expect((await call(post('confirm',{campaign,target}),ledger))!.status).toBe(200);
 const list=await call(new Request('http://127.0.0.1:8091/api/studio-compensation/ledger?campaign='+campaign),ledger);
 expect((await list!.json()).entries).toMatchObject([{target,state:'delivered'}]);
});

test('the endpoint needs an Administrator and an exact body, and is read-only in preview',async()=>{
 const ledger=createCompensationLedger(null);
 const {WorldAccessError}=await import('./world-bridge');
 const denied=await call(post('claim',{campaign,target}),ledger,{requireAdmin:async()=>{throw new WorldAccessError('Inicia sesión',428);}});
 expect(denied!.status).toBe(428);expect(ledger.list(campaign)).toEqual([]);
 expect((await call(post('claim',{campaign,target,extra:1}),ledger))!.status).toBe(400);
 expect((await call(post('claim',{campaign:'zen:abc',target}),ledger))!.status).toBe(400);
 expect((await call(post('claim',{campaign,target}),ledger,{previewMode:true}))!.status).toBe(403);
 expect((await call(post('wipe',{campaign,target}),ledger))!.status).toBe(404);
 expect(await call(new Request('http://127.0.0.1:8091/api/other'),ledger)).toBeNull();
});

test('an Administrator can release a stuck claim (logged); a delivered one stays; a non-admin cannot',async()=>{
 const ledger=createCompensationLedger(null);
 const info=console.info,lines:string[]=[];console.info=(...a:any[])=>{lines.push(a.join(' '));};
 try{
  await call(post('claim',{campaign,target}),ledger);
  const denied=await call(post('release',{campaign,target}),ledger,{requireAdmin:async()=>{throw Object.assign(new Error('no'),{status:428});}});
  expect(denied!.status).toBe(428);
  expect(ledger.list(campaign)).toMatchObject([{state:'claimed'}]);
  expect((await call(post('release',{campaign,target}),ledger))!.status).toBe(200);
  expect(ledger.list(campaign)).toEqual([]);
  expect(lines.some(line=>line.includes('released')&&line.includes(target))).toBe(true);
  await call(post('claim',{campaign,target}),ledger);await call(post('confirm',{campaign,target}),ledger);
  await call(post('release',{campaign,target}),ledger);
  expect(ledger.list(campaign)).toMatchObject([{state:'delivered'}]);
 }finally{console.info=info;}
});

test('only failures that certainly did not reach OpenMU free the claim',()=>{
 expect(refusedBeforeSending({notSent:true,status:400})).toBe(true);
 expect(refusedBeforeSending({status:428})).toBe(true);
 expect(refusedBeforeSending({status:403})).toBe(true);
 expect(refusedBeforeSending({status:400})).toBe(false);
 expect(refusedBeforeSending({status:409})).toBe(false);
 expect(refusedBeforeSending(new Error('network'))).toBe(false);
});
