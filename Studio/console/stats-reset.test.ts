import {expect,test} from 'bun:test';
import {statsResetPlan,statsResetRequest,verifyCharacterPreview} from './public/studio/character-model.js';
import {recoveryRequest} from './operation-reconciliation';
import {renderCharacterPanel} from './public/studio/character-panel.js';

const data=(values:Record<string,number|null>,bases:Record<string,number|null>,points=10,fruitPoints:any={used:0,usedNegative:0})=>({
 snapshot:{stats:Object.entries(values).map(([key,value])=>({key,value})),progression:{levelUpPoints:points},fruitPoints},
 rules:{stats:Object.entries(bases).map(([key,baseValue])=>({key,maximum:65535,baseValue}))},
});

test('raised Stats go back to the class start values and the difference returns to Points',()=>{
 const plan=statsResetPlan(data({strength:100,agility:25,vitality:40,energy:10,leadership:null},{strength:28,agility:20,vitality:25,energy:10,leadership:null}));
 expect(plan.stats).toEqual({strength:28,agility:20,vitality:25});
 expect(plan.returned).toBe(72+5+15);
 expect(plan.points).toBe(10+92);
});

test('a Dark Lord also returns Leadership',()=>{
 const plan=statsResetPlan(data({strength:26,agility:20,vitality:20,energy:15,leadership:50},{strength:26,agility:20,vitality:20,energy:15,leadership:25},0));
 expect(plan.stats).toEqual({leadership:25});
 expect(plan.points).toBe(25);
});

test('nothing to return, missing start values or too many Points are refused',()=>{
 expect(()=>statsResetPlan(data({strength:28},{strength:28}))).toThrow('ya están');
 expect(()=>statsResetPlan(data({strength:40},{strength:undefined as any}))).toThrow('no ofrece');
 expect(()=>statsResetPlan(data({strength:40},{strength:1.5}))).toThrow('no ofrece');
 expect(()=>statsResetPlan(data({strength:65535},{strength:0},10))).toThrow('65535');
});

test('a Stat below its start value is left alone',()=>{
 const plan=statsResetPlan(data({strength:20,agility:30},{strength:28,agility:20}));
 expect(plan.stats).toEqual({agility:20});
 expect(plan.returned).toBe(10);
});

test('recovery keeps a Stats reset without browser values',()=>{
 const request=recoveryRequest({action:'characterStatsReset',characterName:'qaDk',managementFingerprint:'f'.repeat(64),payload:{strength:1},skillOffset:0});
 expect(request.action).toBe('characterStatsReset');
 expect(request.payload).toEqual({});
});

