import {describe,expect,test} from 'bun:test';
import {checkOpenMuSession,cookieHeaderFrom,createLocalSignIn,principalMatches,verifyStudioSession,type OpenMuSessionCheck} from './studio-session-check';
import type {StudioSession} from './session-store';
import type {OpenMuSignIn} from './openmu-sign-in';

const userId='94fdc146-70ba-4c98-b053-1ddf408a2201';
const otherId='94fdc146-70ba-4c98-b053-1ddf408a2202';
const stamp='a'.repeat(64),newStamp='b'.repeat(64);
const principal={userId,loginName:'Admin',stamp};
const bound=(extra:Partial<StudioSession>={}):StudioSession=>({expires:Date.now()+1e6,user:'Admin',via:'openmu',principal,checkedAt:0,...extra});
const answer=(result:OpenMuSessionCheck)=>{const calls:(string|null)[]=[];const check=async(cookie:string|null)=>{calls.push(cookie);return result;};return {check,calls};};

describe('OpenMU session check',()=>{
 test('forwards only the admin cookie and reads the principal',async()=>{
  const calls:any[]=[];
  const fetcher=(async(url:string,init:RequestInit)=>{calls.push([url,init]);return Response.json({userId:userId.toUpperCase(),loginName:'Admin',administrator:true,secondFactor:false,stamp});}) as unknown as typeof fetch;
  const result=await checkOpenMuSession('mu_console='+'c'.repeat(64)+'; OpenMU.AdminPanel.Auth=value',{fetcher});
  expect(result).toEqual({kind:'valid',principal:{userId,loginName:'Admin',stamp}});
  expect(calls[0][0]).toBe('http://127.0.0.1:8090/api/studio-session');
  expect(calls[0][1]).toMatchObject({method:'GET',redirect:'manual',headers:{Cookie:'OpenMU.AdminPanel.Auth=value'}});
 });
 test('without a cookie it still asks OpenMU, to tell signed out from down',async()=>{
  const calls:any[]=[];
  const fetcher=(async(_:string,init:RequestInit)=>{calls.push(init);return new Response(null,{status:401});}) as unknown as typeof fetch;
  expect(await checkOpenMuSession('mu_console=x',{fetcher})).toEqual({kind:'signedOut'});
  expect(calls[0].headers).toEqual({});
  expect(await checkOpenMuSession(null,{fetcher:(async()=>{throw new Error('ECONNREFUSED');}) as unknown as typeof fetch})).toEqual({kind:'unavailable'});
 });
 test('maps OpenMU answers',async()=>{
  const status=(code:number)=>(async()=>new Response(null,{status:code})) as unknown as typeof fetch;
  const cookie='OpenMU.AdminPanel.Auth=value';
  expect((await checkOpenMuSession(cookie,{fetcher:status(403)})).kind).toBe('forbidden');
  expect((await checkOpenMuSession(cookie,{fetcher:status(401)})).kind).toBe('signedOut');
  expect((await checkOpenMuSession(cookie,{fetcher:status(302)})).kind).toBe('signedOut');
  expect((await checkOpenMuSession(cookie,{fetcher:status(404)})).kind).toBe('unsupported');
  expect((await checkOpenMuSession(cookie,{fetcher:status(500)})).kind).toBe('unavailable');
 });
 test('an unexpected body is not a valid session',async()=>{
  const body=(value:any)=>(async()=>Response.json(value)) as unknown as typeof fetch;
  const cookie='OpenMU.AdminPanel.Auth=value';
  expect((await checkOpenMuSession(cookie,{fetcher:body({userId,loginName:'Admin',stamp})})).kind).toBe('unavailable');
  expect((await checkOpenMuSession(cookie,{fetcher:body({userId:'x',loginName:'Admin',administrator:true,stamp})})).kind).toBe('unavailable');
  expect((await checkOpenMuSession(cookie,{fetcher:body({userId,loginName:'Ad\u0007min',administrator:true,stamp})})).kind).toBe('unavailable');
  expect((await checkOpenMuSession(cookie,{fetcher:body({userId,loginName:'Admin',administrator:true,stamp:'raw-stamp'})})).kind).toBe('unavailable');
 });
 test('builds the cookie header from Set-Cookie values',()=>{
  expect(cookieHeaderFrom(['OpenMU.AdminPanel.Auth=chunks-2; path=/; httponly','OpenMU.AdminPanel.AuthC1=a; path=/','OpenMU.AdminPanel.AuthC2=b']))
   .toBe('OpenMU.AdminPanel.Auth=chunks-2; OpenMU.AdminPanel.AuthC1=a; OpenMU.AdminPanel.AuthC2=b');
 });
});

