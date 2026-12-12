import {expect,test} from 'bun:test';
import {creationOptions,itemCapabilityRequest,prepareItemCreation} from './item-creation';
import {creationCapabilitiesMatch,defaultOptions,itemRequest,optionKeys,validateOptions} from './public/studio/model.js';
import {identity,ids,snapshot} from './item-fixtures';

const sword={id:ids.sword,name:'Kris',group:0,number:0,width:1,height:3,maxLevel:15};
const caps={supported:true,maximumLevel:15,skill:true,luck:true,optionLevels:[0,1,2,3,4],excellent:[{mask:1,name:'Mana after kill'},{mask:2,name:'Zen after kill'}],ancient:false,ancientSets:[],ancientDisabledReason:null,ancientClassQualified:true};
const response=(over:any={})=>({identity,itemId:ids.sword,level:5,options:{level:5,skill:true,luck:false,optionLevel:2,excellentOptions:0},editCapabilities:caps,...over});
const body=(over:any={})=>({action:'item',characterName:'qaDk',itemId:ids.sword,level:5,...over});

test('creation options default to nothing and refuse values outside their type',()=>{
 expect(creationOptions({})).toEqual({skill:false,luck:false,optionLevel:0,excellentOptions:0,ancientSetId:null,ancientBonusLevel:0});
 expect(()=>creationOptions({skill:1})).toThrow('Sí o No');
 expect(()=>creationOptions({optionLevel:256})).toThrow();
 expect(()=>creationOptions({excellentOptions:-1})).toThrow();
 expect(()=>creationOptions({ancientSetId:'not-a-guid'})).toThrow('definición');
 expect(()=>creationOptions({ancientBonusLevel:1})).toThrow('Sin Ancient');
 expect(creationOptions({ancientSetId:ids.box,ancientBonusLevel:2}).ancientBonusLevel).toBe(2);
});

test('the capability query is closed and does not coerce text into flags or numbers',()=>{
 const query=(text:string)=>new URLSearchParams(text);
 expect(itemCapabilityRequest(query(`name=qaDk&itemId=${ids.sword}&level=5&skill=true&optionLevel=2`))).toMatchObject({characterName:'qaDk',level:5,skill:true,luck:false,optionLevel:2,excellentOptions:0});
 for(const bad of [`name=qaDk&itemId=${ids.sword}&level=05`,`name=qaDk&itemId=${ids.sword}&skill=yes`,`name=qaDk&itemId=${ids.sword}&extra=1`,`name=qaDk&itemId=${ids.sword}&level=1&level=2`,`name=q&itemId=${ids.sword}`,'name=qaDk&itemId=00000000-0000-0000-0000-000000000000'])
  expect(()=>itemCapabilityRequest(query(bad))).toThrow();
});

test('a plain Item is created in the inventory of an offline character',()=>{
 const call=prepareItemCreation(body(),snapshot(),sword);
 expect(call.tool).toBe('characters_add_item');
 expect(call.args).toEqual({characterName:'qaDk',itemId:ids.sword,level:5,vault:false});
 expect(call.title).toBe('Entregar Kris +5 a qaDk');
 expect(prepareItemCreation(body({vault:true}),snapshot(),sword).title).toContain('en su Vault');
});

test('creation is refused for unknown fields, other Items, an online account or a missing Vault',()=>{
 expect(()=>prepareItemCreation(body({sneaky:1}),snapshot(),sword)).toThrow('creación');
 expect(()=>prepareItemCreation(body({characterName:'x'}),snapshot(),sword)).toThrow('personaje');
 expect(()=>prepareItemCreation(body(),snapshot(),{...sword,id:ids.box})).toThrow('catálogo');
 expect(()=>prepareItemCreation(body({level:16}),snapshot(),sword)).toThrow('Level');
 expect(()=>prepareItemCreation(body(),snapshot({online:true}),sword)).toThrow('Sal de la cuenta');
 expect(()=>prepareItemCreation(body({vault:true}),snapshot({vault:null,vaultTotal:null}),sword)).toThrow('Vault');
 expect(()=>prepareItemCreation(body({fenrirVariant:'red'}),snapshot(),sword)).toThrow('Fenrir');
});

