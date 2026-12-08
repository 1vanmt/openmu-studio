import {prepareProgression} from './progression';
import {masterSkillRequest,questCancelRequest,evolutionRequest,statsResetPlan} from './public/studio/character-model.js';

export const advancedCharacterAction=(action:unknown)=>action==='characterMasterSkill'||action==='characterQuestCancel'||action==='characterEvolution';

const actions = new Set(['characterStats','characterStatsReset','characterProgression','characterSkill']);
const keys = ['strength','agility','vitality','energy','leadership'];
const name = (value:any) => { if(typeof value !== 'string' || !/^[a-zA-Z0-9]{3,10}$/.test(value)) throw new Error('Elige un personaje válido.'); return value; };
const integer = (value:any,min:number,max:number) => { if(!Number.isInteger(value)||value<min||value>max) throw new Error(`Introduce un entero entre ${min} y ${max}.`); return value; };
const object = (value:any) => !!value && typeof value === 'object' && !Array.isArray(value);
export type CharacterToolCall = (tool:string,args:any) => Promise<any>;

/** The established characters_get DTO remains untouched unless management is explicitly requested. */
export async function readCharacterManagement(characterName:string,call:CharacterToolCall,options:{skillOffset?:number,questOffset?:number}={}) {
  const args = {characterName:name(characterName),management:true,skillOffset:integer(options.skillOffset??0,0,100000),questOffset:integer(options.questOffset??0,0,100000)};
  const data = await call('characters_get',args);
  if(data?.schemaVersion!==1 || data?.identity?.characterName!==args.characterName || data?.character?.name!==args.characterName || data?.identity?.characterId!==data?.character?.id
      || !['accountName','accountId','characterId'].every(key=>typeof data?.identity?.[key]==='string'&&data.identity[key]) || typeof data.online!=='boolean' || typeof data.accountOnline!=='boolean') {
    throw new Error('OpenMU no devolvió la ficha completa del personaje elegido. Actualiza el servidor antes de editar.');
  }
  return data;
}

function complete(state:any) {
  const snapshot=state?.snapshot;
  if(state?.schemaVersion!==1 || !snapshot || typeof state.fingerprint!=='string' || !/^[a-f0-9]{64}$/i.test(state.fingerprint)) throw new Error('La ficha no ofrece una lectura verificable. Actualiza.');
  if(state.online!==false || state.accountOnline!==false) throw new Error('Sal de la cuenta y detén Offline Helper antes de editar la ficha.');
  for(const [rows,total] of [['attributes','attributesTotal'],['learnedSkills','learnedSkillsTotal'],['questStates','questStatesTotal']]) {
    if(!Array.isArray(snapshot[rows]) || !Number.isInteger(snapshot[total]) || snapshot[rows].length!==snapshot[total] || snapshot[total]>100) throw new Error('La ficha supera el límite de lectura completa. No se habilitaron cambios.');
  }
  if(snapshot.questStates.some((q:any)=>!Array.isArray(q.kills)||q.kills.length!==q.killsTotal||q.killsTotal>100)) throw new Error('El progreso de Quests está incompleto. Actualiza antes de editar.');
}

/** Only the supported, exact offline changes are forwarded to the Administrator bridge. */
export function prepareAdvancedCharacter(body:any,state:any,configurationId:string) {
  complete(state);
  const characterName=name(body.characterName), payload=body.payload;
  if(!advancedCharacterAction(body.action)||characterName!==state.identity?.characterName||state.identity?.characterId!==state.character?.id
    ||body.managementFingerprint!==state.fingerprint||!object(payload))throw new Error('La ficha o la operación cambiaron. Actualiza la ficha.');
  if(body.action==='characterEvolution'){
   if(Object.keys(payload).length!==1)throw new Error('Elige una sola operación de progreso.');
   const selected=evolutionRequest(state);
   if(payload.classId!==selected.payload.classId)throw new Error('La clase siguiente cambió. Actualiza la ficha.');
   return {tool:'studio_character_progress',target:selected.payload.classId,title:`Evolución · ${state.evolution.currentClass} → ${state.evolution.nextClass}`,
    args:{configurationId,...state.identity,action:'classEvolution',targetId:selected.payload.classId,managementFingerprint:state.fingerprint}};
  }
  const master=body.action==='characterMasterSkill', targetId=master?payload.skillId:payload.questId;
  if(Object.keys(payload).length!==(master?1:2))throw new Error('Elige una sola operación de progreso.');
  const selected=master?masterSkillRequest(state,targetId):questCancelRequest(state,targetId,payload.questStateId);
  const action=master?'masterSkill':'questCancel', row=(master?state.skillCatalog:state.quests).items.find((candidate:any)=>candidate.id===targetId);
  return {tool:'studio_character_progress',target:targetId,title:master?`Master Skill · ${row.name}`:`Quest · ${row.name}`,
    args:{configurationId,...state.identity,action,targetId,...(!master?{questStateId:selected.payload.questStateId}:{}),managementFingerprint:state.fingerprint}};
}

