import {describe,expect,test} from 'bun:test';
import {adminSetCookies,clearAdminCookies,openMuPasswordSignIn} from './openmu-sign-in';

const reply=(status:number,cookies:string[]=[])=>(async()=>{const headers=new Headers();for(const c of cookies)headers.append('Set-Cookie',c);return new Response(null,{status,headers});}) as unknown as typeof fetch;

describe('OpenMU single sign-in',()=>{
 test('passes on only the admin cookie and its chunks, host-only',()=>{
  expect(adminSetCookies(['OpenMU.AdminPanel.Auth=chunks-2; path=/; domain=127.0.0.1; samesite=lax; httponly','OpenMU.AdminPanel.AuthC1=abc; path=/','OpenMU.AdminPanel.AuthC2=def; path=/','.AspNetCore.Antiforgery=x; path=/','mu_console=steal; path=/'],'OpenMU.AdminPanel.Auth'))
   .toEqual(['OpenMU.AdminPanel.Auth=chunks-2; path=/; samesite=lax; httponly','OpenMU.AdminPanel.AuthC1=abc; path=/','OpenMU.AdminPanel.AuthC2=def; path=/']);
 });
 test('maps OpenMU answers to clear states',async()=>{
  expect((await openMuPasswordSignIn('qa','pw',{fetcher:reply(204,['OpenMU.AdminPanel.Auth=v; path=/; httponly'])})).status).toBe('connected');
  expect((await openMuPasswordSignIn('qa','pw',{fetcher:reply(401)})).status).toBe('mismatch');
  expect((await openMuPasswordSignIn('qa','pw',{fetcher:reply(409)})).status).toBe('twoFactor');
  expect((await openMuPasswordSignIn('qa','pw',{fetcher:reply(423)})).status).toBe('lockedOut');
  expect((await openMuPasswordSignIn('qa','pw',{fetcher:reply(404)})).status).toBe('unsupported');
  expect((await openMuPasswordSignIn('qa','pw',{fetcher:(async()=>{throw new Error('ECONNREFUSED');}) as unknown as typeof fetch})).status).toBe('unavailable');
 });
 test('a 204 without the admin cookie is not a session',async()=>{
  expect(await openMuPasswordSignIn('qa','pw',{fetcher:reply(204,['other=1'])})).toEqual({status:'unavailable',cookies:[]});
 });
 test('does not call OpenMU with empty or oversized credentials',async()=>{
  let called=false;const fetcher=(async()=>{called=true;return new Response(null,{status:204});}) as unknown as typeof fetch;
  expect((await openMuPasswordSignIn('','pw',{fetcher})).status).toBe('mismatch');
  expect((await openMuPasswordSignIn('qa','x'.repeat(513),{fetcher})).status).toBe('mismatch');
  expect(called).toBe(false);
 });
 test('logout expires the admin cookie and every chunk the browser holds',()=>{
  expect(clearAdminCookies('mu_console=a; OpenMU.AdminPanel.Auth=chunks-2; OpenMU.AdminPanel.AuthC1=x; OpenMU.AdminPanel.AuthC2=y','OpenMU.AdminPanel.Auth').map(c=>c.split('=')[0]))
   .toEqual(['OpenMU.AdminPanel.Auth','OpenMU.AdminPanel.AuthC1','OpenMU.AdminPanel.AuthC2']);
 });
});
test('reports a non-Administrator OpenMU user',async()=>{
 expect((await openMuPasswordSignIn('qa','pw',{fetcher:reply(403)})).status).toBe('notAdministrator');
});
test('stale chunks are expired when the new cookie uses fewer',()=>{
 const {staleChunkCookies,hasAdminCookie}=require('./openmu-sign-in');
 expect(staleChunkCookies('OpenMU.AdminPanel.Auth=chunks-3; OpenMU.AdminPanel.AuthC1=a; OpenMU.AdminPanel.AuthC2=b; OpenMU.AdminPanel.AuthC3=c',['OpenMU.AdminPanel.Auth=chunks-2; path=/','OpenMU.AdminPanel.AuthC1=x; path=/','OpenMU.AdminPanel.AuthC2=y; path=/']).map((c:string)=>c.split('=')[0])).toEqual(['OpenMU.AdminPanel.AuthC3']);
 expect(staleChunkCookies('OpenMU.AdminPanelXAuthC1=a',[])).toEqual([]);
 expect(hasAdminCookie('mu_console=1; OpenMU.AdminPanel.Auth=abc')).toBe(true);
 expect(hasAdminCookie('mu_console=1; OpenMU.AdminPanel.Auth=')).toBe(false);
});
test('the second factor is sent with the password and its answers are told apart',async()=>{
 const {secondFactorFrom}=require('./openmu-sign-in');
 const bodies:any[]=[];
 const answer=(status:number,secondFactor?:string)=>(async(_:string,init:RequestInit)=>{bodies.push(JSON.parse(String(init.body)));return secondFactor?Response.json({secondFactor},{status}):new Response(null,{status});}) as unknown as typeof fetch;
 expect((await openMuPasswordSignIn('qa','pw',{fetcher:answer(409,'required')})).status).toBe('twoFactorCode');
 expect(bodies[0]).toEqual({loginName:'qa',password:'pw'});
 expect((await openMuPasswordSignIn('qa','pw',{fetcher:answer(401,'invalid'),secondFactor:{code:'123456',recovery:false}})).status).toBe('twoFactorInvalid');
 expect(bodies[1]).toEqual({loginName:'qa',password:'pw',twoFactorCode:'123456',isRecoveryCode:false});
 expect((await openMuPasswordSignIn('qa','pw',{fetcher:answer(409,'setup')})).status).toBe('twoFactorSetup');
 expect((await openMuPasswordSignIn('qa','pw',{fetcher:answer(401)})).status).toBe('mismatch');
 expect(secondFactorFrom({code:' 123 456 '})).toEqual({code:'123456',recovery:false});
 expect(secondFactorFrom({code:'abcd-efgh',recovery:true})).toEqual({code:'abcdefgh',recovery:true});
 expect(secondFactorFrom({})).toBeNull();
 expect(secondFactorFrom({code:'12'})).toBeNull();
 expect(secondFactorFrom({code:'<script>'})).toBeNull();
 expect(secondFactorFrom({code:123456})).toBeNull();
});
