import {describe,expect,test} from 'bun:test';
import {prepareShop,shopHistoryBinding,shopOperations,shopOptions,shopPreviewCapabilities,shopReadRequest,verifyShopApplied} from './shop-management';
import {fp,id,layout,preview} from './shop-test-fixtures';

const base=()=>({action:'worldShopAssortment',configurationId:id(1),merchantId:id(230),storageId:id(500),expectedFingerprint:fp(),operations:[{type:'remove',itemId:id(10)}]});

describe('shop Options',()=>{
 test('accepts only known fields with the right types',()=>{
  expect(shopOptions({skill:true,luck:false,optionLevel:3,excellentOptions:1,fenrirVariant:null})).toEqual({skill:true,luck:false,optionLevel:3,excellentOptions:1,fenrirVariant:null});
  expect(()=>shopOptions({skill:'yes'})).toThrow('Skill y Luck');
  expect(()=>shopOptions({optionLevel:256})).toThrow('entre 0 y 255');
  expect(()=>shopOptions({fenrirVariant:'green'})).toThrow('Fenrir');
  expect(()=>shopOptions({secret:1})).toThrow('no permitidos');
 });
});

describe('shop operations',()=>{
 const add=(clientId=id(901),extra:any={})=>({type:'add',clientId,definitionId:id(110),itemSlot:5,level:0,quantity:null,options:{skill:false,luck:false,optionLevel:0,excellentOptions:0,fenrirVariant:null},...extra});
 test('one to twenty operations, each of a known type',()=>{
  expect(()=>shopOperations([])).toThrow('entre 1 y 20');
  expect(()=>shopOperations(Array.from({length:21},()=>({type:'remove',itemId:id(10)})))).toThrow('entre 1 y 20');
  expect(()=>shopOperations([{type:'sell',itemId:id(10)}])).toThrow('no disponible');
 });
 test('slots and levels stay inside the shop',()=>{
  expect(shopOperations([add()])[0]).toMatchObject({type:'add',itemSlot:5});
  expect(()=>shopOperations([add(id(901),{itemSlot:120})])).toThrow();
  expect(()=>shopOperations([add(id(901),{level:16})])).toThrow();
  expect(()=>shopOperations([{type:'move',itemId:id(10),itemSlot:-1}])).toThrow();
 });
 test('a proposed product identity cannot repeat',()=>{
  expect(()=>shopOperations([add(id(901)),add(id(901))])).toThrow('repetida');
 });
 test('an update must state Level, units and the Options decision',()=>{
  expect(()=>shopOperations([{type:'update',itemId:id(10),level:3}])).toThrow('Revisa Level');
  expect(shopOperations([{type:'update',itemId:id(10),level:3,quantity:null,options:null}])[0]).toMatchObject({options:null});
 });
 test('complete Options are required when they are given',()=>{
  expect(()=>shopOperations([add(id(901),{options:{skill:true}})])).toThrow('conjunto completo');
 });
});

describe('prepareShop',()=>{
 test('binds the tool to the exact storage and fingerprint',()=>{
  const prepared=prepareShop(base());
  expect(prepared).toMatchObject({tool:'shops_assortment_update',target:id(500),scope:'world'});
  expect(prepared.title).toContain('1 cambios');
 });
 test('refuses another action, extra fields and a bad fingerprint',()=>{
  expect(()=>prepareShop({...base(),action:'worldShop'})).toThrow('no disponible');
  expect(()=>prepareShop({...base(),tool:'x'})).toThrow('no permitidos');
  expect(()=>prepareShop({...base(),expectedFingerprint:'abc'})).toThrow('distribución');
  expect(()=>prepareShop({...base(),storageId:'0'.repeat(8)+'-0000-0000-0000-'+'0'.repeat(12)})).toThrow('identidad');
 });
});

