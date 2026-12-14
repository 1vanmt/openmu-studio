import {consumerBindingLabel,consumerDropAction,consumerDropChanceSnapshot,consumerDropChanceText,eventRewardRollsAction,formatConsumerChance} from './world-consumer-drop-chance.js';
import {monsterDropItemName,monsterDropLevelAction,monsterDropLevelSnapshot,monsterDropLevelText} from './world-monster-drop-level.js';
import {sharedDropAction,sharedDropSnapshot,sharedDropText} from './world-shared-drop-conditions.js';
import {dropConditionSnapshot,kundunSnapshot,worldAuthoringAction,worldMapAction,worldTarget,worldText} from './world-model.js';
import {dropConditionText} from './world-drop-conditions.js';
import {boxKinds,boxRuleKey,verifySavedBox} from './world-boxes.js';
import {boxText,boxItemLabel} from './world-box-panel.js';
import {warpSnapshot,warpText} from './world-warps.js';
import {mapGuid,mapLabel} from './map-identity-model.js';
import {gameDataAction,verifySavedGameData} from './game-data-model.js';
const neutralName=value=>typeof value==='string'?value.split('||')[0]:typeof value?.valueInNeutralLanguage==='string'?value.valueInNeutralLanguage.split('||')[0]:typeof value?.value==='string'?value.value.split('||')[0]:'';
const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
export const sameIdentity=(a,b)=>!!a&&!!b&&['accountName','accountId','characterName','characterId'].every(k=>typeof a[k]==='string'&&a[k]&&a[k]===b[k]);
export function historyForOperation(history,operation){
 return Array.isArray(history?.items)&&history.items.some(row=>row.id===operation.id&&row.status==='aplicado'&&row.scope===operation.scope&&(operation.scope==='world'?row.configurationId===operation.result.configurationId&&row.target===operation.result.targetId&&(!worldMapAction(operation.result.action)||row.mapDefinitionId===operation.result.mapDefinitionId&&row.mapDefinitionId===operation.request?.mapDefinitionId):row.character===operation.identity.characterName));
}
export function verifySavedManagement(data,after,identity){
 if(!sameIdentity(data?.identity,identity)||!sameIdentity(after?.identity,identity)||after?.id!==identity.characterId||data.online!==false||data.accountOnline!==false||!after?.management||!data?.snapshot)throw new Error('No se pudo verificar el destino desconectado de la operación. No repitas el cambio.');
 const expected=structuredClone(after.management),skills=data.snapshot.learnedSkills;
 if(!Array.isArray(expected.learnedSkills)||!Array.isArray(skills)||skills.length!==data.snapshot.learnedSkillsTotal||new Set(skills.map(s=>s.id)).size!==skills.length||skills.some(s=>typeof s.id!=='string'||!s.id))throw new Error('La lectura de Skills está incompleta.');
 for(const skill of expected.learnedSkills)if(skill.id===null){const matches=skills.filter(s=>s.skillId===skill.skillId&&s.number===skill.number&&s.name===skill.name&&s.level===skill.level);if(matches.length!==1)throw new Error('La nueva Skill aún no se confirmó en el estado guardado.');skill.id=matches[0].id;}
 if(stable(data.snapshot)!==stable(expected))throw new Error('El estado guardado todavía no coincide con el cambio revisado. No repitas la operación.');
 if(after.classEvolution!==undefined&&(typeof after.classEvolution?.toClassId!=='string'||!after.classEvolution.toClassId||data.evolution?.currentClassId!==after.classEvolution.toClassId))throw new Error('La clase guardada todavía no coincide con la evolución revisada. No repitas la operación.');
 return true;
}
export function verifySavedWorld(saved,result,request){
 if(!saved||saved.configurationId!==result.configurationId||saved.action!==result.action||saved.targetId!==result.targetId||!Object.hasOwn(saved,'state')||!request||request.action!==result.action)throw new Error('La configuración guardada no corresponde al destino revisado. No repitas el cambio.');
 if(worldMapAction(request.action)&&(saved.identitySchemaVersion!==1||result.identitySchemaVersion!==1||saved.mapDefinitionId!==request.mapDefinitionId||result.mapDefinitionId!==request.mapDefinitionId))throw new Error('La lectura guardada no corresponde al mapa revisado. No repitas el cambio.');
 const expected=result.after;
 if(gameDataAction(request.action)){
  if(String(request.targetId).toLowerCase()!==String(saved.targetId).toLowerCase())throw new Error('La lectura guardada no corresponde a este objeto. No repitas el cambio.');
  return verifySavedGameData(saved.state,expected,{targetId:saved.targetId});
 }
 if(request.action==='worldBoxRewards'){
  if(request.configurationId!==result.configurationId||request.groupId!==saved.targetId)throw Error('La lectura guardada no corresponde a esta caja.');
  return verifySavedBox(saved.state,expected,request);
 }
 if(request.action==='worldWarp'){
  const valid=value=>warpSnapshot(value,request.mapDefinitionId,request.warpId);
  if(request.configurationId!==result.configurationId||request.warpId!==saved.targetId||!valid(saved.state)||!valid(expected)||stable(saved.state)!==stable(expected))throw new Error('Los requisitos guardados ya no coinciden con el Warp revisado.');
  return true;
 }
 if(consumerDropAction(request.action)){
  if(!consumerDropChanceSnapshot(saved.state,request)||!consumerDropChanceSnapshot(expected,request)||stable(saved.state)!==stable(expected))throw new Error('La recompensa o condición guardada ya no coincide con la revisión del Drop.');
  return true;
 }
 if(request.action===monsterDropLevelAction){
  if(!monsterDropLevelSnapshot(saved.state,request)||!monsterDropLevelSnapshot(expected,request)||stable(saved.state)!==stable(expected))throw new Error('El Item Level guardado ya no coincide con la revisión del Monster Drop.');
  return true;
 }
 if(request.action===sharedDropAction){
  if(!sharedDropSnapshot(saved.state,request)||!sharedDropSnapshot(expected,request)||stable(saved.state)!==stable(expected))throw new Error('Las condiciones guardadas ya no coinciden con el Drop compartido.');
  return true;
 }
 if(request.action==='worldDropConditions'){
  if(request.configurationId!==result.configurationId||request.groupId!==saved.targetId
   ||!dropConditionSnapshot(saved.state,request)||!dropConditionSnapshot(expected,request)||stable(saved.state)!==stable(expected))throw new Error('Las condiciones guardadas ya no coinciden con el Drop revisado.');
  return true;
 }
 if(request.action==='worldKundun'){
  const normalize=value=>({...value,itemIds:[...value.itemIds].sort()});
  if(request.configurationId!==result.configurationId||request.groupId!==saved.targetId||!kundunSnapshot(saved.state,request)||!kundunSnapshot(expected,request)||stable(normalize(saved.state))!==stable(normalize(expected)))throw new Error('El grupo de la caja o sus recompensas guardadas ya no coinciden con la revisión.');
  return true;
 }
 if(worldAuthoringAction(request.action)){
  const normalize=row=>request.action==='worldDropCreate'&&Array.isArray(row?.itemIds)?{...row,itemIds:[...row.itemIds].sort()}:row;
  if(request.configurationId!==result.configurationId||worldTarget(request)!==saved.targetId||stable(normalize(saved.state))!==stable(normalize(expected)))throw new Error('Los valores guardados aún no coinciden con la revisión completa. No repitas el cambio.');
  return true;
 }
 if(!saved.state)throw new Error('Falta la lectura de los valores guardados. No repitas el cambio.');
 const fields=request.action==='worldRate'?[request.rate==='money'?'MoneyAmountRate':request.rate==='experience'?'ExperienceRate':'MasterExperienceRate']:request.action==='worldDrop'?['Chance',...(request.addItemId||request.removeItemId?['PossibleItems']:[])]:request.action==='worldSpawn'?['X1','Y1','X2','Y2','Quantity']:request.action==='worldRespawn'?['RespawnDelay']:request.action==='worldShop'?['Level','Durability']:request.action==='worldShopPrice'?['Price']:null;
 if(!fields)throw new Error('Operación de mundo desconocida.');
 const normalize=(v,key)=>key==='PossibleItems'&&Array.isArray(v)?[...v].sort((a,b)=>String(a?.$ref).localeCompare(String(b?.$ref))):v;
 if(fields.some(k=>!Object.hasOwn(saved.state,k)||stable(normalize(saved.state[k],k))!==stable(normalize(request.action==='worldRate'&&request.rate==='money'?expected:expected?.[k],k))))throw new Error('Los valores guardados aún no coinciden con el cambio revisado. No repitas la operación.');
 return true;
}

