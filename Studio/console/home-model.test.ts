import {describe,expect,test} from 'bun:test';
import {pageTotal,rateLabel,recentAccounts,serviceSummary,worldSummary} from './public/studio/home-model.js';

describe('Studio home model',()=>{
 test('formats rates the way players read them',()=>{
  expect(rateLabel(100)).toBe('x100');
  expect(rateLabel(1.5)).toBe('x1.5');
  expect(rateLabel(0)).toBe('—');
  expect(rateLabel('5')).toBe('—');
 });
 test('reads only a live world profile',()=>{
  expect(worldSummary({live:{status:'available',experienceRate:100,masterExperienceRate:50,maximumLevel:400,maximumMasterLevel:200,maximumPartySize:5}}))
   .toEqual({experience:'x100',master:'x50',maximumLevel:400,maximumMasterLevel:200,party:5});
  expect(worldSummary({live:{status:'unavailable'}})).toBeNull();
  expect(worldSummary(null)).toBeNull();
 });
 test('counts accounts created today and lists the newest first',()=>{
  const now=new Date(2026,11,7,10,0);
  const rows=[
   {id:'a',loginName:'old',state:'Normal',registrationDate:new Date(2026,11,1).toISOString()},
   {id:'b',loginName:'fresh',state:'GameMaster',registrationDate:new Date(2026,11,7,9).toISOString()},
   {id:'c',loginName:'earlier',state:'Normal',registrationDate:new Date(2026,11,7,1).toISOString()},
   {loginName:'broken',registrationDate:'not a date'},
  ];
  const result=recentAccounts(rows,now,2);
  expect(result.today).toBe(2);
  expect(result.latest.map(row=>row.loginName)).toEqual(['fresh','earlier']);
  expect(recentAccounts(undefined)).toEqual({today:0,latest:[]});
 });
 test('summarizes services and ignores malformed rows',()=>{
  expect(serviceSummary({services:[{id:'game',status:'running'},{id:'database',status:'stopped'},{id:'x',status:'weird'}],backups:[]}))
   .toMatchObject({running:1,total:2,backup:null});
  expect(pageTotal({total:20})).toBe(20);
  expect(pageTotal({total:-1})).toBeNull();
 });
});
