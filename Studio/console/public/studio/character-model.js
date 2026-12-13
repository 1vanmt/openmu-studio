import {navigationIdentity,sameNavigationIdentity} from './navigation-state.js';
export const CHARACTER_STAT_KEYS=['strength','agility','vitality','energy','leadership'];
export const advancedCharacterAction=action=>action==='characterMasterSkill'||action==='characterQuestCancel'||action==='characterEvolution';
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
export const CHARACTER_STAT_LABELS={strength:'Strength',agility:'Agility',vitality:'Vitality',energy:'Energy',leadership:'Leadership',money:'Zen',level:'Level',masterLevel:'Master Level',levelUpPoints:'Points',masterLevelUpPoints:'Master Points'};
const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const same=(a,b)=>stable(a)===stable(b);
const bounded=(rows,total)=>Array.isArray(rows)&&Number.isInteger(total)&&total>=0&&total<=100&&rows.length===total;
const unique=(rows,key)=>new Set(rows.map(r=>r?.[key])).size===rows.length&&rows.every(r=>typeof r?.[key]==='string'&&r[key]);
const pageValid=p=>p&&Array.isArray(p.items)&&p.items.length<=100&&Number.isInteger(p.total)&&p.total>=0&&Number.isInteger(p.offset)&&p.offset>=0&&p.limit===100&&p.items.length===Math.min(100,Math.max(0,p.total-p.offset))&&unique(p.items,'id');
const number=(value,min,max,label)=>{if(typeof value==='string'&&value.trim()!=='')value=Number(value);if(!Number.isInteger(value)||value<min||value>max)throw new Error(`${label}: introduce un entero entre ${min} y ${max}.`);return value;};
export function characterManagementKey(data){return stable([data?.identity,data?.online,data?.accountOnline,data?.fingerprint,data?.snapshot,data?.rules]);}
export function characterManagementReadStatus(data){
 const i=data?.identity,s=data?.snapshot;
 if(data?.schemaVersion!==1||!i||!['accountName','accountId','characterName','characterId'].every(k=>typeof i[k]==='string'&&i[k])||data.character?.id!==i.characterId||data.character?.name!==i.characterName||typeof data.online!=='boolean'||typeof data.accountOnline!=='boolean'||typeof data.fingerprint!=='string'||!/^[a-f0-9]{64}$/i.test(data.fingerprint)||!s)return {ready:false,message:'No se recibió una ficha verificable del personaje elegido. Actualiza.'};
 if(!bounded(s.attributes,s.attributesTotal)||!unique(s.attributes,'id')||s.attributes.some(a=>!Number.isFinite(a.value))||!bounded(s.learnedSkills,s.learnedSkillsTotal)||!unique(s.learnedSkills,'id')||s.learnedSkills.some(a=>typeof a.skillId!=='string'||!a.skillId||!Number.isInteger(a.number)||!Number.isInteger(a.level)||a.level<0)||new Set(s.learnedSkills.map(a=>a.number)).size!==s.learnedSkills.length||!bounded(s.questStates,s.questStatesTotal)||!unique(s.questStates,'id')||s.questStates.some(q=>!bounded(q.kills,q.killsTotal)||!unique(q.kills,'id')))return {ready:false,message:'La ficha contiene datos incompletos, duplicados o supera 100 filas. No se habilitaron cambios.'};
 if(!Array.isArray(s.stats)||s.stats.length!==5||new Set(s.stats.map(a=>a.key)).size!==5||!CHARACTER_STAT_KEYS.every(key=>s.stats.some(a=>a.key===key&&typeof a.attributeId==='string'&&(a.value===null||Number.isInteger(a.value))))||!s.progression||!['level','masterLevel','levelUpPoints','masterLevelUpPoints'].every(k=>Number.isInteger(s.progression[k]))||!['experience','masterExperience'].every(k=>typeof s.progression[k]==='string'&&/^\d+$/.test(s.progression[k]))||!Number.isInteger(s.money)||!pageValid(data.skillCatalog)||!pageValid(data.quests))return {ready:false,message:'Faltan valores exactos de Stats, Progreso, Zen o catálogos. Actualiza.'};
 const rules=data.rules,progress=rules?.progression;
 if(!rules||!Number.isInteger(rules.maximumZen)||rules.maximumZen<0||!Array.isArray(rules.stats)||rules.stats.length!==5||!CHARACTER_STAT_KEYS.every(key=>rules.stats.filter(s=>s.key===key&&Number.isInteger(s.maximum)&&s.maximum>=0&&s.maximum<=65535).length===1)||!progress||!Number.isInteger(progress.maximumLevel)||!Number.isInteger(progress.maximumMasterLevel)||progress.maximumPoints!==65535||typeof progress.isMasterClass!=='boolean'||progress.allowDecrease!==false||typeof progress.levelAttributeId!=='string'||typeof progress.masterLevelAttributeId!=='string'||!data.evolution||data.quests.transitionsSupported!==false||data.quests.items.some(q=>!Array.isArray(q.requiredItems)||!Number.isInteger(q.itemsTotal)||q.requiredItems.length>100||q.requiredItems.length>q.itemsTotal||!Array.isArray(q.requiredKills)||!Number.isInteger(q.killsTotal)||q.requiredKills.length>100||q.requiredKills.length>q.killsTotal||!Array.isArray(q.rewards)||!Number.isInteger(q.rewardsTotal)||q.rewards.length>100||q.rewards.length>q.rewardsTotal))return {ready:false,message:'Las reglas o los detalles de Quests están incompletos. Actualiza.'};
 return {ready:true,message:'Lectura guardada completa. Los requisitos excluyen Equipment y bonos temporales.'};
}
export function characterManagementStatus(data){const read=characterManagementReadStatus(data);if(!read.ready)return read;if(data.online||data.accountOnline)return {ready:false,message:'La cuenta está conectada o usa Offline Helper. Sal del juego, detén el Helper y actualiza.'};return {ready:true,message:'Cuenta desconectada. Cada cambio requiere revisión y confirmación.'};}
function base(data,action){const status=characterManagementStatus(data);if(!status.ready)throw new Error(status.message);return {action,characterName:data.identity.characterName,managementFingerprint:data.fingerprint,skillOffset:data.skillCatalog.offset,questOffset:data.quests.offset};}
export function statsRequest(data,values){
 const body=base(data,'characterStats'),changes={};
 for(const [key,raw]of Object.entries(values??{})){
  if(key!=='money'&&!CHARACTER_STAT_KEYS.includes(key))throw new Error('Campo de ficha no permitido.');
  const old=key==='money'?data.snapshot.money:data.snapshot.stats.find(a=>a.key===key)?.value,max=key==='money'?data.rules?.maximumZen:data.rules?.stats?.find(a=>a.key===key)?.maximum;
  if(!Number.isInteger(old)||!Number.isInteger(max)||max<0||key!=='money'&&max>65535)throw new Error('Este Stat no ofrece un valor y límite editables.');
  const value=number(raw,0,max,CHARACTER_STAT_LABELS[key]);if(value!==old)changes[key]=value;
 }
 if(!Object.keys(changes).length)throw new Error('Los valores ya coinciden con la ficha guardada.');
 return {...body,changes};
}
/**
 * What a Stats reset does: every raised Stat back to the class start value. OpenMU only keeps Fruit totals, so the
 * returned Points are raised Stats − plus-Fruit points + minus-Fruit points, and both Fruit counters return to 0.
 */