/** Produces a whitelisted exclusive patch. Only the existing preview/apply flow may execute it. */
export function prepareCharacterManagement(body:any,state:any) {
  if(!actions.has(body?.action)) throw new Error('Acción de ficha no disponible.');
  complete(state);
  const characterName=name(body.characterName);
  if(characterName!==state.identity?.characterName || state.identity?.characterId!==state.character?.id) throw new Error('La ficha no corresponde al personaje elegido.');
  if(body.managementFingerprint!==state.fingerprint) throw new Error('La ficha cambió desde la lectura. Actualiza y revisa el cambio otra vez.');
  let management:any,title:string;
  if(body.action==='characterStats') {
    const changes=body.changes;
    if(!object(changes)||!Object.keys(changes).length) throw new Error('Indica al menos un Stat o Zen para cambiar.');
    const patch:any={};
    for(const [key,value] of Object.entries(changes)) {
      if(key!=='money'&&!keys.includes(key)) throw new Error('Campo de ficha no permitido.');
      const current=key==='money'?state.snapshot.money:state.snapshot.stats?.find((s:any)=>s.key===key)?.value;
      const maximum=key==='money'?state.rules?.maximumZen:state.rules?.stats?.find((s:any)=>s.key===key)?.maximum;
      if(!Number.isInteger(current)||!Number.isInteger(maximum)||maximum<0||key!=='money'&&maximum>65535) throw new Error('Este campo no ofrece un valor guardado y un límite válidos.');
      patch[key]=integer(value,0,maximum);
    }
    if(Object.entries(patch).every(([key,value])=>value===(key==='money'?state.snapshot.money:state.snapshot.stats.find((s:any)=>s.key===key).value))) throw new Error('Los valores ya coinciden con la ficha guardada.');
    management={stats:patch};title=`Ajustar Stats y Zen de ${characterName}`;
  } else if(body.action==='characterStatsReset') {
    // OpenMU computes the start values and Points itself, in one change; the browser sends no numbers.
    if(!object(body.payload)||Object.keys(body.payload).length!==0) throw new Error('El reinicio de Stats no lleva valores.');
    const plan=statsResetPlan(state);
    management={statsReset:{}};title=`Reiniciar Stats de ${characterName} (+${plan.returned} Points)`;
  } else if(body.action==='characterProgression') {
    if(!object(body.payload)||Object.keys(body.payload).length!==4||!['level','masterLevel','levelUpPoints','masterLevelUpPoints'].every(k=>Object.hasOwn(body.payload,k))) throw new Error('Progreso requiere Level, Master Level, Points y Master Points.');
    const plan=prepareProgression({characterName,payload:body.payload},{online:false,progression:state.snapshot.progression,progressionRules:state.rules?.progression});
    management=JSON.parse(plan.args.patch);title=plan.title;
    if(Object.entries(management.progression).every(([key,value])=>value===state.snapshot.progression[key])) throw new Error('El Progreso ya coincide con la ficha guardada.');
  } else {
    const payload=body.payload;
    if(!object(payload)||Object.keys(payload).length!==2||!['learn','remove'].includes(payload.operation)||typeof payload.skillId!=='string') throw new Error('Elige una Skill y una operación disponible.');
    const catalog=state.skillCatalog;
    if(!catalog||!Array.isArray(catalog.items)||catalog.items.length>100||!Number.isInteger(catalog.total)||catalog.total<catalog.items.length||!Number.isInteger(catalog.offset)||catalog.limit!==100) throw new Error('El catálogo de Skills está incompleto.');
    const matches=catalog.items.filter((s:any)=>s.id===payload.skillId),skill=matches[0];
    if(matches.length!==1 || (payload.operation==='learn'?skill.canLearn!==true:skill.canRemove!==true)) throw new Error('Esa operación no está disponible para esta Skill y este personaje.');
    const bounded=(rows:any,total:any)=>Array.isArray(rows)&&Number.isInteger(total)&&total>=0&&total<=100&&rows.length===total;
    if(!bounded(skill.requirements,skill.requirementsTotal)||!bounded(skill.teachingItems,skill.teachingItemsTotal)||skill.teachingItems.some((i:any)=>!bounded(i.requirements,i.requirementsTotal))||!(skill.dependencies===null&&skill.dependenciesTotal===0)&&!bounded(skill.dependencies,skill.dependenciesTotal)) throw new Error('Los requisitos o dependencias de la Skill están incompletos.');
    if(skill.isMaster!==false || payload.operation==='learn'&&skill.learned!==false || payload.operation==='remove'&&skill.learned!==true) throw new Error('La Skill no ofrece una operación normal compatible.');
    management={skill:{skillId:skill.id,operation:payload.operation}};title=`${payload.operation==='learn'?'Aprender':'Retirar'} ${skill.name} de ${characterName}`;
  }
  return {kind:'characterManagement' as const,tool:'characters_update' as const,args:{characterName,patch:JSON.stringify({management})},title};
}