// A complete saved sheet and an OpenMU-shaped preview, so verifyCharacterPreview runs end to end.
const KEYS=['strength','agility','vitality','energy','leadership'];
const sheet=(values:Record<string,number|null>,bases:Record<string,number|null>,progression:Record<string,any>,fruitPoints={used:0,usedNegative:0})=>{
 const identity={accountName:'qa6dl',accountId:'acc-1',characterName:'QaLord',characterId:'char-1'};
 const stats=KEYS.map((key,index)=>({key,attributeId:`attr-${index}`,value:values[key]??null}));
 return {
  schemaVersion:1,identity,character:{id:identity.characterId,name:identity.characterName},online:false,accountOnline:false,fingerprint:'a'.repeat(64),
  snapshot:{
   stats,attributes:[...stats.filter(s=>s.value!==null).map(s=>({id:s.attributeId,value:s.value})),{id:'attr-level',value:progression.level},{id:'attr-master',value:progression.masterLevel}],
   attributesTotal:stats.filter(s=>s.value!==null).length+2,learnedSkills:[],learnedSkillsTotal:0,questStates:[],questStatesTotal:0,money:5000,fruitPoints,progression,
  },
  rules:{maximumZen:2000000000,stats:KEYS.map(key=>({key,maximum:65535,baseValue:bases[key]??null})),progression:{maximumLevel:400,maximumMasterLevel:200,maximumPoints:65535,isMasterClass:true,allowDecrease:false,levelAttributeId:'attr-level',masterLevelAttributeId:'attr-master'}},
  evolution:{},skillCatalog:{items:[],total:0,offset:0,limit:100},quests:{items:[],total:0,offset:0,limit:100,transitionsSupported:false},
 };
};
const legacy=(snapshot:any)=>snapshot.attributes.map((a:any)=>({id:a.id,Value:a.value}));
const preview=(data:any,change:(after:any)=>void=()=>{})=>{
 const plan=statsResetPlan(data),management=JSON.parse(JSON.stringify(data.snapshot));
 for(const [key,value]of Object.entries(plan.stats)){const stat=management.stats.find((s:any)=>s.key===key);stat.value=value;management.attributes.find((a:any)=>a.id===stat.attributeId).value=value;}
 management.progression.levelUpPoints=plan.points;
 management.fruitPoints={used:0,usedNegative:0};
 const shared={id:data.identity.characterId,money:data.snapshot.money,mapId:0,x:130,y:120,accountState:'Normal',characterStatus:'Normal',identity:data.identity,managementAction:'statsReset',managementDependenciesFingerprint:data.fingerprint,progressionDependenciesFingerprint:'b'.repeat(64)};
 const before={...shared,stats:legacy(data.snapshot),progression:data.snapshot.progression,management:data.snapshot};
 const after={...shared,stats:legacy(management),progression:management.progression,management,requestedValues:plan.stats,progressionPolicy:'Stats reset: ...'};
 change(after);
 return {id:'c'.repeat(48),title:'Reset Stats',before,after};
};
const masterLord=(fruitPoints={used:0,usedNegative:0})=>sheet({strength:30,agility:20,vitality:20,energy:15,leadership:80},{strength:26,agility:20,vitality:20,energy:15,leadership:25},
 {level:400,masterLevel:50,levelUpPoints:3,masterLevelUpPoints:7,experience:'123456789',masterExperience:'4567'},fruitPoints);

test('a Master Dark Lord at max Level passes the full preview check with Leadership returned',()=>{
 const data=masterLord(),body=statsResetRequest(data);
 const fields=verifyCharacterPreview(preview(data),body,data);
 expect(fields['Points']).toBe('3 → 62');
 expect(Object.values(fields)).toContain('80 → 25');
 expect(Object.values(fields)).toContain('30 → 26');
});

test('a preview with other Points, an extra Stat or a changed Master Level is refused',()=>{
 const data=masterLord(),body=statsResetRequest(data);
 expect(()=>verifyCharacterPreview(preview(data,a=>{a.management.progression.levelUpPoints=61;}),body,data)).toThrow();
 expect(()=>verifyCharacterPreview(preview(data,a=>{a.management.stats.find((s:any)=>s.key==='energy').value=10;}),body,data)).toThrow();
 expect(()=>verifyCharacterPreview(preview(data,a=>{a.management.progression.masterLevel=51;a.progression=a.management.progression;}),body,data)).toThrow();
 expect(()=>verifyCharacterPreview(preview(data),{...body,payload:{strength:26}},data)).toThrow('navegador');
});

// Fruit rule: OpenMU keeps only Fruit totals, so plus-Fruit points never return as Points and minus-Fruit points do.
const raised=()=>({strength:100,agility:25,vitality:40,energy:10,leadership:null}),bases=()=>({strength:28,agility:20,vitality:25,energy:10,leadership:null});

test('without Fruits every raised point returns',()=>{
 const plan=statsResetPlan(data(raised(),bases(),10,{used:0,usedNegative:0}));
 expect(plan.raised).toBe(92);
 expect(plan.returned).toBe(92);
 expect(plan.points).toBe(102);
});

test('plus-Fruit points are not returned as Points',()=>{
 const plan=statsResetPlan(data(raised(),bases(),10,{used:30,usedNegative:0}));
 expect(plan.stats).toEqual({strength:28,agility:20,vitality:25});
 expect(plan.returned).toBe(62);
 expect(plan.points).toBe(72);
 expect(plan.fruitUsed).toBe(30);
});

