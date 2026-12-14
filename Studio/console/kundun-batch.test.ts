import {expect,test} from 'bun:test';
import {prepareKundunBatch,validateKundunBatchRequest,verifyKundunBatchDetails,verifyKundunBatchPreview} from './kundun-batch';
import {kundunBatchEligible,kundunBatchRequest,kundunBatchSpace} from './public/studio/model.js';
import {identity,ids,kundun,snapshot} from './item-fixtures';

const request=(overrides:any={})=>({action:'itemBatch',characterName:'qaDk',itemId:ids.box,level:9,quantity:5,vault:false,...overrides});

test('a batch request is closed: 2 to 30 boxes of +1 to +5, with an exact field set',()=>{
 expect(()=>validateKundunBatchRequest(request())).not.toThrow();
 for(const bad of [{quantity:1},{quantity:31},{quantity:2.5},{level:7},{level:13},{vault:'no'},{itemId:'x'},{characterName:'ab'},{extra:true}])
  expect(()=>validateKundunBatchRequest(request(bad))).toThrow();
 expect(()=>validateKundunBatchRequest(null)).toThrow();
});

test('only the 1 × 1 Box of Kundun is eligible, within its Level range',()=>{
 expect(kundunBatchEligible(kundun(),8)).toBe(true);
 expect(kundunBatchEligible(kundun(),7)).toBe(false);
 expect(kundunBatchEligible(kundun({maxLevel:10}),11)).toBe(false);
 expect(kundunBatchEligible(kundun({width:2}),9)).toBe(false);
 expect(kundunBatchEligible({...kundun(),number:12},9)).toBe(false);
});

test('the browser counts free cells of the verified storage before offering a batch',()=>{
 const data=snapshot();
 expect(kundunBatchSpace(data,false)).toMatchObject({ready:true,free:64});
 expect(kundunBatchSpace(data,true)).toMatchObject({ready:true,free:120});
 expect(kundunBatchSpace(snapshot({vault:null,vaultTotal:null}),true)).toEqual({ready:false,reason:'missingVault'});
 expect(kundunBatchSpace(snapshot({online:true}),false)).toEqual({ready:false,reason:'online'});
 expect(kundunBatchRequest(data,kundun(),9,30)).toEqual({action:'itemBatch',characterName:'qaDk',itemId:ids.box,level:9,quantity:30,vault:false});
 const nearlyFull=snapshot({inventory:Array.from({length:40},(_,n)=>({id:ids.sword.slice(0,-3)+String(100+n),itemSlot:12+n,width:1,height:1})),inventoryTotal:40});
 expect(()=>kundunBatchRequest(nearlyFull,kundun(),9,30)).toThrow('espacio');
 expect(kundunBatchRequest(nearlyFull,kundun(),9,24).quantity).toBe(24);
 expect(()=>kundunBatchRequest(data,kundun(),9,31)).toThrow('30');
 expect(()=>kundunBatchRequest(data,kundun(),9,1)).toThrow();
});

test('the server refuses a batch for an account that is in the game or a wrong Item',()=>{
 const data=snapshot();
 const ok=prepareKundunBatch(request(),data,identity,ids.configuration,kundun());
 expect(ok.tool).toBe('studio_items_kundun_batch');
 expect(ok.args).toMatchObject({configurationId:ids.configuration,itemId:ids.box,level:9,quantity:5,vault:false});
 expect(ok.freeSlots.length).toBe(64);
 expect(ok.storageId).toBe(ids.inventory);
 expect(ok.title).toContain('5 ×');
 expect(()=>prepareKundunBatch(request(),snapshot({online:true}),identity,ids.configuration,kundun())).toThrow('Desconecta');
 expect(()=>prepareKundunBatch(request(),snapshot({accountOnline:true}),identity,ids.configuration,kundun())).toThrow('Desconecta');
 expect(()=>prepareKundunBatch(request({characterName:'qaOther'}),data,identity,ids.configuration,kundun())).toThrow('Desconecta');
 expect(()=>prepareKundunBatch(request(),data,identity,ids.configuration,kundun({number:12}))).toThrow('variante');
 expect(()=>prepareKundunBatch(request({level:12}),data,identity,ids.configuration,kundun({maxLevel:10}))).toThrow('variante');
 expect(()=>prepareKundunBatch(request({vault:true}),snapshot({vault:null,vaultTotal:null}),identity,ids.configuration,kundun())).toThrow('Vault Keeper');
 expect(()=>prepareKundunBatch(request({vault:true}),data,identity,ids.configuration,kundun()).freeSlots.length).not.toThrow();
});

