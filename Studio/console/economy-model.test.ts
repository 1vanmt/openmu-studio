import {expect,test} from 'bun:test';
import {trend,seriesChart,holderRows,formatChange,totalZenReader,vaultZen} from './public/studio/economy-model.js';
import {OPENMU_TASKS,openMuTasksPanel} from './public/studio/openmu-tasks.js';

const now=new Date('2026-12-10T00:00:00Z');
const samples=[{at:'2026-12-01T00:00:00Z',zen:10,jewels:{'Jewel of Bless':1}},{at:'2026-12-05T00:00:00Z',zen:40,jewels:{'Jewel of Bless':3}},{at:'2026-12-09T00:00:00Z',zen:25,jewels:{'Jewel of Bless':5}},{at:'bad',zen:1}];

test('trend compares the latest sample with the first one inside the window',()=>{
 expect(trend(samples,row=>row.zen,{now})).toEqual({latest:25,change:-15,since:'2026-12-05T00:00:00Z'});
 expect(trend(samples,row=>row.jewels?.['Jewel of Bless'],{now}).change).toBe(2);
 expect(trend([],row=>row.zen,{now}).latest).toBeNull();
});

test('chart spans min to max and ignores invalid samples',()=>{
 const chart=seriesChart(samples,row=>row.zen,{now,days:30});
 expect([chart.samples,chart.min,chart.max]).toEqual([3,10,40]);
 expect(chart.points.split(' ').length).toBe(3);
});

test('holder rows carry duplicate flags and traits',()=>{
 const a={id:'x',accountName:'one',characterName:'Alpha',place:'Equipment',level:13,excellentOptions:3,ancient:false,sockets:0,harmony:false};
 const b={...a,characterName:'Beta',place:'Inventory'},c={...a,id:'y',accountName:'two',characterName:null,place:'Vault',excellentOptions:0};
 const rows=holderRows({holders:[a,b,c],sameId:[[a,b]],identical:[]});
 expect(rows.map(row=>row.flag)).toEqual(['same','same','']);
 expect(rows[0].traits).toEqual(['Excellent']);
 expect(rows[2].character).toBeNull();
 expect(formatChange(-15000,'es')).toBe('−15.000');
});

test('OpenMU task links stay on the local panel and escape their text',()=>{
 const html=openMuTasksPanel('es','http://127.0.0.1:8090',(v:string)=>String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;'));
 expect(OPENMU_TASKS.every(([path])=>/^\/[a-z-]+$/.test(path))).toBe(true);
 expect((html.match(/href="http:\/\/127\.0\.0\.1:8090\//g)??[]).length).toBe(OPENMU_TASKS.length);
});

test('total Zen includes the Vault and leaves out older samples without it',()=>{
 const mixed=[...samples.slice(0,3),{at:'2026-12-09T06:00:00Z',zen:125,characterZen:25,vaultZen:100,jewels:{}},{at:'2026-12-09T12:00:00Z',zen:140,characterZen:30,vaultZen:110,jewels:{}}];
 const total=totalZenReader(mixed);
 expect(trend(mixed,total,{now})).toEqual({latest:140,change:15,since:'2026-12-09T06:00:00Z'});
 expect(seriesChart(mixed,total,{now}).samples).toBe(2);
 expect(trend(mixed,vaultZen,{now})).toMatchObject({latest:110,change:10});
 // Before any Vault sample, the old character totals still show.
 expect(trend(samples,totalZenReader(samples),{now}).latest).toBe(25);
 expect(trend(samples,vaultZen,{now}).latest).toBeNull();
});
