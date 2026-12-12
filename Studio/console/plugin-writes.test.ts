import {expect,test} from 'bun:test';
import {handleStudioPlugins} from './studio-plugins';

const id='94fdc146-70ba-4c98-b053-1ddf408a2201',token='A'.repeat(64),fp='B'.repeat(64),fp2='C'.repeat(64);
const json=(value:unknown,status=200)=>Response.json(value,{status});
const url=new URL('http://127.0.0.1:8091/api/studio-plugins/active');
const request=(body:unknown)=>new Request(url,{method:'POST',body:JSON.stringify(body),headers:{host:'127.0.0.1:8091',cookie:'OpenMU.AdminPanel.Auth=example','Content-Type':'application/json'}});
const change={kind:'plugin',revertAvailable:true,pluginId:id,before:{active:true},after:{active:false},stateFingerprint:fp,afterStateFingerprint:fp2};
const applied=(async()=>json({status:'applied',change})) as any;
const approved={pluginId:id,active:false,apply:true,confirmationToken:token};

test('an applied write runs inside the busy lock and is recorded',async()=>{
 const order:string[]=[],records:any[]=[];
 const response=await handleStudioPlugins(request(approved),url,{json,
  serialize:async run=>{order.push('lock');try{return await run();}finally{order.push('unlock');}},
  assertClear:async()=>{order.push('clear');},
  record:entry=>{order.push('record');records.push(entry);}},applied);
 expect(response!.status).toBe(200);
 // The lock already checks that nothing is pending, so the plain check is not repeated inside it (it would wait on itself).
 expect(order).toEqual(['lock','record','unlock']);
 expect(records).toEqual([{title:'Plugins: active',scope:'plugins',action:'active',target:id,outcome:'applied'}]);
 expect(JSON.stringify(records)).not.toContain(token);
});

test('a review is not locked or recorded, but still checks that nothing is pending',async()=>{
 const order:string[]=[];
 const review=(async()=>json({change,restartRequired:true,restartGuidance:'x',confirmationToken:token,expiresAt:new Date(Date.now()+60000).toISOString()})) as any;
 const response=await handleStudioPlugins(request({pluginId:id,active:false,apply:false}),url,{json,
  serialize:async run=>{order.push('lock');return run();},assertClear:async()=>{order.push('clear');},record:()=>{order.push('record');}},review);
 expect(response!.status).toBe(200);expect(order).toEqual(['clear']);
});

test('a write whose result cannot be confirmed is recorded as uncertain',async()=>{
 const records:any[]=[];
 const lost=await handleStudioPlugins(request(approved),url,{json,serialize:run=>run(),record:entry=>{records.push(entry);}},(async()=>{throw new Error('reset');}) as any);
 expect(lost!.status).toBe(503);expect((await lost!.json()).uncertain).toBe(true);
 const wrong=await handleStudioPlugins(request(approved),url,{json,serialize:run=>run(),record:entry=>{records.push(entry);}},(async()=>json({status:'applied',change:{...change,after:{active:true}}})) as any);
 expect(wrong!.status).toBe(502);
 expect(records.map(row=>row.outcome)).toEqual(['uncertain','uncertain']);
});

test('a refused or busy write is neither sent nor recorded',async()=>{
 let sent=0;const records:any[]=[];
 const busy=await handleStudioPlugins(request(approved),url,{json,
  serialize:async()=>{const {WorldAccessError}=await import('./world-bridge');throw new WorldAccessError('pending',409);},record:entry=>{records.push(entry);}},(async()=>{sent++;return json({});}) as any);
 expect(busy!.status).toBe(409);expect(sent).toBe(0);expect(records).toEqual([]);
 const refused=await handleStudioPlugins(request(approved),url,{json,serialize:run=>run(),record:entry=>{records.push(entry);}},(async()=>json({error:'changed'},409)) as any);
 expect(refused!.status).toBe(409);expect(records).toEqual([]);
});

test('a failing activity log never hides the result of a saved change',async()=>{
 const response=await handleStudioPlugins(request(approved),url,{json,serialize:run=>run(),record:()=>{throw new Error('disk full');}},applied);
 expect(response!.status).toBe(200);
});
