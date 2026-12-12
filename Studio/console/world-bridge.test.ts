import {describe,expect,test} from 'bun:test';
import {adminCookie,createWorldBridge,WorldAccessError,worldCookieKey,worldRoutes} from './world-bridge';

const request=(cookie:string|null='OpenMU.AdminPanel.Auth=abc123',host='127.0.0.1:8091')=>
 new Request('http://'+host+'/api/x',{headers:{host,...(cookie?{cookie}:{})}});
const reply=(status:number,body:unknown=null)=>(async()=>new Response(body===null?null:JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}})) as unknown as typeof fetch;
const failure=async(promise:Promise<unknown>)=>{try{await promise;}catch(error){return error as WorldAccessError;}throw new Error('Expected a refusal.');};

describe('adminCookie',()=>{
 test('forwards only the complete admin cookie',()=>{
  expect(adminCookie('a=1; OpenMU.AdminPanel.Auth=abc123; other=2')).toBe('OpenMU.AdminPanel.Auth=abc123');
 });
 test('asks for sign-in when there is no admin cookie',()=>{
  expect(()=>adminCookie('console=1')).toThrow(WorldAccessError);
  try{adminCookie(null);}catch(error){expect((error as WorldAccessError).status).toBe(428);}
 });
 test('rebuilds chunked cookies and refuses incomplete ones',()=>{
  const chunked='OpenMU.AdminPanel.Auth=chunks-2; OpenMU.AdminPanel.AuthC1=aaa; OpenMU.AdminPanel.AuthC2=bbb';
  expect(adminCookie(chunked)).toBe('OpenMU.AdminPanel.Auth=chunks-2; OpenMU.AdminPanel.AuthC1=aaa; OpenMU.AdminPanel.AuthC2=bbb');
  expect(()=>adminCookie('OpenMU.AdminPanel.Auth=chunks-2; OpenMU.AdminPanel.AuthC1=aaa')).toThrow();
  expect(()=>adminCookie('OpenMU.AdminPanel.Auth=a b')).toThrow();
 });
 test('applies a validated profile suffix',()=>{
  expect(adminCookie('OpenMU.AdminPanel.Auth.qa=zzz','qa')).toBe('OpenMU.AdminPanel.Auth.qa=zzz');
  expect(()=>adminCookie('OpenMU.AdminPanel.Auth=zzz','bad suffix!')).toThrow();
 });
 test('the cookie key never exposes the cookie',()=>{
  const key=worldCookieKey('OpenMU.AdminPanel.Auth=abc123');
  expect(key).toMatch(/^[a-f0-9]{64}$/);expect(key).not.toContain('abc123');
 });
});

describe('world routes',()=>{
 test('are a frozen allow-list with fixed methods',()=>{
  expect(Object.isFrozen(worldRoutes)).toBe(true);
  expect(worldRoutes.rates_set).toEqual({path:'rates',method:'POST'});
  expect(worldRoutes.rates_get.method).toBe('GET');
 });
 test('an unknown operation never reaches OpenMU',async()=>{
  let called=false;
  const bridge=createWorldBridge(request(),(async()=>{called=true;return new Response('{}');}) as unknown as typeof fetch);
  const error=await failure(bridge.invoke('../../secret'));
  expect(error.message).toContain('no disponible');expect(called).toBe(false);
 });
 test('refuses hosts other than loopback',()=>{
  expect(()=>createWorldBridge(request(undefined,'evil.example:8091'))).toThrow();
 });
});