test('a character in the game receives the Item through the live tool, with no extra Options',()=>{
 const live=snapshot({online:true,canUseLive:true});
 const call=prepareItemCreation(body(),live,sword);
 expect(call.tool).toBe('players_give_item');
 expect(call.args).toEqual({characterName:'qaDk',item:{group:0,number:0,level:5}});
 expect(()=>prepareItemCreation(body({skill:true}),live,sword,response())).toThrow('sal de la cuenta');
 expect(()=>prepareItemCreation(body({vault:true}),live,sword)).toThrow('sal de la cuenta');
});

test('Fenrir variants are limited to the four known colors',()=>{
 const fenrir={...sword,group:13,number:37};
 expect(prepareItemCreation(body({level:0}),snapshot(),fenrir).args).toMatchObject({fenrirVariant:'red'});
 expect(prepareItemCreation(body({level:0,fenrirVariant:'gold'}),snapshot(),fenrir).title).toContain('(Gold)');
 expect(()=>prepareItemCreation(body({level:0,fenrirVariant:'green'}),snapshot(),fenrir)).toThrow('Fenrir');
});

test('Options must match the capabilities OpenMU returned for this character, Item and Level',()=>{
 const extended=body({skill:true,optionLevel:2});
 const call=prepareItemCreation(extended,snapshot({character:{id:ids.character,name:'qaDk'}}),sword,response());
 expect(call.args).toMatchObject({skill:true,luck:false,optionLevel:2,excellentOptions:0,ancientSetId:null});
 const state=snapshot();
 expect(()=>prepareItemCreation(extended,state,sword)).toThrow('Actualiza las capacidades');
 expect(()=>prepareItemCreation(extended,state,sword,response({level:6}))).toThrow('Actualiza las capacidades');
 expect(()=>prepareItemCreation(extended,state,sword,response({options:{level:5,skill:true,luck:false,optionLevel:3,excellentOptions:0}}))).toThrow('Actualiza las capacidades');
 expect(()=>prepareItemCreation(extended,state,sword,response({identity:{...identity,characterName:'qaOther'}}))).toThrow('Actualiza las capacidades');
 expect(()=>prepareItemCreation(body({luck:true,optionLevel:2,skill:true}),state,sword,response({options:{level:5,skill:true,luck:true,optionLevel:2,excellentOptions:0},editCapabilities:{...caps,luck:false}}))).toThrow('configuradas');
 expect(()=>prepareItemCreation(body({skill:false,excellentOptions:4}),state,sword,response({options:{level:5,skill:false,luck:false,optionLevel:0,excellentOptions:4}}))).toThrow('Excellent');
 expect(()=>prepareItemCreation(body({skill:true,optionLevel:2,ancientSetId:ids.box,ancientBonusLevel:1}),state,sword,response())).toThrow('Ancient');
});

test('the browser request builder validates the same Options before the server does',()=>{
 const data=snapshot();
 const definition={id:ids.sword,editCapabilities:caps};
 const options={...defaultOptions(),level:5,skill:true,optionLevel:2};
 expect(optionKeys).toEqual(['level','skill','luck','optionLevel','excellentOptions']);
 const built=itemRequest(data,definition,options,{setId:null,bonusLevel:0});
 expect(built).toMatchObject({action:'item',characterName:'qaDk',itemId:ids.sword,level:5,skill:true,optionLevel:2,vault:false});
 expect(()=>itemRequest(data,definition,{...options,optionLevel:9},{setId:null,bonusLevel:0})).toThrow();
 expect(()=>itemRequest(data,{},options,{setId:null,bonusLevel:0})).toThrow('catálogo');
 expect(()=>itemRequest(snapshot({vault:null,vaultTotal:null}),definition,options,{setId:null,bonusLevel:0},true)).toThrow('Vault');
 expect(()=>validateOptions(caps,{...options,level:99})).toThrow();
});

test('capabilities are only accepted for the exact character, Item and Options asked for',()=>{
 const data=snapshot(),options={...defaultOptions(),level:5,skill:true,optionLevel:2};
 expect(creationCapabilitiesMatch(response(),data,ids.sword,options)).toBe(true);
 expect(creationCapabilitiesMatch(response({itemId:ids.box}),data,ids.sword,options)).toBe(false);
 expect(creationCapabilitiesMatch(response({identity:{...identity,accountId:ids.box}}),data,ids.sword,options)).toBe(false);
 expect(creationCapabilitiesMatch(response({options:{...response().options,luck:true}}),data,ids.sword,options)).toBe(false);
 expect(creationCapabilitiesMatch(null,data,ids.sword,options)).toBe(false);
});
