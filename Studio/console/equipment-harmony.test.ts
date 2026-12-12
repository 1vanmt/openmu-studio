import {expect,test} from 'bun:test';
import {prepareHarmony} from './equipment-harmony';
import {harmonyDraft,harmonyProposal,harmonyStatus} from './public/studio/harmony-model.js';
import {identity,ids,snapshot} from './item-fixtures';

const fingerprint='c'.repeat(64),option='bbbbbbbb-0000-0000-0000-000000000001';
function item(over:any={}){
 return {id:ids.sword,definitionId:ids.box,name:'Kris||Kris',level:9,itemSlot:12,width:1,height:3,
  advancedOptions:{harmonyOptions:[]},
  editCapabilities:{harmonyDetails:{version:1,eligible:true,canClear:false,reasonCode:null,catalogFingerprint:fingerprint,
   binding:{identity:{...identity},itemId:ids.sword,definitionId:ids.box,storage:'inventory',itemLevel:9},
   choices:[{optionId:option,name:'Minimum Attack Power',levels:[{level:0,requiredItemLevel:0,valueText:'+2'},{level:5,requiredItemLevel:9,valueText:'+14'}]}]}},
  ...over};
}
const state=(over:any={})=>snapshot({inventory:[item()],inventoryTotal:1,...over});
const body=(payload:any={},over:any={})=>({action:'equipmentHarmony',characterName:'qaDk',payload:{catalogFingerprint:fingerprint,itemId:ids.sword,level:5,optionId:option,storage:'inventory',...payload},...over});

test('Harmony is editable only for an offline character and the bound Item',()=>{
 const context=(over:any={})=>({identity,item:item(),storage:'inventory',online:false,accountOnline:false,...over});
 expect(harmonyStatus(context(),'en')).toMatchObject({ready:true,canAdd:true,canClear:false});
 expect(harmonyStatus(context({online:true}),'en').ready).toBe(false);
 expect(harmonyStatus(context({storage:'vault'}),'en').ready).toBe(false);
 expect(harmonyStatus(context({item:item({level:10})}),'en').ready).toBe(false);
 expect(harmonyStatus(context({item:item({advancedOptions:{harmonyOptions:[{},{}]}})}),'en').ready).toBe(false);
 expect(harmonyDraft(item())).toEqual({optionId:null,level:0});
});

test('the proposal carries only the Option and a Level the catalog offers',()=>{
 const context={identity,item:item(),storage:'inventory',online:false,accountOnline:false};
 const proposal=harmonyProposal(context,{optionId:option,level:5},'en');
 expect(proposal.body.payload).toMatchObject({itemId:ids.sword,storage:'inventory',optionId:option,level:5,catalogFingerprint:fingerprint});
 expect(()=>harmonyProposal(context,{optionId:option,level:7},'en')).toThrow();
 expect(()=>harmonyProposal(context,{optionId:null,level:0},'en')).toThrow('no tiene Harmony');
 expect(()=>harmonyProposal(context,{optionId:option},'en')).toThrow();
});

test('the server turns a Harmony request into one offline character update',()=>{
 const call=prepareHarmony(body(),state());
 expect(call.tool).toBe('characters_update');
 expect(call.args.characterName).toBe('qaDk');
 expect(JSON.parse(call.args.patch)).toEqual({equipmentHarmony:{itemId:ids.sword,storage:'inventory',optionId:option,level:5,catalogFingerprint:fingerprint}});
 expect(call.title).toBe('Ajustar Harmony en Kris de qaDk');
});

test('the server refuses extra fields, a stale catalog, another character or an account in the game',()=>{
 expect(()=>prepareHarmony(body({},{extra:1}),state())).toThrow('personaje seleccionado');
 expect(()=>prepareHarmony(body({},{action:'equipmentSockets'}),state())).toThrow('personaje seleccionado');
 expect(()=>prepareHarmony(body({},{characterName:'qaOther'}),state())).toThrow('personaje seleccionado');
 expect(()=>prepareHarmony({...body(),payload:{itemId:ids.sword,storage:'inventory',optionId:option,level:5}},state())).toThrow('exactamente');
 expect(()=>prepareHarmony(body({catalogFingerprint:'d'.repeat(64)}),state())).toThrow('catálogo Harmony cambió');
 expect(()=>prepareHarmony(body({storage:'vault'}),state())).toThrow('origen');
 expect(()=>prepareHarmony(body({itemId:ids.box}),state())).toThrow('origen');
 expect(()=>prepareHarmony(body(),state({online:true}))).toThrow();
 expect(()=>prepareHarmony(body({level:7}),state())).toThrow();
});