describe('invoke outcomes',()=>{
 test('returns the JSON object on success and sends GET arguments in the query',async()=>{
  const urls:string[]=[];
  const bridge=createWorldBridge(request(),(async(url:URL)=>{urls.push(String(url));return new Response('{"ok":true}');}) as unknown as typeof fetch);
  expect(await bridge.invoke('rates_get',{serverId:3,skip:undefined})).toEqual({ok:true});
  expect(urls[0]).toContain('/api/world-management/rates?serverId=3');expect(urls[0]).not.toContain('skip');
 });
 test('401 and 403 ask to sign in again',async()=>{
  for(const status of [401,403]){
   const error=await failure(createWorldBridge(request(),reply(status)).invoke('rates_set',{}));
   expect(error.status).toBe(428);
  }
 });
 test('409 and a plain refusal keep their meaning',async()=>{
  const conflict=await failure(createWorldBridge(request(),reply(409)).invoke('rates_set',{}));
  expect([conflict.status,conflict.message]).toEqual([409,expect.stringContaining('cambió')]);
  const refused=await failure(createWorldBridge(request(),reply(400)).invoke('rates_set',{}));
  expect(refused.status).toBe(400);
 });
 test('a failed write whose outcome is unknown is uncertain, never "rejected"',async()=>{
  for(const status of [500,502,503,504,408,429]){
   const error=await failure(createWorldBridge(request(),reply(status)).invoke('rates_set',{apply:true}));
   expect(error.status).toBe(503);expect(error.message).toContain('Comprobar resultado');expect(error.message).not.toContain('rechazó este cambio');
  }
 });
 test('a server error while preparing a review does not claim an unknown outcome',async()=>{
  for(const status of [500,503]){
   const error=await failure(createWorldBridge(request(),reply(status)).invoke('rates_set',{}));
   expect(error.status).toBe(503);expect(error.message).toContain('Nothing was changed');expect(error.message).not.toContain('did not confirm whether');
  }
 });
 test('a failed read stays a plain failure',async()=>{
  const error=await failure(createWorldBridge(request(),reply(500)).invoke('rates_get',{}));
  expect(error.status).toBe(400);
 });
 test('a network failure is uncertain',async()=>{
  const bridge=createWorldBridge(request(),(async()=>{throw new Error('socket closed');}) as unknown as typeof fetch);
  const error=await failure(bridge.invoke('rates_set',{}));
  expect(error.status).toBe(503);expect(error.message).toContain('Historial');
 });
 test('an answer that is not an object is not trusted',async()=>{
  const error=await failure(createWorldBridge(request(),reply(200,[1,2])).invoke('rates_get',{}));
  expect(error.status).toBe(503);
 });
});

describe('Recipe and schedule refusals',()=>{
 test('a Recipe refusal carries the reason OpenMU gave',async()=>{
  const error=await failure(createWorldBridge(request(),reply(409,{error:'The active configuration changed. Refresh the Recipe.'})).invoke('definitions_recipe_edit',{}));
  expect(error.status).toBe(409);expect(error.message).toContain('Motivo de OpenMU: The active configuration changed.');
 });
 test('an oversized or non-text reason is dropped, a server error stays uncertain',async()=>{
  const long=await failure(createWorldBridge(request(),reply(400,{error:'x'.repeat(400)})).invoke('definitions_recipe_edit',{}));
  expect(long.message).not.toContain('Motivo');
  const down=await failure(createWorldBridge(request(),reply(500)).invoke('definitions_recipe_edit',{}));
  expect(down.status).toBe(503);expect(down.message).toContain('Auditoría');
 });
 test('a schedule refusal shows OpenMU’s short message',async()=>{
  const error=await failure(createWorldBridge(request(),reply(400,{error:'Start time is in the past.'})).invoke('events_schedule_edit',{}));
  expect([error.status,error.message]).toEqual([400,'Start time is in the past.']);
 });
 test('the Kundun batch separates a refusal from an unknown outcome',async()=>{
  expect((await failure(createWorldBridge(request(),reply(400)).invoke('studio_items_kundun_batch',{}))).status).toBe(400);
  expect((await failure(createWorldBridge(request(),reply(423)).invoke('studio_items_kundun_batch',{}))).status).toBe(409);
  expect((await failure(createWorldBridge(request(),reply(500)).invoke('studio_items_kundun_batch',{}))).status).toBe(503);
 });
});