test('minus-Fruit points come back as Points',()=>{
 const plan=statsResetPlan(data(raised(),bases(),10,{used:0,usedNegative:12}));
 expect(plan.returned).toBe(104);
 expect(plan.points).toBe(114);
});

test('plus and minus Fruits together',()=>{
 const plan=statsResetPlan(data(raised(),bases(),10,{used:50,usedNegative:8}));
 expect(plan.returned).toBe(92-50+8);
 expect(plan.points).toBe(10+50);
});

test('Stats raised only by Fruits reset with 0 Points returned',()=>{
 const plan=statsResetPlan(data(raised(),bases(),10,{used:92,usedNegative:0}));
 expect(plan.returned).toBe(0);
 expect(plan.points).toBe(10);
 expect(plan.stats).toEqual({strength:28,agility:20,vitality:25});
});

test('inconsistent, invalid or missing Fruit points are refused',()=>{
 expect(()=>statsResetPlan(data(raised(),bases(),10,{used:93,usedNegative:0}))).toThrow('no son coherentes');
 expect(()=>statsResetPlan(data(raised(),bases(),10,{used:-1,usedNegative:0}))).toThrow('no son válidos');
 expect(()=>statsResetPlan(data(raised(),bases(),10,{used:0,usedNegative:1.5}))).toThrow('no son válidos');
 expect(()=>statsResetPlan(data(raised(),bases(),10,null))).toThrow('Actualiza OpenMU');
 expect(()=>statsResetPlan(data(raised(),bases(),10,{used:0,usedNegative:0,extra:1}))).toThrow('Actualiza OpenMU');
 expect(()=>statsResetPlan(data(raised(),bases(),65535-92+20,{used:0,usedNegative:30}))).toThrow('65535');
});

test('the preview check requires Fruit counters cleared and Points without the Fruit points',()=>{
 const data=masterLord({used:20,usedNegative:5}),body=statsResetRequest(data);
 const fields=verifyCharacterPreview(preview(data),body,data);
 expect(fields['Points']).toBe('3 → 47');
 expect(fields['Fruit points no devueltos']).toBe('20');
 expect(fields['Fruit points de resta devueltos']).toBe('5');
 expect(fields['Contadores de Fruits']).toBe('20 / 5 → 0 / 0');
 expect(verifyCharacterPreview(preview(data),body,data,'en')['Fruit points not returned']).toBe('20');
 expect(()=>verifyCharacterPreview(preview(data,a=>{a.management.fruitPoints={used:20,usedNegative:5};}),body,data)).toThrow();
 expect(()=>verifyCharacterPreview(preview(data,a=>{a.management.fruitPoints={used:0,usedNegative:0,extra:0};}),body,data)).toThrow();
 expect(()=>verifyCharacterPreview(preview(data,a=>{a.management.progression.levelUpPoints=62;a.progression=a.management.progression;}),body,data)).toThrow();
 const changed=preview(data);changed.before.management={...changed.before.management,fruitPoints:{used:21,usedNegative:5}};
 expect(()=>verifyCharacterPreview(changed,body,data)).toThrow();
});

test('the panel explains the Fruit rule in Spanish and English',()=>{
 const withFruits=masterLord({used:20,usedNegative:5}),plain=masterLord();
 const es=renderCharacterPanel(withFruits),en=renderCharacterPanel(withFruits,{language:'en'});
 expect(es).toContain('los 20 puntos ganados con Fruits no vuelven como Points');
 expect(es).toContain('los 5 puntos quitados con Fruits de resta sí vuelven');
 expect(es).toContain('<strong>44</strong> Points');
 expect(en).toContain('the 20 points gained with Fruits are not returned as Points');
 expect(en).toContain('Review Stats reset');
 expect(renderCharacterPanel(plain)).toContain('Sin Fruits usados');
 expect(renderCharacterPanel(masterLord({used:500,usedNegative:0}))).toContain('no son coherentes');
});
