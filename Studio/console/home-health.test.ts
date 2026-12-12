import {expect,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bannedAccounts,channelSummary,onlineChart,recentAccounts} from './public/studio/home-model.js';
import {channelTone,readAccounts} from './public/studio/home-app.js';
import {createOnlineHistory} from './online-history';

test('online history keeps one sample every few minutes and seven days at most',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'studio-online-'));
 let clock=new Date('2026-12-07T10:00:00Z');
 const history=createOnlineHistory(pathToFileURL(join(folder,'online.json')),{now:()=>clock});
 try{
  expect(await history.record(3)).toBe(true);
  clock=new Date('2026-12-07T10:01:00Z');
  expect(await history.record(4)).toBe(false);
  clock=new Date('2026-12-07T10:05:00Z');
  expect(await history.record(5)).toBe(true);
  await expect(history.record(-1)).rejects.toThrow();
  expect(await history.read(24)).toEqual({hours:24,peak:5,points:[{at:'2026-12-07T10:00:00.000Z',online:3},{at:'2026-12-07T10:05:00.000Z',online:5}]});
  clock=new Date('2026-12-15T10:05:00Z');
  expect(await history.record(1)).toBe(true);
  expect((await history.read(168)).points).toEqual([{at:'2026-12-15T10:05:00.000Z',online:1}]);
 }finally{await rm(folder,{recursive:true,force:true});}
});

test('chart places the newest sample on the right and scales to the peak',()=>{
 const now=new Date('2026-12-07T12:00:00Z');
 const chart=onlineChart({hours:24,points:[{at:'2026-12-07T11:50:00Z',online:0},{at:'2026-12-07T12:00:00Z',online:4},{at:'bad',online:9}]},{now});
 expect(chart).toMatchObject({hours:24,peak:4,latest:4,samples:2,gaps:0});
 expect(chart.path).toMatch(/^M\d+(\.\d)? 70 L320 2$/);
 expect(onlineChart(null,{now}).path).toBe('');
});

test('banned accounts list temporary bans first with their end time',()=>{
 const id=(n:number)=>'bf4ea201-0000-733a-6055-'+String(n).padStart(12,'0');
 const result=bannedAccounts({items:[{loginName:'perm',id:id(1)}],total:1},{items:[{loginName:'late',id:id(2)},{loginName:'soon',id:id(3)},{loginName:'gm',id:id(4)}],total:3},
  {items:[{accountId:id(2),until:'2026-12-09T00:00:00Z'},{accountId:id(3).toUpperCase(),until:'2026-12-08T00:00:00Z'}]});
 expect(result.total).toBe(4);
 expect(result.list.map(row=>row.loginName+':'+(row.until??row.kind))).toEqual(['soon:2026-12-08T00:00:00Z','late:2026-12-09T00:00:00Z','gm:temporary','perm:permanent']);
});

test('a temporary ban that is not confirmed yet is flagged as pending',()=>{
 const id=(n:number)=>'bf4ea201-0000-733a-6055-'+String(n).padStart(12,'0');
 const result=bannedAccounts(null,{items:[{loginName:'a',id:id(1)},{loginName:'b',id:id(2)}],total:2},{items:[{accountId:id(1),until:'2026-12-09T00:00:00Z',confirmed:false},{accountId:id(2),until:'2026-12-10T00:00:00Z',confirmed:true}]});
 expect(result.list.map(row=>row.loginName+':'+row.pending)).toEqual(['a:true','b:false']);
});

test('channel rows that share an id but disagree are all dropped',()=>{
 const rows=channelSummary({items:[{id:0,state:'Started',currentConnections:1},{id:0,state:'Stopped'},{id:1,state:'Started'},{id:1,state:'Started'}]});
 expect(rows.map(r=>r.id)).toEqual([1,1]);
});

test('channels keep only rows that say who they are',()=>{
 expect(channelSummary({items:[{id:0,description:'Server 0',state:'Started',currentConnections:2,maximumConnections:100},{state:'Started'},{id:1,state:'Stopped'}]}))
  .toEqual([{id:0,description:'Server 0',state:'Started',connections:2,maximum:100},{id:1,description:'Server 1',state:'Stopped',connections:null,maximum:null}]);
});

test('a gap in the samples breaks the line instead of joining across it',()=>{
 const now=new Date('2026-12-07T12:00:00Z');
 const chart=onlineChart({hours:24,points:[
  {at:'2026-12-07T09:00:00Z',online:2},{at:'2026-12-07T09:05:00Z',online:3},
  // OpenMU was down for almost two hours
  {at:'2026-12-07T11:00:00Z',online:1},{at:'2026-12-07T11:05:00Z',online:2},{at:'2026-12-07T11:40:00Z',online:5}]},{now});
 expect(chart.gaps).toBe(2);
 expect(chart.path.match(/M/g)?.length).toBe(3);
 // a lone sample is a dot, never connected to its neighbours
 expect(chart.path).toContain(' h0');
});

test('channels with no real limit (largest 32-bit integer) show no maximum',()=>{
 expect(channelSummary({items:[{id:5,description:'Discord',state:'Started',currentConnections:0,maximumConnections:2147483647}]})[0].maximum).toBeNull();
});

test('only Server 0 stopped is an alarm: other stopped channels are calm',()=>{
 const rows=[{id:0,state:'Stopped'},{id:1,state:'Stopped'},{id:2,state:'Started'},{id:3,state:'Timeout'}];
 expect(channelTone(rows[0],rows)).toBe('stopped');
 expect(channelTone(rows[1],rows)).toBe('idle');
 expect(channelTone(rows[2],rows)).toBe('running');
 expect(channelTone(rows[3],rows)).toBe('unknown');
});

test('recent accounts say when the list is partial',()=>{
 const rows=[{id:'a',loginName:'x',state:'Normal',registrationDate:'2026-12-07T09:00:00Z'}];
 expect(recentAccounts(rows,new Date('2026-12-07T10:00:00Z'),6,{complete:false}).complete).toBe(false);
 expect(recentAccounts(rows,new Date('2026-12-07T10:00:00Z')).complete).toBeUndefined();
});

test('home reads every account page within a budget and reports when it stopped early',async()=>{
 const total=130,requested:number[]=[];
 const fetcher=(async(path:string)=>{
  const offset=Number(new URL(path,'http://x').searchParams.get('offset'));requested.push(offset);
  return Response.json({total,items:Array.from({length:Math.max(0,Math.min(20,total-offset))},(_,i)=>({loginName:'u'+(offset+i)}))});
 }) as any;
 const all=await readAccounts(fetcher);
 expect(all.items.length).toBe(130);expect(all.complete).toBe(true);
 expect([...new Set(requested)].sort((a,b)=>a-b)).toEqual([0,20,40,60,80,100,120]);
 const limited=await readAccounts(fetcher,{pages:3});
 expect(limited.items.length).toBe(60);expect(limited.complete).toBe(false);
 // a failing later page keeps what was read and says it is incomplete
 const flaky=(async(path:string)=>new URL(path,'http://x').searchParams.get('offset')==='40'?new Response('{}',{status:500}):Response.json({total,items:[{loginName:'z'}]})) as any;
 const partial=await readAccounts(flaky);
 expect(partial.status).toBe(200);expect(partial.complete).toBe(false);
 expect((await readAccounts((async()=>new Response('{}',{status:503})) as any)).status).toBe(503);
});
