import {expect,test} from 'bun:test';
import {PACKED_JEWELS,economySample,packedPieces} from './item-census';
import {jewelReader,trend} from './public/studio/economy-model.js';

const holding=(group:number,number:number,level=0)=>({id:`${group}-${number}-${level}-${Math.random()}`,group,number,level});
const census=(holdings:any[])=>({at:'2026-12-10T00:00:00.000Z',durationMs:1,accounts:1,characters:1,zen:0,characterZen:0,vaultZen:0,partial:[],holdings}) as any;

test('a packed Jewel holds (level + 1) × 10 single Jewels',()=>{
 expect([0,1,2].map(packedPieces)).toEqual([10,20,30]);
 expect(packedPieces(9)).toBe(30);expect(packedPieces(-1)).toBe(10);expect(packedPieces(Number.NaN)).toBe(10);
});

test('the economy counts singles and the contents of bundles',()=>{
 const sample=economySample(census([holding(14,13),holding(14,13),holding(12,30,2),holding(12,31,0),holding(12,141,1),holding(12,15)]));
 expect(sample.jewels['Jewel of Bless']).toBe(2+30);
 expect(sample.jewels['Jewel of Soul']).toBe(10);
 expect(sample.jewels['Jewel of Chaos']).toBe(1+20);
 expect(sample.jewels['Jewel of Life']).toBe(0);
 expect(sample.jewelBundles).toBe(true);
});

test('every bundle number is a distinct group 12 item',()=>{
 expect(new Set(Object.values(PACKED_JEWELS)).size).toBe(7);
});

test('older samples without bundles are not compared with new ones',()=>{
 const day=(n:number)=>new Date(Date.UTC(2026,11,n)).toISOString();
 const samples=[
  {at:day(1),zen:0,jewels:{'Jewel of Bless':5}},
  {at:day(5),zen:0,jewels:{'Jewel of Bless':5}},
  {at:day(9),zen:0,jewelBundles:true,jewels:{'Jewel of Bless':35}},
  {at:day(10),zen:0,jewelBundles:true,jewels:{'Jewel of Bless':37}},
 ];
 const read=jewelReader(samples,'Jewel of Bless');
 expect(read(samples[0])).toBeUndefined();
 expect(trend(samples,read,{now:new Date(day(10))})).toMatchObject({latest:37,change:2});
 const old=[samples[0],samples[1]];
 expect(trend(old,jewelReader(old,'Jewel of Bless'),{now:new Date(day(5))})).toMatchObject({latest:5});
});
