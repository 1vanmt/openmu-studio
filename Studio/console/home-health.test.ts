import {expect,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {bannedAccounts,channelSummary,onlineChart} from './public/studio/home-model.js';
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
 const chart=onlineChart({hours:24,points:[{at:'2026-12-06T12:00:00Z',online:0},{at:'2026-12-07T12:00:00Z',online:4},{at:'bad',online:9}]},{now});
 expect(chart).toEqual({hours:24,peak:4,latest:4,samples:2,path:'M0 70 L320 2'});
 expect(onlineChart(null,{now}).path).toBe('');
});

test('banned accounts list temporary bans first with their end time',()=>{
 const id=(n:number)=>'bf4ea201-0000-733a-6055-'+String(n).padStart(12,'0');
 const result=bannedAccounts({items:[{loginName:'perm',id:id(1)}],total:1},{items:[{loginName:'late',id:id(2)},{loginName:'soon',id:id(3)},{loginName:'gm',id:id(4)}],total:3},
  {items:[{accountId:id(2),until:'2026-12-09T00:00:00Z'},{accountId:id(3).toUpperCase(),until:'2026-12-08T00:00:00Z'}]});
 expect(result.total).toBe(4);
 expect(result.list.map(row=>row.loginName+':'+(row.until??row.kind))).toEqual(['soon:2026-12-08T00:00:00Z','late:2026-12-09T00:00:00Z','gm:temporary','perm:permanent']);
});

test('channels keep only rows that say who they are',()=>{
 expect(channelSummary({items:[{id:0,description:'Server 0',state:'Started',currentConnections:2,maximumConnections:100},{state:'Started'},{id:1,state:'Stopped'}]}))
  .toEqual([{id:0,description:'Server 0',state:'Started',connections:2,maximum:100},{id:1,description:'Server 1',state:'Stopped',connections:null,maximum:null}]);
});
