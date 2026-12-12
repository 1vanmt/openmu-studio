import {expect,test} from 'bun:test';
import {advancedCharacterAction,prepareCharacterManagement,readCharacterManagement} from './character-management';
import {characterManagementStatus,progressionRequest,skillRequest,statsRequest,createCharacterDrafts,verifyCharacterPreview} from './public/studio/character-model.js';
import {renderCharacterPanel} from './public/studio/character-panel.js';

const identity={accountName:'qaacc',accountId:'a1',characterName:'qaDk',characterId:'c1'};
const attributeId=(key:string)=>'attr-'+key;
/** A complete offline management read of a small character, shaped like OpenMU's characters_get management DTO. */
function state(overrides:any={}){
 const stats=['strength','agility','vitality','energy','leadership'].map(key=>({key,attributeId:attributeId(key),value:key==='leadership'?null:30}));
 return {
  schemaVersion:1,identity:{...identity},character:{id:'c1',name:'qaDk',characterClass:'Dark Knight'},online:false,accountOnline:false,fingerprint:'f'.repeat(64),
  snapshot:{attributes:stats.filter(s=>s.value!==null).map(s=>({id:s.attributeId,value:s.value})),attributesTotal:4,learnedSkills:[],learnedSkillsTotal:0,questStates:[],questStatesTotal:0,stats,money:1000,fruitPoints:{used:0,usedNegative:0},
   progression:{level:100,masterLevel:0,levelUpPoints:5,masterLevelUpPoints:0,experience:'100',masterExperience:'0'}},
  rules:{maximumZen:2000000000,stats:['strength','agility','vitality','energy','leadership'].map(key=>({key,maximum:1000,baseValue:20})),
   progression:{maximumLevel:400,maximumMasterLevel:200,maximumPoints:65535,isMasterClass:false,allowDecrease:false,levelAttributeId:'lvl',masterLevelAttributeId:'mlvl'}},
  skillCatalog:{items:[],total:0,offset:0,limit:100},quests:{items:[],total:0,offset:0,limit:100,transitionsSupported:false},evolution:{evolutionReason:'noNextClass'},
  ...overrides};
}

test('only the three advanced actions use the advanced flow',()=>{
 for(const action of ['characterMasterSkill','characterQuestCancel','characterEvolution'])expect(advancedCharacterAction(action)).toBe(true);
 for(const action of ['characterStats','characterSkill','characterProgression',undefined,null])expect(advancedCharacterAction(action)).toBe(false);
});

test('reading a character needs the exact name and a complete management identity',async()=>{
 await expect(readCharacterManagement('ab',async()=>({}))).rejects.toThrow();
 await expect(readCharacterManagement('qaDk',async()=>({schemaVersion:1,identity,character:{name:'other',id:'c1'},online:false,accountOnline:false}))).rejects.toThrow('ficha completa');
 const calls:any[]=[];
 const data=await readCharacterManagement('qaDk',async(tool,args)=>{calls.push([tool,args]);return state();},{skillOffset:100});
 expect(data.identity.characterName).toBe('qaDk');
 expect(calls[0]).toEqual(['characters_get',{characterName:'qaDk',management:true,skillOffset:100,questOffset:0}]);
});

test('Stats and Zen changes keep only values that differ and stay within the limits',()=>{
 const data=state();
 const body=statsRequest(data,{strength:'40',agility:30,money:2000});
 expect(body.changes).toEqual({strength:40,money:2000});
 expect(body.managementFingerprint).toBe('f'.repeat(64));
 expect(()=>statsRequest(data,{strength:30})).toThrow('ya coinciden');
 expect(()=>statsRequest(data,{strength:1001})).toThrow();
 expect(()=>statsRequest(data,{wisdom:5})).toThrow('no permitido');
 expect(()=>statsRequest(data,{leadership:5})).toThrow('editables');
});

test('a character in the game cannot be edited',()=>{
 expect(characterManagementStatus(state()).ready).toBe(true);
 expect(characterManagementStatus(state({online:true})).ready).toBe(false);
 expect(characterManagementStatus(state({accountOnline:true})).ready).toBe(false);
 expect(()=>statsRequest(state({online:true}),{strength:40})).toThrow();
});

