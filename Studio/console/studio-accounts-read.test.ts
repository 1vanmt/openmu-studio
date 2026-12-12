import {expect,test} from 'bun:test';
import {studioAccountRead,studioAuditDetail} from './studio-accounts';

const cookie='OpenMU.AdminPanel.Auth=example';
const request=(path:string)=>new Request('http://127.0.0.1:8091'+path,{headers:{host:'127.0.0.1:8091',cookie}});
const instance='11111111-2222-4333-8444-555555555555',power='66666666-2222-4333-8444-555555555555';
const channel=(id:number,over:Record<string,unknown>={})=>({id,description:'Server '+id,state:'Started',currentConnections:0,maximumConnections:100,instanceId:instance,canAnnounce:true,
 canRestart:true,canReload:true,canReloadConfiguration:true,powerRevision:instance,canStart:false,canStop:true,listeners:[{port:55901+id,bound:true}],...over});
const page=(items:any[],extra:Record<string,unknown>={})=>(async()=>Response.json({offset:0,limit:100,total:items.length,items,...extra})) as any;

test('one channel whose flags contradict its connections is marked instead of failing the list',async()=>{
 // OpenMU read CurrentConnections twice and answered canRestart with players connected.
 const bad=channel(1,{currentConnections:3});
 const result:any=await studioAccountRead(request('/x'),'channels',new URLSearchParams(),page([channel(0),bad,channel(2,{state:'Stopped',instanceId:null,canAnnounce:false,canRestart:false,canReload:false,canReloadConfiguration:false,canStop:false,canStart:true,powerRevision:power,listeners:[{port:55903,bound:false}]})]));
 expect(result.items.map((row:any)=>row.id)).toEqual([0,1,2]);
 expect(result.items[1]).toMatchObject({id:1,canRestart:false,canReload:false,canReloadConfiguration:false,canStop:false,inconsistent:true});
 expect(result.items[0].canRestart).toBe(true);
 expect(result.items[0].inconsistent).toBeUndefined();
 expect(result.items[2]).toMatchObject({canStart:true,canStop:false});
 expect(result.skipped).toBeUndefined();
});

test('a channel row that is not shaped like a channel is dropped and counted, the rest remain',async()=>{
 const result:any=await studioAccountRead(request('/x'),'channels',new URLSearchParams(),page([channel(0),{id:'x'},channel(0)]));
 expect(result.items.map((row:any)=>row.id)).toEqual([0]);
 expect(result.skipped).toBe(2);
});

const auditRow=(over:Record<string,unknown>={})=>({id:'aaaaaaaa-2222-4333-8444-555555555555',startedAt:'2026-12-01T10:00:00Z',completedAt:null,principalName:'admin',frontend:'Studio',operation:'accounts_search',outcome:'Succeeded',...over});

test('audit rows with overlong text are truncated and marked, not rejected',async()=>{
 const rows=[auditRow(),auditRow({id:'bbbbbbbb-2222-4333-8444-555555555555',operation:'o'.repeat(400),frontend:'f'.repeat(90)}),auditRow({id:'not-a-guid'})];
 const result:any=await studioAccountRead(request('/x'),'audit',new URLSearchParams(),(async()=>Response.json({offset:0,limit:25,total:3,items:rows})) as any);
 expect(result.items.length).toBe(2);
 expect(result.skipped).toBe(1);
 expect(result.items[0].truncated).toBeUndefined();
 expect(result.items[1].truncated).toBe(true);
 expect(result.items[1].operation.length).toBe(160);
 expect(result.items[1].frontend.length).toBe(64);
});

test('audit details over 16 KB become a marker instead of failing the entry',async()=>{
 const id='aaaaaaaa-2222-4333-8444-555555555555';
 const reply=(async()=>Response.json({entry:auditRow(),details:{arguments:{text:'x'.repeat(20000)},result:{ok:true}}})) as any;
 const detail:any=await studioAuditDetail(request('/x'),new URLSearchParams({id}),reply);
 expect(detail.details.arguments.truncated).toBe(true);
 expect(detail.details.result).toEqual({ok:true});
});