export function worldPreviewFields(result,body,verify,state=null,language='es'){
 if(typeof result?.id!=='string'||!/^[a-f0-9]{48}$/.test(result.id)||typeof result.title!=='string'||!result.title)throw new Error('La revisión no contiene una confirmación válida.');
 verify(result,body);const before=result.before,after=result.after,fields={'Destino':body.action==='worldRate'?(body.serverId==null?'Global':'Server '+body.serverId):body.action==='worldSpawn'?'Spawn · mapa '+body.mapNumber:body.action==='worldRespawn'?'Monster '+body.monsterNumber:'Configuración guardada'};
 if(body.action==='worldWarp'){
  const t=key=>warpText(key,language);
  const map=state?.maps?.configurationId===body.configurationId?state.maps.items?.find(entry=>entry.id===body.mapDefinitionId):null;
  return {[t('name')]:before.name||t('name'),[t('index')]:String(before.index),[t('destination')]:map?mapLabel(map):body.mapDefinitionId,
   [t('level')]:`${before.levelRequirement} → ${after.levelRequirement}`,[t('zen')]:`${before.zen} → ${after.zen} Zen`,[t('edited')]:t('scope')};
 }
 if(body.action==='worldSpawn'&&state?.maps?.configurationId===body.configurationId&&state?.data?.configurationId===body.configurationId&&state.mapDefinitionId===body.mapDefinitionId&&state.data.mapDefinitionId===body.mapDefinitionId){const map=state.maps.items?.find(map=>map.id===body.mapDefinitionId);if(map&&neutralName(map.name))fields['Destino']='Spawn · '+neutralName(map.name)+(map.discriminator>0?' · variante '+map.discriminator:'')+' (mapa '+map.number+')';}
 if(consumerDropAction(body.action)){
  const t=key=>consumerDropChanceText(key,language),isEvent=after.ownerKind==='eventReward';
  return {[t(isEvent?'event':'quest')]:after.ownerName+' #'+after.ownerNumber,[t(isEvent?'reward':'required')]:consumerBindingLabel(after,language),
   ...(body.action===eventRewardRollsAction
    ?{[t('rolls')]:before.count+' → '+after.count,[t('chance')]:formatConsumerChance(after,language)}
    :{[t('chance')]:formatConsumerChance(before,language)+' → '+formatConsumerChance(after,language)})};
 }
 if(body.action===monsterDropLevelAction){
  const t=key=>monsterDropLevelText(key,language);
  const level=value=>value===null?t('defaultLevel'):'+'+value;
  const label=(item,itemLevel)=>monsterDropItemName(item,itemLevel)+(item.opensForRewards?' · '+t('opens'):'');
  const variants=after.items.map((item,index)=>{
   const previous=label(before.items[index],before.itemLevel),next=label(item,after.itemLevel);
   return previous===next?next:previous+' → '+next;
  });
  return {Monster:after.monsterName+' #'+after.monsterNumber,[t('name')]:level(before.itemLevel)+' → '+level(after.itemLevel),[t('items')]:variants.join(' · ')};
 }
 if(body.action===sharedDropAction){
  const t=key=>dropConditionText(key,language),shared=key=>sharedDropText(key,language);
  const editor=state?.sharedDropEditor?.scope.groupId===body.groupId?state.sharedDropEditor.data:null;
  const row=state?.data?.items?.find(entry=>entry.id===body.groupId);
  const monster=id=>id===null?t('any'):editor?.monsters.find(entry=>entry.id===id)?.name??(id===editor?.state?.monsterDefinitionId?editor.currentMonsterName:id)??id;
  const range=(key,fallback)=>[before[key],after[key]].map(value=>value??t(fallback)).join(' → ');
  const showItemLevel=after.maximumItemLevel!==null||before.itemLevel!==null||after.itemLevel!==null;
  return {[t('rule')]:neutralName(row?.description)||body.groupId,[shared('maps')]:String(after.mapCount),
   [t('minimumMonsterLevel')]:range('minimumMonsterLevel','noLimit'),[t('maximumMonsterLevel')]:range('maximumMonsterLevel','noLimit'),
   [t('monsterDefinitionId')]:[before.monsterDefinitionId,after.monsterDefinitionId].map(monster).join(' → '),
   ...(showItemLevel?{[t('itemLevel')]:range('itemLevel','defaultLevel')}:{ }),
   [shared('eligible')]:before.eligibleMonsters+' → '+after.eligibleMonsters};
 }
 if(body.action==='worldDropConditions'){
  const t=key=>dropConditionText(key,language);
  const map=state?.maps?.configurationId===body.configurationId?state.maps.items?.find(entry=>entry.id===body.mapDefinitionId):null;
  const row=state?.data?.configurationId===body.configurationId&&state.data.mapDefinitionId===body.mapDefinitionId?state.data.items?.find(entry=>entry.id===body.groupId):null;
  const editor=state?.dropConditionEditor?.target.groupId===body.groupId?state.dropConditionEditor.data:null;
  const monster=id=>id===null?t('any'):editor?.monsters?.find(row=>row.id===id)?.name??(id===editor?.state?.monsterDefinitionId?editor.currentMonsterName:id)??id;
  const diff=(key,fallback)=>[before[key],after[key]].map(value=>value??t(fallback)).join(' → ');
  return {[t('map')]:map?mapLabel(map):body.mapDefinitionId,[t('rule')]:neutralName(row?.description)||body.groupId,
   [t('minimumMonsterLevel')]:diff('minimumMonsterLevel','noLimit'),[t('maximumMonsterLevel')]:diff('maximumMonsterLevel','noLimit'),
   [t('monsterDefinitionId')]:[before.monsterDefinitionId,after.monsterDefinitionId].map(monster).join(' → '),
   [t('itemLevel')]:diff('itemLevel','defaultLevel'),[t('savedMatches')]:`${before.eligibleMonsters} → ${after.eligibleMonsters}`,
   [t('scope')]:t('configuredMap'),[language==='en'?'Application':'Aplicación']:t('restart')};
 }
 if(body.action==='worldKundun'){
  fields['Destino']='Box of Kundun +'+body.variant;
  const group=state?.data?.boxId===body.boxId&&state.data.variant===body.variant?state.data.rules?.find(row=>row.id===body.groupId):null;
  if(body.addItemId)fields['Agregar Item']=state?.kundunChoices?.configurationId===body.configurationId?state.kundunChoices.items.find(item=>item.id===body.addItemId)?.name??body.addItemId:body.addItemId;
  if(body.removeItemId)fields['Retirar Item']=group?.items.find(item=>item.id===body.removeItemId)?.name??body.removeItemId;
  fields['Items en la lista']=before.itemIds.length+' → '+after.itemIds.length;
 }
 if(body.action==='worldBoxRewards'){
  const t=key=>boxText(key,language),data=state?.data;
  const group=data?.configurationId===body.configurationId&&data.boxId===body.boxId&&data.boxKind===body.boxKind?data.rules.find(row=>row.id===body.groupId):null;
  const catalog=state?.boxCatalogs?.[boxRuleKey(body,body.groupId)];
  const result={[t('kind')]:boxKinds[body.boxKind].name,[t('group')]:group?.description||body.groupId};
  const add=catalog?.items.find(row=>row.id===body.addItemId),remove=group?.items.find(row=>row.id===body.removeItemId);
  if(body.addItemId)result[t('add')]=add?boxItemLabel(add):body.addItemId;
  if(body.removeItemId)result[t('remove')]=remove?boxItemLabel(remove):body.removeItemId;
  result[t('items')]=before.itemIds.length+' → '+after.itemIds.length;
  return result;
 }
 if(body.action==='worldRate'){const key=body.rate==='experience'?'ExperienceRate':'MasterExperienceRate';fields[body.rate==='money'?'Zen':body.rate==='experience'?'EXP':'Master EXP']=`${body.rate==='money'?before:before[key]} → ${body.value}`;}
 if(body.action==='worldDrop'){fields['Probabilidad del grupo']=`${Number((before.Chance*100).toPrecision(10))}% → ${Number((body.chance*100).toPrecision(10))}%`;if(body.addItemId)fields['Agregar Item']=body.addItemId;if(body.removeItemId)fields['Retirar Item']=body.removeItemId;}
 if(body.action==='worldSpawn'){fields['Rectángulo']=`(${before.X1}, ${before.Y1})–(${before.X2}, ${before.Y2}) → (${body.x1}, ${body.y1})–(${body.x2}, ${body.y2})`;fields['Cantidad']=`${before.Quantity} → ${body.quantity}`;}
 if(body.action==='worldRespawn')fields['Reaparición']=`${before.RespawnDelay} → ${body.seconds} s · todas sus apariciones`;
 if(body.action==='worldShop'){fields['NPC']=body.npcNumber;fields['Item Level']=`${before.Level} → ${body.level}`;if(body.quantity!=null)fields['Cantidad']=`${before.Durability} → ${body.quantity}`;}
 if(body.action==='worldShopPrice'){fields['Precio base compartido']=`${before.Price} → ${body.price} Zen`;fields['Alcance']='Todas las referencias a esta definición de precio';}
 if(worldAuthoringAction(body.action)){
  const row=after??before,remove=after===null;
  const currentMaps=state?.maps?.configurationId===body.configurationId?state.maps.items??[]:[];
  const mapName=id=>{const map=currentMaps.find(value=>value.id===id);return map?mapLabel(map):id;};
  const coords=({x1,y1,x2,y2})=>`(${x1}, ${y1})–(${x2}, ${y2})`;
  const draft=(kind)=>state?.authoredDrafts?.[JSON.stringify([body.configurationId,body.mapDefinitionId,kind])];
  fields['Destino']=mapName(body.mapDefinitionId);
  fields['Cambio']=remove?'Retirar de la configuración':'Crear en la configuración';
  if(body.action==='worldSpawnCreate'||body.action==='worldSpawnRemove'){
   const choice=draft('spawn-create')?.monster;
   const spawn=state?.data?.configurationId===body.configurationId&&state.data.mapDefinitionId===body.mapDefinitionId?state.data.items?.find(item=>item.id===row.id&&item.monsterDefinitionId===row.monsterDefinitionId):null;
   fields['Entidad']=worldText(spawn?.monster)||(choice?.id===row.monsterDefinitionId?worldText(choice.name):'')||row.monsterDefinitionId;
   fields['Coordenadas']=coords(row);
   fields['Cantidad']=row.quantity;
  }else if(body.action==='worldGateCreate'||body.action==='worldGateRemove'){
   fields['Gate']=row.number;
   fields['Entrada']=coords(row.source);
   fields['Salida']=`${mapName(row.targetMapDefinitionId)} · ${coords(row.target)}`;
   fields['Level mínimo']=row.levelRequirement;
  }else{
   const source=draft('drop-create');
   fields['Regla de Drop']=row.description;
   fields['Probabilidad del grupo']=`${Number((row.chance*100).toPrecision(10))}%`;
   fields['Asignación']=row.monsterDefinitionId?`${source?.monster?.id===row.monsterDefinitionId?worldText(source.monster.name)||row.monsterDefinitionId:row.monsterDefinitionId} · todas sus apariciones`:'Mapa seleccionado';
   const affected=result.dependencies?.mapIds;
   if(Array.isArray(affected)&&affected.length&&affected.every(mapGuid))fields['Mapas con apariciones']=affected.map(mapName).join(', ');
   fields['Items']=row.itemIds.map(id=>source?.items?.find(item=>item.id===id)?.name||id).join(', ');
  }
 }
 const row=state?.data?.configurationId===body.configurationId?state.data.items?.find(row=>row.id===(body.groupId??body.spawnId??body.itemId)):null;
 if(row){if(body.action==='worldDrop')fields['Grupo']=neutralName(row.description)||('Grupo '+body.groupId.slice(0,8));if(body.action==='worldSpawn')fields['Monster']=neutralName(row.monster)||'Monster';if(['worldShop','worldShopPrice'].includes(body.action))fields['Item']=neutralName(row.name)||'Item';}
 fields['Aplicación']='Guardar configuración; requiere reinicio controlado y comprobación en juego';return fields;
}