export function statsResetPlan(data){
 const stats={},changes=[];let raised=0;
 for(const key of CHARACTER_STAT_KEYS){
  const stat=data.snapshot.stats.find(s=>s.key===key),start=data.rules?.stats?.find(s=>s.key===key)?.baseValue;
  if(!Number.isInteger(stat?.value)||start===null||start===undefined)continue;
  if(!Number.isInteger(start)||start<0||start>65535)throw new Error('OpenMU no ofrece el valor inicial de '+CHARACTER_STAT_LABELS[key]+'. Actualiza OpenMU.');
  if(stat.value>start){stats[key]=start;raised+=stat.value-start;changes.push([key,stat.value,start]);}
 }
 if(!data.rules?.stats?.some(s=>Number.isInteger(s.baseValue)))throw new Error('Esta versión de OpenMU no ofrece los valores iniciales de la clase. Actualiza OpenMU.');
 if(!raised)throw new Error('Los Stats ya están en los valores iniciales de la clase.');
 const fruits=data.snapshot.fruitPoints;
 if(!fruits||Object.keys(fruits).sort().join(',')!=='used,usedNegative')throw new Error('Esta versión de OpenMU no ofrece los Fruit points guardados. Actualiza OpenMU.');
 if(!Number.isInteger(fruits.used)||!Number.isInteger(fruits.usedNegative)||fruits.used<0||fruits.usedNegative<0)throw new Error('Los Fruit points guardados no son válidos. Revisa el personaje antes de reiniciar Stats.');
 const returned=raised-fruits.used+fruits.usedNegative;
 if(returned<0)throw new Error(`Los Fruit points guardados (${fruits.used} usados) superan los Stats subidos (${raised}). Los datos guardados no son coherentes; revisa el personaje antes de reiniciar Stats.`);
 const points=data.snapshot.progression.levelUpPoints+returned;
 if(points>65535)throw new Error('Los Points devueltos superarían 65535.');
 return {stats,changes,raised,fruitUsed:fruits.used,fruitUsedNegative:fruits.usedNegative,returned,points};
}
export function statsResetRequest(data){statsResetPlan(data);return {...base(data,'characterStatsReset'),payload:{}};}
export function progressionRequest(data,values){
 const body=base(data,'characterProgression'),rules=data.rules?.progression,old=data.snapshot.progression;
 if(!rules||rules.allowDecrease!==false||!Number.isInteger(rules.maximumLevel)||!Number.isInteger(rules.maximumMasterLevel)||rules.maximumPoints!==65535)throw new Error('OpenMU no ofrece Progreso coherente.');
 const payload={level:number(values?.level,1,rules.maximumLevel,'Level'),masterLevel:number(values?.masterLevel,0,rules.maximumMasterLevel,'Master Level'),levelUpPoints:number(values?.levelUpPoints,0,rules.maximumPoints,'Points'),masterLevelUpPoints:number(values?.masterLevelUpPoints,0,rules.maximumPoints,'Master Points')};
 if(payload.level<old.level||payload.masterLevel<old.masterLevel)throw new Error('Bajar Level o Master Level no está disponible.');
 if((payload.masterLevel>0||payload.masterLevelUpPoints>0)&&(!rules.isMasterClass||payload.level!==rules.maximumLevel))throw new Error('El progreso Master requiere clase Master y el Level máximo configurado.');
 if(payload.masterLevel===0&&payload.masterLevelUpPoints!==0)throw new Error('Master Level 0 requiere Master Points 0.');
 if(Object.entries(payload).every(([k,v])=>v===old[k]))throw new Error('El Progreso ya coincide con la ficha guardada.');
 return {...body,payload};
}
function skillComplete(skill){return skill&&bounded(skill.requirements,skill.requirementsTotal)&&bounded(skill.teachingItems,skill.teachingItemsTotal)&&skill.teachingItems.every(i=>bounded(i.requirements,i.requirementsTotal))&&((skill.dependencies===null&&skill.dependenciesTotal===0)||bounded(skill.dependencies,skill.dependenciesTotal));}
export function skillRequest(data,skillId,operation){
 const body=base(data,'characterSkill'),matches=data.skillCatalog.items.filter(s=>s.id===skillId),s=matches[0];
 if(matches.length!==1||!['learn','remove'].includes(operation)||!skillComplete(s)||s.isMaster!==false||operation==='learn'&&(s.canLearn!==true||s.learned!==false)||operation==='remove'&&(s.canRemove!==true||s.learned!==true))throw new Error('Esa operación no está disponible para esta Skill. Revisa sus requisitos y referencias.');
 return {...body,payload:{skillId,operation}};
}
export function masterSkillRequest(data,skillId){
 const body=base(data,'characterMasterSkill');
 const skill=data.skillCatalog.items.find(row=>row.id===skillId), upgrade=skill?.masterUpgrade;
 const entries=data.snapshot.learnedSkills.filter(row=>row.skillId===skillId), level=entries[0]?.level??0;
 if(!guid(skillId)||!skillComplete(skill)||skill.isMaster!==true||!upgrade||upgrade.reason!==null||entries.length>1
  ||skill.learned!==(entries.length===1)||skill.level!==(entries[0]?.level??null)||!Number.isInteger(upgrade.minimumLevel)
  ||!Number.isInteger(upgrade.maximumLevel)||upgrade.minimumLevel<1||upgrade.maximumLevel>255||level>=upgrade.maximumLevel
  ||upgrade.cost!==(level===0?upgrade.minimumLevel:1)||upgrade.nextLevel!==level+upgrade.cost||upgrade.nextLevel>upgrade.maximumLevel
  ||data.snapshot.progression.masterLevelUpPoints<upgrade.cost)throw new Error('Master Skill upgrade unavailable. Refresh and review the prerequisites.');
 return {...body,payload:{skillId}};
}
export const evolutionAvailable=evolution=>!!evolution&&guid(evolution.nextClassId)&&guid(evolution.currentClassId)&&evolution.currentClassId!==evolution.nextClassId
 &&typeof evolution.currentClass==='string'&&!!evolution.currentClass&&typeof evolution.nextClass==='string'&&!!evolution.nextClass
 &&evolution.nextClassActive===true&&evolution.isMasterClass===false&&evolution.evolutionReason===null;