describe('Studio session decision',()=>{
 test('every write asks OpenMU, even right after a check',async()=>{
  const {check,calls}=answer({kind:'valid',principal});
  expect(await verifyStudioSession(bound({checkedAt:1000}),{write:true,cookieHeader:'c',now:1001,check})).toEqual({ok:true,principal});
  expect(calls).toEqual(['c']);
 });
 test('reads ask at most once a minute',async()=>{
  const {check,calls}=answer({kind:'valid',principal});
  expect(await verifyStudioSession(bound({checkedAt:1000}),{write:false,cookieHeader:'c',now:60_999,check})).toEqual({ok:true});
  expect(calls.length).toBe(0);
  expect((await verifyStudioSession(bound({checkedAt:1000}),{write:false,cookieHeader:'c',now:61_000,check})).ok).toBe(true);
  expect(calls.length).toBe(1);
  // After a restart there is no checkedAt: the first read asks again.
  await verifyStudioSession(bound({checkedAt:undefined}),{write:false,cookieHeader:'c',now:5,check});
  expect(calls.length).toBe(2);
 });
 test('a deleted, demoted or disabled user ends the session (OpenMU refuses the cookie)',async()=>{
  const {check}=answer({kind:'forbidden'});
  for(const write of [true,false])expect(await verifyStudioSession(bound(),{write,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,revoke:true,status:401,code:'sessionEnded'});
  // The local access is bound to its configured Administrator the same way.
  expect(await verifyStudioSession(bound({via:'local'}),{write:false,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,revoke:true});
 });
 test('a new security stamp (password or 2FA reset) or another user ends the session',async()=>{
  for(const other of [{...principal,stamp:newStamp},{...principal,userId:otherId}]){
   const {check}=answer({kind:'valid',principal:other});
   expect(await verifyStudioSession(bound(),{write:true,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,revoke:true});
  }
 });
 test('a local session not bound yet binds only to the configured Administrator',async()=>{
  const local=bound({via:'local',principal:null,checkedAt:undefined});
  expect(await verifyStudioSession(local,{write:true,cookieHeader:'c',now:1,check:answer({kind:'valid',principal:{...principal,loginName:'admin'}}).check})).toEqual({ok:true,principal:{...principal,loginName:'admin'}});
  expect(await verifyStudioSession(local,{write:true,cookieHeader:'c',now:1,check:answer({kind:'valid',principal:{...principal,loginName:'someoneelse'}}).check})).toMatchObject({ok:false,revoke:true});
  expect(principalMatches(local,{...principal,loginName:'ADMIN'})).toBe(true);
 });
 test('signed out of OpenMU: writes wait for a new OpenMU session, nothing is revoked',async()=>{
  const {check}=answer({kind:'signedOut'});
  expect(await verifyStudioSession(bound(),{write:true,cookieHeader:null,now:1e9,check})).toMatchObject({ok:false,revoke:false,status:428,code:'openMuReconnect'});
  expect(await verifyStudioSession(bound(),{write:false,cookieHeader:null,now:1e9,check})).toMatchObject({ok:false,revoke:false,status:428});
  // The local emergency access keeps reading, but cannot change anything unverified.
  expect(await verifyStudioSession(bound({via:'local',principal:null}),{write:false,cookieHeader:null,now:1e9,check})).toEqual({ok:true});
  expect(await verifyStudioSession(bound({via:'local',principal:null}),{write:true,cookieHeader:null,now:1e9,check})).toMatchObject({ok:false,status:428});
 });
 test('OpenMU down: reads continue, writes wait, the local access may still start OpenMU',async()=>{
  const {check}=answer({kind:'unavailable'});
  expect(await verifyStudioSession(bound(),{write:false,cookieHeader:'c',now:1e9,check})).toEqual({ok:true});
  expect(await verifyStudioSession(bound(),{write:true,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,revoke:false,status:503});
  expect(await verifyStudioSession(bound(),{write:true,emergencyWrite:true,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,status:503});
  expect(await verifyStudioSession(bound({via:'local'}),{write:true,emergencyWrite:true,cookieHeader:'c',now:1e9,check})).toEqual({ok:true});
  expect(await verifyStudioSession(bound({via:'local'}),{write:true,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,status:503});
 });
 test('an OpenMU without the check refuses writes instead of trusting the session',async()=>{
  const {check}=answer({kind:'unsupported'});
  expect(await verifyStudioSession(bound(),{write:true,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,revoke:false,status:503,code:'openMuOutdated'});
  expect(await verifyStudioSession(bound(),{write:false,cookieHeader:'c',now:1e9,check})).toMatchObject({ok:false,code:'openMuOutdated'});
 });
});

describe('local sign-in with the saved password',()=>{
 const signIns=(statuses:OpenMuSignIn['status'][])=>{const calls:any[]=[];const fn=async(...args:any[])=>{calls.push(args);return {status:statuses.shift()??'connected',cookies:[]} as OpenMuSignIn;};return {fn,calls};};
 test('pauses after the first refusal and stops after the second',async()=>{
  let now=0;const warnings:string[]=[];
  const {fn,calls}=signIns(['mismatch','mismatch','connected']);
  const local=createLocalSignIn(fn,{now:()=>now,warn:text=>warnings.push(text)});
  expect((await local.signIn('admin','old')).status).toBe('staleLocalPassword');
  expect((await local.signIn('admin','old')).status).toBe('staleLocalPassword');
  expect(calls.length).toBe(1);
  now+=15*60_000+1;
  expect((await local.signIn('admin','old')).status).toBe('staleLocalPassword');
  expect(calls.length).toBe(2);
  now+=24*3600_000;
  expect((await local.signIn('admin','old')).status).toBe('staleLocalPassword');
  expect(calls.length).toBe(2);
  expect(local.stale).toBe(true);
  expect(warnings.length).toBe(2);
  expect(warnings.join(' ')).not.toContain('old');
 });
 test('a success resets the count, and markStale stops it at once',async()=>{
  let now=0;
  const {fn,calls}=signIns(['mismatch','connected','mismatch']);
  const local=createLocalSignIn(fn,{now:()=>now,warn:()=>{}});
  await local.signIn('admin','pw');now+=15*60_000+1;
  expect((await local.signIn('admin','pw')).status).toBe('connected');
  expect((await local.signIn('admin','pw')).status).toBe('staleLocalPassword');
  expect(local.stale).toBe(true);now+=15*60_000+1;expect(local.stale).toBe(false);
  local.markStale();
  expect((await local.signIn('admin','pw')).status).toBe('staleLocalPassword');
  expect(calls.length).toBe(3);
 });
 test('passes the second factor through and does not count a code step as a refusal',async()=>{
  const {fn,calls}=signIns(['twoFactorCode','twoFactorInvalid','connected']);
  const local=createLocalSignIn(fn,{warn:()=>{}});
  expect((await local.signIn('admin','pw')).status).toBe('twoFactorCode');
  expect((await local.signIn('admin','pw',{code:'123456',recovery:false})).status).toBe('twoFactorInvalid');
  expect((await local.signIn('admin','pw',{code:'654321',recovery:false})).status).toBe('connected');
  expect(calls[2][2]).toEqual({secondFactor:{code:'654321',recovery:false}});
  expect(local.stale).toBe(false);
 });
});
