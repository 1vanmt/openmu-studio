import {describe,expect,test} from 'bun:test';
import {prepareWorld,readWorld,worldActions,worldMapActions,worldPreview} from './world-management';

const cfg='11111111-1111-4111-8111-111111111111',map='22222222-2222-4222-8222-222222222222',spawn='33333333-3333-4333-8333-333333333333';

describe('prepareWorld rates',()=>{
 const rate=(extra:Record<string,unknown>)=>prepareWorld({action:'worldRate',configurationId:cfg,serverId:null,...extra});
 test('experience and master experience need 1 to 1000, as OpenMU requires',()=>{
  expect(rate({rate:'experience',value:1}).args).toMatchObject({rate:'experience',value:1,serverId:null});
  expect(rate({rate:'masterExperience',value:1000}).tool).toBe('rates_set');
  for(const value of [0,0.5,1001,Number.NaN,'5'])for(const name of ['experience','masterExperience'])expect(()=>rate({rate:name,value})).toThrow();
 });
 test('Zen may still go down to 0 and never above 1000',()=>{
  expect(rate({rate:'money',value:0}).args.value).toBe(0);
  expect(()=>rate({rate:'money',value:1001})).toThrow();
 });
 test('only experience can target one server',()=>{
  expect(rate({rate:'experience',value:5,serverId:2}).target).toBe('2');
  expect(()=>rate({rate:'masterExperience',value:5,serverId:2})).toThrow('globales');
  expect(()=>rate({rate:'bogus',value:5})).toThrow();
 });
 test('extra fields and a missing configuration are refused',()=>{
  expect(()=>rate({rate:'experience',value:5,surprise:true})).toThrow('no permitidos');
  expect(()=>prepareWorld({action:'worldRate',rate:'experience',value:5,serverId:null})).toThrow();
 });
});

describe('prepareWorld other actions',()=>{
 test('an unknown action is refused',()=>{
  expect(()=>prepareWorld({action:'worldDelete',configurationId:cfg})).toThrow('no disponible');
  expect(()=>prepareWorld(null)).toThrow();
 });
 test('respawn time is bounded to a week',()=>{
  const body={action:'worldRespawn',configurationId:cfg,monsterNumber:14};
  expect(prepareWorld({...body,seconds:604800}).tool).toBe('respawns_update');
  expect(()=>prepareWorld({...body,seconds:604801})).toThrow();
  expect(()=>prepareWorld({...body,seconds:-1})).toThrow();
 });
 test('a spawn rectangle must be ordered and inside the map',()=>{
  const body={action:'worldSpawn',configurationId:cfg,spawnId:spawn,mapDefinitionId:map,mapNumber:0,x1:10,y1:10,x2:20,y2:20,quantity:3};
  expect(prepareWorld(body).tool).toBe('world_spawns_update');
  expect(()=>prepareWorld({...body,x1:30})).toThrow();
  expect(()=>prepareWorld({...body,x2:256})).toThrow();
 });
 test('a shop price is a whole number up to 3 billion',()=>{
  const body={action:'worldShopPrice',configurationId:cfg,npcNumber:230,itemId:spawn,priceId:map};
  expect(prepareWorld({...body,price:3000000000}).args.price).toBe(3000000000);
  expect(()=>prepareWorld({...body,price:3000000001})).toThrow();
  expect(()=>prepareWorld({...body,price:1.5})).toThrow();
 });
 test('every prepared action is a known action',()=>{
  expect(worldActions.has('worldRate')).toBe(true);
  for(const action of worldMapActions)expect(worldActions.has(action)).toBe(true);
 });
});

describe('worldPreview',()=>{
 test('refuses an answer without a token or change',()=>{
  expect(()=>worldPreview({change:{}})).toThrow('revisión');
  expect(()=>worldPreview({confirmationToken:'t'})).toThrow('revisión');
 });
 test('refuses a review for another configuration, action or target',()=>{
  const body={action:'worldRate',configurationId:cfg,rate:'experience',value:5,serverId:null};
  const good={confirmationToken:'T',configurationId:cfg,action:'worldRate',targetId:'global',change:{before:{ExperienceRate:1},after:{ExperienceRate:5}},restartRequired:true};
  expect(()=>worldPreview({...good,configurationId:map},body)).toThrow('no corresponde');
  expect(()=>worldPreview({...good,targetId:'7'},body)).toThrow('no corresponde');
  expect(()=>worldPreview({...good,action:'worldDrop'},body)).toThrow('no corresponde');
 });
});

describe('readWorld',()=>{
 const calls:Array<[string,Record<string,unknown>]>=[];
 const invoke=async(tool:string,args:Record<string,unknown>)=>{calls.push([tool,args]);return {tool};};
 test('rates and access go to their fixed operations',async()=>{
  expect(await readWorld('rates',new URLSearchParams(),invoke)).toEqual({tool:'rates_get'});
  expect(await readWorld('access',new URLSearchParams(),invoke)).toEqual({tool:'world_access'});
 });
 test('an unknown section or a bad page size is refused',async()=>{
  await expect(readWorld('secrets',new URLSearchParams(),invoke)).rejects.toThrow();
  await expect(readWorld('spawns',new URLSearchParams({configurationId:cfg,limit:'101'}),invoke)).rejects.toThrow('entre 1 y 100');
 });
 test('events need a channel number',async()=>{
  await expect(readWorld('events',new URLSearchParams({configurationId:cfg}),invoke)).rejects.toThrow('canal');
  await expect(readWorld('events',new URLSearchParams({configurationId:cfg,serverId:'x'}),invoke)).rejects.toThrow('canal');
 });
});