/** First class evolution only (e.g. Dark Knight → Blade Knight); Master evolutions stay in game. */
export function evolutionRequest(data){
 const body=base(data,'characterEvolution');
 if(!evolutionAvailable(data.evolution))throw new Error('Class evolution unavailable. Refresh and review the character.');
 return {...body,payload:{classId:data.evolution.nextClassId}};
}
export function questCancelRequest(data,questId,questStateId){
 const body=base(data,'characterQuestCancel');
 const quest=data.quests.items.find(row=>row.id===questId), state=data.snapshot.questStates.find(row=>row.id===questStateId);
 if(!guid(questId)||!guid(questStateId)||data.quests.cancellationSupported!==true||quest?.status!=='active'||quest.canCancel!==true||quest.cancellationReason!==null
  ||quest.questStateId!==questStateId||state?.active?.id!==questId||state.group!==quest.group||state.clientActionPerformed!==false
  ||quest.repeatable!==true||quest.requiredStartMoney!==0||quest.requiresClientAction!==false||quest.itemsTotal!==0
  ||!bounded(quest.requiredKills,quest.killsTotal)||!bounded(quest.rewards,quest.rewardsTotal))throw new Error('Quest cancellation unavailable. Refresh and review the active Quest.');
 return {...body,payload:{questId,questStateId}};
}
const clone=value=>JSON.parse(JSON.stringify(value));
/** Verify every field of the management snapshot, including all preserved attributes, Skills and Quests. */
export function verifyCharacterPreview(result,body,data,language='es'){
 const status=characterManagementStatus(data);if(!status.ready)throw new Error(status.message);
 if(!result||typeof result.id!=='string'||!/^[a-f0-9]{48}$/.test(result.id)||typeof result.title!=='string'||!result.title||body.characterName!==data.identity.characterName||body.managementFingerprint!==data.fingerprint)throw new Error('La vista previa no ofrece una confirmación válida para esta ficha.');
 const before=result.before,after=result.after,action={characterStats:'stats',characterStatsReset:'statsReset',characterProgression:'progression',characterSkill:'skill',characterMasterSkill:'masterSkill',characterQuestCancel:'questCancel',characterEvolution:'classEvolution'}[body.action];
 if(!action||before?.id!==data.identity.characterId||after?.id!==data.identity.characterId||!same(before.identity,data.identity)||!same(after.identity,data.identity)||before.managementAction!==action||after.managementAction!==action||before.managementDependenciesFingerprint!==data.fingerprint||after.managementDependenciesFingerprint!==data.fingerprint||!same(before.management,data.snapshot))throw new Error('El estado o destinatario de la vista previa no coincide con la ficha leída. Actualiza.');
 const t=(es,en)=>language==='en'?en:es;
 const expected=clone(data.snapshot),fields={[t('Cuenta','Account')]:data.identity.accountName,[t('Personaje','Character')]:data.identity.characterName};
 if(action==='stats'){
  const valid=statsRequest(data,body.changes);if(!same(valid.changes,body.changes))throw new Error('Los Stats pedidos no son cambios explícitos válidos.');
  for(const [key,value]of Object.entries(body.changes)){
   const old=key==='money'?expected.money:expected.stats.find(s=>s.key===key).value;
   if(key==='money')expected.money=value;else{const stat=expected.stats.find(s=>s.key===key);stat.value=value;expected.attributes.find(a=>a.id===stat.attributeId).value=value;}
   fields[CHARACTER_STAT_LABELS[key]]=`${old} → ${value}`;
  }
 }else if(action==='statsReset'){
  if(!same(body.payload,{}))throw new Error('El reinicio de Stats no lleva valores del navegador.');
  const plan=statsResetPlan(data),p=after.management?.progression;
  for(const [key,old,value]of plan.changes){const stat=expected.stats.find(s=>s.key===key);stat.value=value;expected.attributes.find(a=>a.id===stat.attributeId).value=value;fields[CHARACTER_STAT_LABELS[key]]=`${old} → ${value}`;}
  if(!p||p.levelUpPoints!==plan.points)throw new Error('OpenMU no devolvió los Points esperados.');
  fields['Points']=`${expected.progression.levelUpPoints} → ${plan.points}`;
  fields[language==='en'?'Fruit points not returned':'Fruit points no devueltos']=String(plan.fruitUsed);
  fields[language==='en'?'Minus Fruit points returned':'Fruit points de resta devueltos']=String(plan.fruitUsedNegative);
  fields[language==='en'?'Fruit counters':'Contadores de Fruits']=`${plan.fruitUsed} / ${plan.fruitUsedNegative} → 0 / 0`;
  expected.progression.levelUpPoints=plan.points;
  expected.fruitPoints={used:0,usedNegative:0};
 }else if(action==='progression'){
  progressionRequest(data,body.payload);const p=after.management?.progression;
  if(!p||Object.keys(p).length!==6||!['experience','masterExperience'].every(k=>typeof p[k]==='string'&&/^\d+$/.test(p[k])))throw new Error('La vista previa no incluye EXP exacta calculada por OpenMU.');
  for(const [key,value]of Object.entries(body.payload)){if(p[key]!==value)throw new Error('El Progreso no coincide con lo pedido.');fields[CHARACTER_STAT_LABELS[key]]=`${expected.progression[key]} → ${value}`;}
  for(const [level,experience]of [['level','experience'],['masterLevel','masterExperience']]){
   if(p[level]===expected.progression[level]?p[experience]!==expected.progression[experience]:BigInt(p[experience])<BigInt(expected.progression[experience]))throw new Error('La política de EXP de la vista previa no conserva el progreso.');
   fields[experience==='experience'?'EXP':'Master EXP']=`${expected.progression[experience]} → ${p[experience]}`;
   const attributeId=data.rules.progression[level==='level'?'levelAttributeId':'masterLevelAttributeId'],attribute=expected.attributes.find(a=>a.id===attributeId);if(attribute)attribute.value=p[level];
  }
  expected.progression=clone(p);
 }else if(action==='skill'){
  skillRequest(data,body.payload.skillId,body.payload.operation);const skill=data.skillCatalog.items.find(s=>s.id===body.payload.skillId);
  if(body.payload.operation==='learn')expected.learnedSkills.push({id:null,skillId:skill.id,name:skill.name,number:skill.number,level:0});else expected.learnedSkills=expected.learnedSkills.filter(s=>s.skillId!==skill.id);
  expected.learnedSkills.sort((a,b)=>a.number-b.number||String(a.id).localeCompare(String(b.id)));expected.learnedSkillsTotal=expected.learnedSkills.length;
  fields['Skill']=skill.name;fields[t('Cambio','Change')]=body.payload.operation==='learn'?t('Aprender · Level 0','Learn · Level 0'):t('Retirar de aprendidas','Remove from learned Skills');
 }else if(action==='masterSkill'){
  masterSkillRequest(data,body.payload.skillId);
  const skill=data.skillCatalog.items.find(row=>row.id===body.payload.skillId), entry=expected.learnedSkills.find(row=>row.skillId===skill.id);
  const total=expected.progression.masterLevelUpPoints, current=entry?.level??0;
  if(entry)entry.level=skill.masterUpgrade.nextLevel;
  else expected.learnedSkills.push({id:null,skillId:skill.id,name:skill.name,number:skill.number,level:skill.masterUpgrade.nextLevel});
  expected.learnedSkills.sort((a,b)=>a.number-b.number||String(a.id).localeCompare(String(b.id)));
  expected.learnedSkillsTotal=expected.learnedSkills.length;
  expected.progression.masterLevelUpPoints=total-skill.masterUpgrade.cost;
  fields['Master Skill']=skill.name;
  fields['Level']=`${current} → ${skill.masterUpgrade.nextLevel}`;
  fields['Master Points']=`${total} → ${expected.progression.masterLevelUpPoints}`;
  if(skill.masterUpgrade.replacedSkill)fields[t('Reemplaza','Replaces')]=skill.masterUpgrade.replacedSkill;
 }else if(action==='classEvolution'){
  const request=evolutionRequest(data),review=after.classEvolution;
  if(!same(request.payload,body.payload)||!review||Object.keys(review).sort().join('|')!=='fromClass|fromClassId|toClass|toClassId'||!guid(review.fromClassId)
   ||review.fromClass!==data.evolution.currentClass||review.fromClassId!==data.evolution.currentClassId||review.toClass!==data.evolution.nextClass||review.toClassId!==body.payload.classId||review.fromClassId===review.toClassId)throw new Error('La vista previa no confirma la clase siguiente.');
  fields[t('Clase','Class')]=`${review.fromClass} → ${review.toClass}`;
  fields[t('Qué cambia','What changes')]=t('Sólo la clase, como la recompensa de la Quest de evolución. Level, Stats, Skills, Items y Quests no cambian; las demás recompensas de esa Quest no se entregan.','Only the class, like the evolution Quest reward. Level, Stats, Skills, Items and Quests stay as they are; the Quest\'s other rewards are not given.');
 }else{
  questCancelRequest(data,body.payload.questId,body.payload.questStateId);
  const state=expected.questStates.find(row=>row.id===body.payload.questStateId);
  fields['Quest']=state.active.name;
  fields[t('Cambio','Change')]=t('Cancelar Quest activa','Cancel active Quest');
  fields[t('Bajas que se pierden','Recorded kills cleared')]=state.kills.length?state.kills.map(row=>`${row.monster??'—'} ${row.current} / ${row.required??'—'}`).join(' · '):'0';
  fields[t('Última finalizada','Last finished')]=state.lastFinished?.name??'—';
  state.active=null;
  state.clientActionPerformed=false;
  state.killsTotal=0;
  state.kills=[];
 }
 if(!same(after.management,expected))throw new Error('La vista previa alteró campos ajenos o no contiene todos los valores de la ficha.');
 // Check the duplicated legacy projection too: no preview may contradict the management snapshot.
 const legacyStats=snapshot=>snapshot.attributes.map(a=>({id:a.id,Value:a.value})).sort((a,b)=>a.id.localeCompare(b.id)),sortedStats=stats=>Array.isArray(stats)?[...stats].sort((a,b)=>String(a?.id).localeCompare(String(b?.id))):null;
 if(!same(after.progression,expected.progression)||after.money!==expected.money||!same(before.progression,data.snapshot.progression)||before.money!==data.snapshot.money||!same(sortedStats(before.stats),legacyStats(data.snapshot))||!same(sortedStats(after.stats),legacyStats(expected)))throw new Error('Las proyecciones de Stats, Zen o Progreso de la vista previa se contradicen.');
 const common=['id','stats','money','mapId','x','y','progression','accountState','characterStatus','identity','management','managementAction','managementDependenciesFingerprint'],usesProgression=action==='progression'||action==='statsReset',beforeKeys=[...common,...(usesProgression?['progressionDependenciesFingerprint']:[])],afterKeys=[...beforeKeys,'requestedValues',...(usesProgression?['progressionPolicy']:[]),...(action==='classEvolution'?['classEvolution']:[])];
 if(!same(Object.keys(before).sort(),beforeKeys.sort())||!same(Object.keys(after).sort(),afterKeys.sort())||!same(after.requestedValues,action==='stats'?body.changes:action==='statsReset'?statsResetPlan(data).stats:{}))throw new Error('La vista previa contiene operaciones o campos adicionales.');
 if(usesProgression&&(typeof before.progressionDependenciesFingerprint!=='string'||!/^[a-f0-9]{64}$/i.test(before.progressionDependenciesFingerprint)||after.progressionDependenciesFingerprint!==before.progressionDependenciesFingerprint||typeof after.progressionPolicy!=='string'))throw new Error('La vista previa no conserva las dependencias de Progreso.');
 const preserved=['mapId','x','y','accountState','characterStatus'];if(preserved.some(k=>!same(before[k],after[k])))throw new Error('La vista previa alteró posición, cuenta o estado del personaje.');
 if(!advancedCharacterAction(body.action))fields[t('Operación del servidor','Server operation')]=result.title;
 return fields;
}
/** Drafts survive harmless UI renders and expire when their character's saved state changes. */
export function createCharacterDrafts({onChange=()=>{}}={}){
 const records=new Map(),owner=data=>stable(data?.identity);
 const defaults=data=>({stats:Object.fromEntries([...data.snapshot.stats.filter(s=>Number.isInteger(s.value)).map(s=>[s.key,String(s.value)]),['money',String(data.snapshot.money)]]),progression:Object.fromEntries(['level','masterLevel','levelUpPoints','masterLevelUpPoints'].map(k=>[k,String(data.snapshot.progression[k])]))});
 const validValues=values=>values&&Object.keys(values).sort().join(',')==='progression,stats'&&Object.entries(values).every(([kind,fields])=>fields&&typeof fields==='object'&&!Array.isArray(fields)&&Object.keys(fields).length<8&&Object.entries(fields).every(([key,value])=>(kind==='stats'?[...CHARACTER_STAT_KEYS,'money']:['level','masterLevel','levelUpPoints','masterLevelUpPoints']).includes(key)&&typeof value==='string'&&value.length<=40));
 const source=data=>({identity:clone(data.identity),fingerprint:data.fingerprint,base:stable(defaults(data)),online:data.online,accountOnline:data.accountOnline});
 return {
  get(data){
   const id=owner(data),key=characterManagementKey(data),record=records.get(id),original=defaults(data);
   if(record?.key===key)return clone(record.values);
   if(record?.key===null&&sameNavigationIdentity(record.identity,data.identity)&&record.fingerprint===data.fingerprint&&record.base===stable(original)&&record.online===data.online&&record.accountOnline===data.accountOnline&&same(Object.keys(record.values.stats).sort(),Object.keys(original.stats).sort())&&same(Object.keys(record.values.progression).sort(),Object.keys(original.progression).sort())){record.key=key;return clone(record.values);}
   if(record){records.delete(id);onChange();}return original;
  },
  set(data,kind,key,value){const values=this.get(data);if(!['stats','progression'].includes(kind)||!Object.hasOwn(values[kind],key))throw new Error('Campo de borrador no disponible.');values[kind][key]=String(value);if(same(values,defaults(data)))records.delete(owner(data));else records.set(owner(data),{...source(data),key:characterManagementKey(data),values});onChange();},
  discard(data,kind){const values=this.get(data);records.delete(owner(data));if(kind){const original=defaults(data);values[kind]=original[kind];if(!same(values,original))records.set(owner(data),{...source(data),key:characterManagementKey(data),values});}onChange();},
  exportRecords(){const values=[...records.values()];if(values.length>20||values.some(record=>!navigationIdentity(record.identity)||typeof record.fingerprint!=='string'||!/^[a-f0-9]{64}$/i.test(record.fingerprint)||(typeof record.base!=='string'||record.base.length>2048)||!validValues(record.values)))throw new Error('No se pudo conservar el borrador de la ficha. Guarda o descarta esos cambios antes de salir.');return values.map(({identity,fingerprint,base,online,accountOnline,values})=>clone({identity,fingerprint,base,online,accountOnline,values}));},
  restoreRecords(values){
   if(!Array.isArray(values)||values.length>20||values.some(record=>!record||Object.keys(record).sort().join(',')!=='accountOnline,base,fingerprint,identity,online,values'||!navigationIdentity(record.identity)||typeof record.fingerprint!=='string'||!/^[a-f0-9]{64}$/i.test(record.fingerprint)||(typeof record.base!=='string'||record.base.length>2048)||typeof record.online!=='boolean'||typeof record.accountOnline!=='boolean'||!validValues(record.values))||new Set(values.map(record=>stable(record.identity))).size!==values.length)return false;
   for(const record of values)records.set(stable(record.identity),{...clone(record),key:null});return true;
  },
  clear(){records.clear();onChange();}
 };
}