test('the server builds one exclusive management patch from a Stats request',()=>{
 const data=state();
 const call=prepareCharacterManagement({action:'characterStats',characterName:'qaDk',managementFingerprint:data.fingerprint,changes:{strength:45}},data);
 expect(call.tool).toBe('characters_update');
 expect(JSON.parse(call.args.patch)).toEqual({management:{stats:{strength:45}}});
 const stale={action:'characterStats',characterName:'qaDk',managementFingerprint:'e'.repeat(64),changes:{strength:45}};
 expect(()=>prepareCharacterManagement(stale,data)).toThrow('cambió');
 expect(()=>prepareCharacterManagement({...stale,managementFingerprint:data.fingerprint,characterName:'qaOther'},data)).toThrow();
 expect(()=>prepareCharacterManagement({action:'characterStats',characterName:'qaDk',managementFingerprint:data.fingerprint,changes:{strength:30}},data)).toThrow('ya coinciden');
 expect(()=>prepareCharacterManagement({action:'characterStats',characterName:'qaDk',managementFingerprint:data.fingerprint,changes:{vitality:9999}},data)).toThrow();
 expect(()=>prepareCharacterManagement({action:'characterDelete',characterName:'qaDk'},data)).toThrow('no disponible');
 expect(()=>prepareCharacterManagement({action:'characterStats',characterName:'qaDk',managementFingerprint:data.fingerprint,changes:{strength:45}},state({online:true}))).toThrow('Sal de la cuenta');
});

test('progression never lowers Level and the request carries all four values',()=>{
 const data=state();
 const body=progressionRequest(data,{level:150,masterLevel:0,levelUpPoints:5,masterLevelUpPoints:0});
 expect(body.action).toBe('characterProgression');
 expect(body.payload.level).toBe(150);
 expect(()=>progressionRequest(data,{level:50,masterLevel:0,levelUpPoints:5,masterLevelUpPoints:0})).toThrow();
});

test('a Skill can only be learned when the catalog says so, with complete requirements',()=>{
 const skill={id:'s1',name:'Twisting Slash',number:41,canLearn:true,canRemove:false,learned:false,isMaster:false,requirements:[],requirementsTotal:0,teachingItems:[],teachingItemsTotal:0,dependencies:null,dependenciesTotal:0};
 const data=state({skillCatalog:{items:[skill],total:1,offset:0,limit:100}});
 const body=skillRequest(data,'s1','learn');
 const call=prepareCharacterManagement({...body,characterName:'qaDk'},data);
 expect(JSON.parse(call.args.patch)).toEqual({management:{skill:{skillId:'s1',operation:'learn'}}});
 expect(call.title).toContain('Aprender');
 expect(()=>prepareCharacterManagement({...body,payload:{operation:'remove',skillId:'s1'}},data)).toThrow('no está disponible');
});

test('the review fields follow the page language',()=>{
 const place={mapId:0,x:1,y:1,accountState:'Normal',characterStatus:'Normal'};
 const legacy=(snapshot:any)=>snapshot.attributes.map((a:any)=>({id:a.id,Value:a.value}));
 const data=state();
 const body=statsRequest(data,{strength:40});
 const after=structuredClone(data.snapshot);after.stats[0].value=40;
 after.attributes.find((a:any)=>a.id===attributeId('strength')).value=40;
 const result={id:'a'.repeat(48),title:'Ajustar',before:{id:'c1',identity:data.identity,managementAction:'stats',managementDependenciesFingerprint:data.fingerprint,management:data.snapshot,progression:data.snapshot.progression,money:data.snapshot.money,stats:legacy(data.snapshot),...place},after:{id:'c1',identity:data.identity,managementAction:'stats',managementDependenciesFingerprint:data.fingerprint,management:after,progression:after.progression,money:after.money,stats:legacy(after),...place,requestedValues:{strength:40}}};
 let fields:any;
 fields=verifyCharacterPreview(result,body,data,'en');
 expect(Object.keys(fields)).toEqual(expect.arrayContaining(['Account','Character','Strength']));
 expect(Object.keys(fields)).not.toContain('Cuenta');
 expect(Object.keys(verifyCharacterPreview(result,body,data,'es'))).toContain('Cuenta');
});

test('the character panel shows English labels when asked and keeps Spanish by default',()=>{
 const data=state();
 const english=renderCharacterPanel(data,{language:'en',drafts:createCharacterDrafts()});
 const spanish=renderCharacterPanel(data,{language:'es',drafts:createCharacterDrafts()});
 for(const phrase of ['Stats and Zen','Progress','Discard draft','Review Stats and Zen','Review Progress','Character profile'])expect(english).toContain(phrase);
 for(const phrase of ['Stats y Zen','Progreso','Descartar borrador','Revisar Stats y Zen','Revisar Progreso','Ficha de personaje'])expect(spanish).toContain(phrase);
 for(const phrase of ['Descartar borrador','Revisar Progreso','Stats y Zen','Buscar en esta página','aprendidas'])expect(english).not.toContain(phrase);
});