describe('shop reads',()=>{
 const query=(values:Record<string,string>)=>new URLSearchParams(values);
 test('the layout read needs only the shop',()=>{
  expect(shopReadRequest('shops/layout',query({configurationId:id(1),merchantId:id(230)}))).toEqual({tool:'shops_layout',args:{configurationId:id(1),merchantId:id(230)}});
  expect(()=>shopReadRequest('shops/layout',query({configurationId:id(1),merchantId:id(230),extra:'1'}))).toThrow('no disponible');
  expect(()=>shopReadRequest('shops/other',query({}))).toThrow('no disponible');
 });
 test('the catalog read is bounded',()=>{
  const q={configurationId:id(1),merchantId:id(230),storageId:id(500),layoutFingerprint:fp()};
  expect(shopReadRequest('shops/catalog',query({...q,q:'sword',limit:'50'})).args).toMatchObject({text:'sword',offset:0,limit:50});
  expect(()=>shopReadRequest('shops/catalog',query({...q,limit:'101'}))).toThrow();
  expect(()=>shopReadRequest('shops/catalog',query({...q,offset:'-1'}))).toThrow('numérica');
 });
 test('capabilities normalise their Options JSON',()=>{
  const q={configurationId:id(1),merchantId:id(230),storageId:id(500),layoutFingerprint:fp(),definitionId:id(110),level:'3'};
  const request=shopReadRequest('shops/capabilities',query({...q,optionsJson:'{"skill":true}'}));
  expect(request.args.optionsJson).toBe('{"skill":true}');
  expect(()=>shopReadRequest('shops/capabilities',query({...q,optionsJson:'{"x":1}'}))).toThrow('Options no válida');
 });
});

describe('shop capability proofs and history',()=>{
 test('an update with no new Options needs no capability proof',async()=>{
  let called=false;
  const proofs=await shopPreviewCapabilities(base(),layout(),async()=>{called=true;return {};});
  expect(proofs).toEqual({});expect(called).toBe(false);
 });
 test('a capability answer for another product is refused',async()=>{
  const body={...base(),operations:[{type:'add',clientId:id(901),definitionId:id(110),itemSlot:5,level:0,quantity:null,options:{skill:false,luck:false,optionLevel:0,excellentOptions:0,fenrirVariant:null}}]};
  await expect(shopPreviewCapabilities(body,layout(),async()=>({configurationId:id(1)}))).rejects.toThrow('capacidades');
 });
 test('history binds fingerprints, not tokens, and needs a real change',()=>{
  const source=layout();
  const result=preview(base(),source);
  const binding=shopHistoryBinding(base(),result);
  expect(binding).toMatchObject({action:'worldShopAssortment',beforeFingerprint:fp(),afterFingerprint:fp('b')});
  expect(JSON.stringify(binding)).not.toContain('confirmationToken');
  const same=structuredClone(result);same.layoutReview.after.fingerprint=fp();same.change.afterFingerprint=fp();
  expect(()=>shopHistoryBinding(base(),same)).toThrow('huellas');
 });
 test('an applied result must match the reviewed change exactly',()=>{
  const binding=shopHistoryBinding(base(),preview(base()));
  const applied={status:'applied',action:'worldShopAssortment',targetId:binding.storageId,configurationId:binding.configurationId,merchantId:binding.merchantId,storageId:binding.storageId,
   change:{beforeFingerprint:binding.beforeFingerprint,afterFingerprint:binding.afterFingerprint},restartRequired:true,loadedValuesVerified:false};
  expect(()=>verifyShopApplied(applied,binding)).not.toThrow();
  expect(()=>verifyShopApplied({...applied,status:'pending'},binding)).toThrow('no confirma');
  expect(()=>verifyShopApplied({...applied,loadedValuesVerified:true},binding)).toThrow('no confirma');
  expect(()=>verifyShopApplied({...applied,change:{...applied.change,afterFingerprint:fp('d')}},binding)).toThrow('no confirma');
 });
});