test('not enough free cells is refused with the counts',()=>{
 const full=Array.from({length:62},(_,n)=>({id:ids.sword.slice(0,-3)+String(100+n),itemSlot:12+n,width:1,height:1}));
 const data=snapshot({inventory:full,inventoryTotal:full.length});
 expect(()=>prepareKundunBatch(request({quantity:5}),data,identity,ids.configuration,kundun())).toThrow('2 casillas libres');
});

test('the OpenMU review must repeat the exact batch, account and cells',()=>{
 const data=snapshot(),prepared=prepareKundunBatch(request(),data,identity,ids.configuration,kundun());
 const slots=prepared.freeSlots.slice(0,5);
 const side=()=>({id:ids.character,identity:{...identity},storageId:ids.inventory,storageFingerprint:'a'.repeat(64)});
 const result=(batch:any={})=>({confirmationToken:'b'.repeat(64),expiresAt:new Date(Date.now()+60000).toISOString(),configurationId:ids.configuration,action:'itemBatch',targetId:ids.box,restartRequired:false,
  change:{before:side(),after:{...side(),itemBatch:{itemId:ids.box,level:9,quantity:5,vault:false,name:'Box of Kundun +1',freeBefore:64,slots,...batch}}}});
 expect(()=>verifyKundunBatchPreview(result(),request(),prepared)).not.toThrow();
 expect(()=>verifyKundunBatchPreview(result({quantity:4}),request(),prepared)).toThrow('no confirmó');
 expect(()=>verifyKundunBatchPreview(result({level:10}),request(),prepared)).toThrow('no confirmó');
 expect(()=>verifyKundunBatchPreview(result({slots:[...slots.slice(0,4),slots[0]]}),request(),prepared)).toThrow('no confirmó');
 expect(()=>verifyKundunBatchPreview(result({freeBefore:60}),request(),prepared)).toThrow('espacio');
 expect(()=>verifyKundunBatchPreview({...result(),configurationId:ids.box},request(),prepared)).toThrow('vigente');
 expect(()=>verifyKundunBatchPreview({...result(),expiresAt:new Date(Date.now()-1000).toISOString()},request(),prepared)).toThrow('vigente');
 const other=result();other.change.after.identity={...identity,accountName:'someoneelse'};
 expect(()=>verifyKundunBatchDetails({...other.change,action:'itemBatch',targetId:ids.box,restartRequired:false},request(),prepared.args)).toThrow('no confirmó');
});

test('single-cell Jewels at Level 0 join the batch delivery; other Jewel Levels and items do not',()=>{
 const jewel={...kundun(),group:14,number:13,name:'Jewel of Bless',maxLevel:0};
 expect(kundunBatchEligible(jewel,0)).toBe(true);
 expect(kundunBatchEligible(jewel,8)).toBe(false);
 expect(kundunBatchEligible({...jewel,number:12},0)).toBe(false);
 expect(kundunBatchEligible({...jewel,group:12,number:15},0)).toBe(true);
 expect(kundunBatchEligible(kundun(),0)).toBe(false);
 expect(()=>validateKundunBatchRequest(request({level:0}))).not.toThrow();
 expect(()=>validateKundunBatchRequest(request({level:1}))).toThrow();
 const prepared=prepareKundunBatch(request({level:0,quantity:20}),snapshot(),identity,ids.configuration,jewel);
 expect(prepared.title).toBe('Entregar 20 × Jewel of Bless a qaDk');
 expect(()=>prepareKundunBatch(request({level:0}),snapshot(),identity,ids.configuration,kundun())).toThrow();
 expect(kundunBatchRequest(snapshot(),jewel,0,20)).toEqual({action:'itemBatch',characterName:'qaDk',itemId:jewel.id,level:0,quantity:20,vault:false});
});
