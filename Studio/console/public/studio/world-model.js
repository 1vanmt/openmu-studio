import {consumerDropAction,consumerDropChanceAction,consumerDropOwner,eventRewardRollsAction,verifyConsumerDropChancePreview,verifyEventRewardRollsPreview} from './world-consumer-drop-chance.js';
import {monsterDropLevelAction,monsterDropOwner,verifyMonsterDropLevelPreview} from './world-monster-drop-level.js';
import {sharedDropAction,verifySharedDropPreview} from './world-shared-drop-conditions.js';
import {groupMapSpawns,mapGuid,mapScopeStatus} from './map-identity-model.js';
import {boxReadStatus,verifyBoxPreview,validBoxKind} from './world-boxes.js';
import {verifyWarpPreview,verifyWarpsRead} from './world-warps.js';
import {verifyMonsterDirectory} from './world-monsters.js';
import {verifyEventDirectory} from './world-events.js';
import {stockItemFamily} from './item-categories.js';
import {gameDataAction,verifyGameDataPreview} from './game-data-model.js';
export const WORLD_PAGE_SIZE=25;
export const WORLD_DROP_SOURCES=['all','map','monster','quest','eventReward','box','shared','unreferenced'];
export const worldText=v=>typeof v==='string'?v.split('||')[0]:v?.valueInNeutralLanguage??v?.value??'';

/** A saved chance (0..1) as a percentage without floating-point noise: 0.07 becomes "7", never "7.000000000000001". */
export function worldPercent(chance) {
 const value = Number(chance) * 100;
 return Number.isFinite(value) ? String(Number(value.toPrecision(10))) : '—';
}

export function worldDropHeading(row, language = 'es') {
 const t = (es, en) => language === 'en' ? en : es;
 const items = row.items ?? [];
 const explicit = row.selectionMode === 'explicit-list'
  || (!row.selectionMode && items.length > 0 && row.itemType !== 'Ancient');
 if (explicit) {
  const total = row.itemsTotal ?? items.length;
  const complete = row.itemsTruncated !== true && total === items.length;
  if (complete && total === 1 && worldText(items[0].name)) return worldText(items[0].name);

  const families = new Set(items.map(item => stockItemFamily(item, row.itemLevel)?.split(':')[0]));
  const family = complete && families.size === 1 ? [...families][0] : null;
  const caption = {jewels: 'Jewels', boxes: 'Boxes', potions: 'Potions'}[family];
  if (caption) return `${caption} · ${total} Items`;
  return t(`${total} Items configurados`, `${total} configured Items`);
 }

 if (row.selectionMode === 'empty-list') {
  const effect = row.conditions?.dropEffect;
  if (effect && effect !== 'Undefined') return t('Efecto de apertura', 'Opening effect');
  return t('Regla sin Items configurados', 'Rule with no configured Items');
 }
 const type = {
  Money: 'Zen', Ancient: t('Items Ancient', 'Ancient Items'), Excellent: t('Items Excellent', 'Excellent Items'),
  RandomItem: t('Items aleatorios', 'Random Items'), SocketItem: t('Items con Socket', 'Socket Items'),
  Jewel: 'Jewels',
 }[row.itemType];
 return type ?? (worldText(row.description) || t('Regla de Drop', 'Drop rule'));
}
export const createWorldState=()=>({section:'rates',query:'',offset:0,mapNumber:null,mapDefinitionId:null,mapScope:'choose',mapQuery:'',npcNumber:null,data:null,maps:null,access:null,loading:false,error:null,request:0,drafts:{},draftBases:{},authoredDrafts:{},selected:null,itemQuery:'',itemChoices:null,monsterQuery:'',monsterChoices:null,dropMonsterQuery:'',dropMonsterChoices:null,dropExplanation:null,dropSource:'all',dropImpact:null,sharedDropEditor:null,kundunVariant:1,kundunChoices:null,kundunQuery:'',kundunDrafts:{},eventServerId:0});
const authoredActions={worldSpawnCreate:'spawns',worldSpawnRemove:'spawns',worldGateCreate:'gates',worldGateRemove:'gates',worldDropCreate:'drops'};
export const worldAuthoringAction=action=>Object.hasOwn(authoredActions,action);
export const worldSectionUsesMap=section=>['spawns','gates','warps','drops','shops'].includes(section);
export const worldMapAction=action=>action==='worldSpawn'||action==='worldDropConditions'||action==='worldWarp'||worldAuthoringAction(action);
export const worldAction=action=>worldMapAction(action)||['worldRate','worldDrop','worldRespawn','worldShop','worldShopPrice','worldKundun','worldBoxRewards',sharedDropAction,monsterDropLevelAction,eventRewardRollsAction,consumerDropChanceAction].includes(action);
export const worldAuthoringSection=action=>Object.hasOwn(authoredActions,action)?authoredActions[action]:null;
export const worldAuthoringKey=(state,form)=>JSON.stringify([state.access?.configurationId,state.mapDefinitionId,form]);

export function worldSpawnSections(rows){
 const monsters=[],npcs=[],objects=[];
 for(const group of groupMapSpawns(rows)){
  const section=group.kind==='Monster'?monsters:['PassiveNpc','Guard'].includes(group.kind)?npcs:objects;
  section.push(group);
 }
 return [{title:'Monsters',groups:monsters},{title:'NPCs',groups:npcs},{title:'Objetos y otras entidades',groups:objects}].filter(section=>section.groups.length);
}
export function worldDropExplainTarget(group){
 if(!['Monster','Destructible'].includes(group.kind)||!mapGuid(group.key)||!Number.isInteger(group.number)||group.number<0||group.number>32767)return null;
 return {id:group.key,number:group.number,name:group.name};
}
export function worldDropExplainStatus(data,state,target,offset){
 const result=worldReadStatus(data,{...state,section:'drops',dropSource:'all'});
 if(!result.ready)return result;
 const identities={monster:target.id,map:state.mapDefinitionId};
 const valid=data.worldSchemaVersion===2&&data.configurationId===state.access?.configurationId&&data.monsterDefinitionId===target.id&&data.monsterNumber===target.number&&data.offset===offset&&data.limit===WORLD_PAGE_SIZE
  &&data.selection?.defaultGeneratorProjectionOnly===true&&data.selection.finalProbabilityCalculated===false&&data.selection.registryIsRuntimeSource===false
  &&data.items.every(row=>Array.isArray(row.sources)&&row.sources.length>0&&row.sources.length<=2&&new Set(row.sources.map(source=>source?.kind)).size===row.sources.length
   &&row.sources.every(source=>source?.id&&Object.hasOwn(identities,source.kind)&&identities[source.kind]===source.id&&Number.isInteger(source.occurrences)&&source.occurrences>0));
 return {ready:valid,message:valid?'':'La lectura de Drops no confirma el Monster, el mapa o sus fuentes. Actualiza Mundo.'};
}
/** A navigation suggestion only; the Shops controller must reread all identities before opening. */
export function worldShopEditorHref(state,row){
 const configurationId=state.access?.configurationId;
 if(!worldReadStatus(state.data,state).ready||state.section!=='shops'||!mapGuid(configurationId)||state.data.configurationId!==configurationId||!mapGuid(row?.id)||!mapGuid(row?.storageId))return null;
 const query=new URLSearchParams({configurationId,merchantId:row.id,storageId:row.storageId});
 if(state.mapScope==='map'&&mapGuid(state.mapDefinitionId)&&state.maps?.configurationId===configurationId&&state.maps.items?.some(map=>map.id===state.mapDefinitionId))query.set('mapDefinitionId',state.mapDefinitionId);
 else if(state.mapScope==='registry')query.set('mapScope','all');
 else return null;
 return '/studio/shops/?'+query;
}
const id=v=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
export function worldReadStatus(data,{section,mapNumber,mapDefinitionId,maps,access,npcNumber,kundunVariant,boxKind,offset,eventServerId,dropSource='all'}={}){
 if(!data||!id(data.configurationId))return {ready:false,message:'Falta la identidad de la configuración. Actualiza Mundo.'};
 if(section==='kundun')return kundunReadStatus(data,kundunVariant);
 if(section==='boxes')return boxReadStatus(data,boxKind,access?.configurationId);
 if(section==='events'){
  try{verifyEventDirectory(data,{configurationId:access?.configurationId,serverId:eventServerId});return {ready:true};}
  catch(error){return {ready:false,message:error.message};}
 }
 if(section==='monsters'){
  try{verifyMonsterDirectory(data,{configurationId:access?.configurationId,offset,limit:WORLD_PAGE_SIZE});return {ready:true};}
  catch(error){return {ready:false,message:error.message};}
 }
 if(section==='warps'){
  const configurationId=access?.configurationId??data.configurationId;
  const scope=mapScopeStatus(data,{configurationId,mapDefinitionId,catalogFingerprint:maps?.catalogFingerprint});
  if(!scope.ready)return scope;
  try{verifyWarpsRead(data,{configurationId,mapDefinitionId,offset:data.offset,limit:data.limit});return scope;}
  catch(error){return {ready:false,message:error.message};}
 }
 if(section==='rates'){
  const servers=data.servers,money=data.moneyAmount,valid=Number.isFinite(data.experienceRate)&&Number.isFinite(data.masterExperienceRate)&&Array.isArray(servers)&&servers.length<=100&&servers.every(s=>id(s?.id)&&Number.isInteger(s.serverId)&&Number.isFinite(s.experienceRate))&&new Set(servers.map(s=>s.id)).size===servers.length&&new Set(servers.map(s=>s.serverId)).size===servers.length&&Array.isArray(money)&&money.length<=100&&money.every(m=>id(m?.id)&&Number.isFinite(m.value))&&new Set(money.map(m=>m.id)).size===money.length;
  return {ready:!!valid,message:valid?'Rates de configuración guardada; se muestran hasta 100 servidores. El valor cargado requiere comprobación.':'La lectura de rates o sus identidades está incompleta. Actualiza Mundo.'};
 }
 if(section==='drops'&&(data.dropSource??'all')!==dropSource)return {ready:false,message:'OpenMU no confirmó el filtro de usos de Drops.'};
 if(!Array.isArray(data.items)||data.items.length>100||!Number.isInteger(data.total)||data.total<0||!Number.isInteger(data.offset)||data.offset<0||!Number.isInteger(data.limit)||data.limit<1||data.limit>100||data.items.length>data.limit||data.offset+data.items.length>data.total)return {ready:false,message:'La página está incompleta o excede el límite de 100 entradas.'};
 if(data.items.some(i=>!id(i?.id))||new Set(data.items.map(i=>i.id)).size!==data.items.length)return {ready:false,message:'La lectura no tiene identidades únicas. Actualiza.'};
 if(mapDefinitionId&&['spawns','drops','gates'].includes(section)||mapDefinitionId&&section==='shops'&&npcNumber===null){const scope=mapScopeStatus(data,{configurationId:access?.configurationId??data.configurationId,mapDefinitionId,catalogFingerprint:maps?.catalogFingerprint});if(!scope.ready)return scope;}
 if(['spawns','gates'].includes(section)&&!mapDefinitionId||section==='shops'&&npcNumber!==null&&data.npcNumber!==npcNumber)return {ready:false,message:'La respuesta no corresponde al mapa o NPC seleccionado.'};
 return {ready:true,message:'Configuración guardada. Los cambios requieren revisión y un reinicio controlado del canal.'};
}
export function worldRequest(state,action,values){
 const status=worldReadStatus(state.data,state);if(!status.ready)throw new Error(status.message);
 if(state.loading)throw new Error('Espera a que termine la consulta.');
 if(action==='worldBoxRewards'&&(state.section!=='boxes'||!validBoxKind(values.boxKind)||values.boxKind!==state.boxKind||values.boxId!==state.data.boxId))throw Error('Vuelve a elegir la caja antes de revisar.');
 if((worldAuthoringAction(action)||action==='worldDropConditions')&&(state.section!==(worldAuthoringSection(action)??'drops')||state.mapScope!=='map'||!mapGuid(state.mapDefinitionId)||values.mapDefinitionId!==state.mapDefinitionId||state.access?.configurationId!==state.data.configurationId))throw new Error('El cambio requiere el mapa y la configuración consultados.');
 if([sharedDropAction,monsterDropLevelAction,eventRewardRollsAction,consumerDropChanceAction].includes(action)&&(state.section!=='drops'||state.dropImpact?.data?.revision!==values.impactRevision
    ||state.dropImpact?.scope.groupId!==values.groupId||state.dropImpact?.scope.configurationId!==state.data.configurationId))throw new Error('Vuelve a abrir el alcance guardado de esta regla.');
 if(consumerDropAction(action)&&consumerDropOwner(state.dropImpact?.data)?.ownerId!==values.ownerId)throw new Error('El propietario del Drop cambió. Vuelve a consultar.');
 if(action===monsterDropLevelAction&&monsterDropOwner(state.dropImpact?.data)!==values.monsterDefinitionId)throw new Error('El Monster del Drop cambió. Vuelve a consultar.');
 if(action==='worldWarp'&&(state.section!=='warps'||state.mapScope!=='map'||values.mapDefinitionId!==state.mapDefinitionId||state.access?.configurationId!==state.data.configurationId))throw new Error('El Warp requiere el mapa y la configuración consultados.');
 return {...values,action,configurationId:state.data.configurationId};
}
export function worldTarget(body){
 if(gameDataAction(body.action))return typeof body.targetId==='string'?body.targetId.toLowerCase():body.targetId;
 if(body.action==='worldRate')return body.serverId==null?'global':String(body.serverId);
 if(['worldDrop','worldDropConditions','worldKundun','worldBoxRewards',sharedDropAction,monsterDropLevelAction,eventRewardRollsAction,consumerDropChanceAction].includes(body.action))return body.groupId;
 if(body.action==='worldSpawn')return body.spawnId;
 if(body.action==='worldWarp')return body.warpId;
 if(body.action==='worldRespawn')return String(body.monsterNumber);
 if(body.action==='worldShop')return body.itemId;
 if(body.action==='worldShopPrice')return body.priceId;
 if(body.action==='worldSpawnCreate'||body.action==='worldSpawnRemove')return body.spawnId;
 if(body.action==='worldGateCreate'||body.action==='worldGateRemove')return body.enterGateId;
 if(body.action==='worldDropCreate')return body.groupId;
 throw new Error('Acción no disponible.');
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const integerIn=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
const exactKeys=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&same(Object.keys(value).sort(),[...keys].sort());
const rectangleKeys=['x1','y1','x2','y2'];
const rectangle=(value,ordered=true)=>exactKeys(value,rectangleKeys)&&rectangleKeys.every(key=>integerIn(value[key],0,255))&&(!ordered||value.x1<=value.x2&&value.y1<=value.y2);
const sameFields=(a,b,keys)=>keys.every(key=>a[key]===b[key]);
const spawnKeys=['id','monsterDefinitionId',...rectangleKeys,'quantity','direction','spawnTrigger','waveNumber','maximumHealthOverride'];
const gateKeys=['id','exitGateId','mapDefinitionId','targetMapDefinitionId','number','levelRequirement','source','target','direction'];
const dropKeys=['id','mapDefinitionId','monsterDefinitionId','description','chance','itemIds'];
const direction=value=>integerIn(value,0,8);
const itemIds=value=>Array.isArray(value)&&value.length>=1&&value.length<=25&&value.every(mapGuid)&&new Set(value).size===value.length;
export const validWorldDropDescription=value=>typeof value==='string'&&value.length>=1&&value.length<=100&&value===value.trim()&&!/[|\p{Cc}]/u.test(value);

export const dropConditionKeys=['minimumMonsterLevel','maximumMonsterLevel','monsterDefinitionId','itemLevel'];
export const dropConditionFingerprint=value=>typeof value==='string'&&/^[A-F0-9]{64}$/.test(value);
const nullableByte=value=>value===null||integerIn(value,0,255);
const dropConditionValues=value=>nullableByte(value.minimumMonsterLevel)&&nullableByte(value.maximumMonsterLevel)&&nullableByte(value.itemLevel)
 &&(value.monsterDefinitionId===null||mapGuid(value.monsterDefinitionId));
export const validDropConditions=value=>exactKeys(value,dropConditionKeys)&&dropConditionValues(value)
 &&(value.minimumMonsterLevel===null||value.maximumMonsterLevel===null||value.minimumMonsterLevel<=value.maximumMonsterLevel);
export const dropConditionSnapshot=(value,{mapDefinitionId,groupId})=>
 exactKeys(value,['id','mapDefinitionId','eligibleMonsters','scopeFingerprint','stateFingerprint',...dropConditionKeys])
 &&mapGuid(groupId)&&mapGuid(mapDefinitionId)&&value.id===groupId&&value.mapDefinitionId===mapDefinitionId
 &&dropConditionValues(value)&&integerIn(value.eligibleMonsters,0,100)&&dropConditionFingerprint(value.scopeFingerprint)&&dropConditionFingerprint(value.stateFingerprint);

export function verifyDropConditionsRead(result,{configurationId,mapDefinitionId,groupId}){
 const rows=result?.monsters;
 if(result?.configurationId!==configurationId||result.mapDefinitionId!==mapDefinitionId||result.action!=='worldDropConditions'
 ||result.targetId!==groupId||result.identitySchemaVersion!==1||result.identityResolution!=='guid'||!dropConditionSnapshot(result.state,{mapDefinitionId,groupId})
 ||!integerIn(result.maximumItemLevel,0,255)||!(result.currentMonsterName===null||typeof result.currentMonsterName==='string')
 ||!Array.isArray(rows)||rows.length>100||new Set(rows.map(row=>row?.id)).size!==rows.length
 ||rows.some(row=>!mapGuid(row?.id)||!integerIn(row.number,0,32767)||typeof row.name!=='string'||!Number.isFinite(row.level))
 ||result.state.eligibleMonsters>rows.length)throw new Error('OpenMU no confirmó las condiciones de este Drop y su mapa.');
 return result;
}

export function kundunSnapshot(value,body){
 return exactKeys(value,['boxId','variant','sourceItemLevel','groupId','contextFingerprint','eligibilityFingerprint','itemIds'])
  &&mapGuid(value.boxId)&&mapGuid(value.groupId)&&value.boxId===body.boxId&&value.groupId===body.groupId
  &&integerIn(value.variant,1,5)&&value.variant===body.variant&&value.sourceItemLevel===value.variant+7
  &&[value.contextFingerprint,value.eligibilityFingerprint].every(fingerprint=>typeof fingerprint==='string'&&/^[a-f0-9]{64}$/i.test(fingerprint))
  &&Array.isArray(value.itemIds)&&value.itemIds.length<=100&&value.itemIds.every(mapGuid)&&new Set(value.itemIds).size===value.itemIds.length;
}
function verifyKundunPreview({before,after},body){
 const {addItemId,removeItemId}=body;
 if(!kundunSnapshot(before,body)||!kundunSnapshot(after,body)||before.contextFingerprint!==after.contextFingerprint
  ||(!addItemId&&!removeItemId)||addItemId!=null&&(!mapGuid(addItemId)||before.itemIds.includes(addItemId))
  ||removeItemId!=null&&(!mapGuid(removeItemId)||!before.itemIds.includes(removeItemId)))throw new Error('La revisión no confirma la caja, la regla y los Items elegidos.');
 const expected=before.itemIds.filter(id=>id!==removeItemId).concat(addItemId?[addItemId]:[]).sort();
 if(!expected.length||!same(expected,[...after.itemIds].sort()))throw new Error('Los Items revisados no coinciden con la modificación de esta caja.');
 return true;
}
export function kundunReadStatus(data,variant){
 const rules=data?.rules;
 const ids=rules?.map?.(row=>row?.id);
 const ready=mapGuid(data?.configurationId)&&mapGuid(data.boxId)&&integerIn(variant,1,5)&&data.variant===variant&&data.sourceItemLevel===variant+7
  &&typeof data.isActive==='boolean'&&Array.isArray(rules)&&rules.length<=12&&ids.every(mapGuid)&&new Set(ids).size===ids.length
  &&rules.every(row=>typeof row?.itemType==='string'&&typeof row.description==='string'&&Number.isFinite(row.chance)
   &&Number.isInteger(row.itemsTotal)&&row.itemsTotal>=0&&Array.isArray(row.items)&&row.items.length===Math.min(row.itemsTotal,100)
   &&row.items.every(item=>mapGuid(item?.id)&&typeof item.name==='string'&&typeof item.eligible==='boolean')
   &&new Set(row.items.map(item=>item.id)).size===row.items.length);
 return {ready:!!ready,message:ready?'Reglas guardadas de Box of Kundun.':'Falta la lectura completa de la variante elegida. Actualiza.'};
}
function verifyAuthoredWorldPreview(result,body){
 const {before,after}=result;
 const remove=body.action.endsWith('Remove');
 if(!mapGuid(result.targetId)||remove&&after!==null||!remove&&before!==null)throw new Error('La revisión no acredita la creación o retirada solicitada.');
 const row=remove?before:after;
 let matches;
 if(body.action==='worldSpawnCreate'||body.action==='worldSpawnRemove'){
  matches=exactKeys(row,spawnKeys)&&row.id===body.spawnId&&mapGuid(row.monsterDefinitionId)&&rectangle(Object.fromEntries(rectangleKeys.map(key=>[key,row[key]])),!remove)&&integerIn(row.quantity,remove?-32768:1,remove?32767:100)&&direction(row.direction)&&row.spawnTrigger===0&&row.waveNumber===0&&(row.maximumHealthOverride===null||integerIn(row.maximumHealthOverride,-2147483648,2147483647));
  if(matches&&!remove)matches=row.direction===0&&row.maximumHealthOverride===null&&sameFields(row,body,['monsterDefinitionId',...rectangleKeys,'quantity']);
 }else if(body.action==='worldGateCreate'||body.action==='worldGateRemove'){
  matches=exactKeys(row,gateKeys)&&row.id===body.enterGateId&&mapGuid(row.exitGateId)&&row.id!==row.exitGateId&&mapGuid(row.targetMapDefinitionId)&&sameFields(row,body,['exitGateId','mapDefinitionId','targetMapDefinitionId'])&&integerIn(row.number,remove?-32768:1,32767)&&integerIn(row.levelRequirement,remove?-32768:0,32767)&&rectangle(row.source,!remove)&&rectangle(row.target,!remove)&&direction(row.direction);
  if(matches&&!remove)matches=row.direction===0&&sameFields(row,body,['number','levelRequirement'])&&rectangle(body.source)&&rectangle(body.target)&&sameFields(row.source,body.source,rectangleKeys)&&sameFields(row.target,body.target,rectangleKeys);
 }else{
  const mapIds=result.dependencies?.mapIds;
  const scope=Array.isArray(mapIds)&&mapIds.includes(body.mapDefinitionId)&&mapIds.every(mapGuid)&&new Set(mapIds).size===mapIds.length&&(body.monsterDefinitionId!=null||mapIds.length===1);
  matches=scope&&exactKeys(row,dropKeys)&&row.id===body.groupId&&sameFields(row,body,['mapDefinitionId','description','chance'])&&validWorldDropDescription(row.description)&&Number.isFinite(row.chance)&&row.chance>0&&row.chance<=1&&row.monsterDefinitionId===(body.monsterDefinitionId??null)&&(row.monsterDefinitionId===null||mapGuid(row.monsterDefinitionId))&&itemIds(row.itemIds)&&itemIds(body.itemIds)&&same([...row.itemIds].sort(),[...body.itemIds].sort());
 }
 if(!matches)throw new Error('La revisión no coincide con la identidad o los valores solicitados.');
 return true;
}
export function verifyWorldPreview(result,body){
 if(!result||result.configurationId!==body.configurationId||result.action!==body.action||result.targetId!==worldTarget(body)||result.restartRequired!==(body.action!==sharedDropAction)||(body.action===sharedDropAction&&result.channelReloadRequired!==true)||result.loadedValuesVerified!==false||result.before===undefined||result.after===undefined)throw new Error('La revisión no coincide con la configuración, acción y destino elegidos.');
 if(worldMapAction(body.action)&&(!mapGuid(body.mapDefinitionId)||result.mapDefinitionId!==body.mapDefinitionId||result.identitySchemaVersion!==1))throw new Error('La revisión no confirma el mapa exacto del cambio.');
 if(worldAuthoringAction(body.action))return verifyAuthoredWorldPreview(result,body);
 if(gameDataAction(body.action))return verifyGameDataPreview(result,body);
 if(body.action==='worldKundun')return verifyKundunPreview(result,body);
 if(body.action==='worldBoxRewards')return verifyBoxPreview(result,body);
 if(body.action==='worldWarp')return verifyWarpPreview(result.before,result.after,body);
 if(body.action===consumerDropChanceAction)return verifyConsumerDropChancePreview(result,body);
 if(body.action===eventRewardRollsAction)return verifyEventRewardRollsPreview(result,body);
 if(body.action===monsterDropLevelAction)return verifyMonsterDropLevelPreview(result,body);
 if(body.action===sharedDropAction)return verifySharedDropPreview(result,body);
 if(body.action==='worldDropConditions'){
  const {before,after}=result;
  if(!validDropConditions(body.conditions)||!dropConditionSnapshot(before,body)||!dropConditionSnapshot(after,body)
   ||before.stateFingerprint!==body.expectedStateFingerprint||before.scopeFingerprint!==after.scopeFingerprint
   ||before.stateFingerprint===after.stateFingerprint||sameFields(before,after,dropConditionKeys)
   ||!sameFields(after,body.conditions,dropConditionKeys))throw new Error('La revisión no confirma los valores de este Drop.');
  return true;
 }
 const before=result.before,after=result.after,expected=body.action==='worldRate'?body.rate==='money'?body.value:{[body.rate==='experience'?'ExperienceRate':'MasterExperienceRate']:body.value}:body.action==='worldDrop'?{Chance:body.chance}:body.action==='worldSpawn'?{X1:body.x1,Y1:body.y1,X2:body.x2,Y2:body.y2,Quantity:body.quantity}:body.action==='worldShop'?{Level:body.level,Durability:body.quantity??before.Durability}:body.action==='worldShopPrice'?{Price:body.price}:null;
 const keys=body.action==='worldRespawn'?['RespawnDelay']:typeof expected==='object'?Object.keys(expected).concat(body.action==='worldDrop'&&(body.addItemId||body.removeItemId)?['PossibleItems']:[]):null;
 if(keys){for(const data of [before,after])if(!data||typeof data!=='object'||Array.isArray(data)||!same(Object.keys(data).sort(),[...keys].sort()))throw new Error('La revisión incluye campos ajenos o carece de campos completos.');}
 else if(typeof before!=='number'||!Number.isFinite(before)||typeof after!=='number'||!Number.isFinite(after))throw new Error('El rate revisado no es válido.');
 if(expected!==null){if(typeof expected==='number'){if(after!==expected)throw new Error('El rate revisado no coincide.');}else for(const [key,value]of Object.entries(expected))if(!same(after?.[key],value))throw new Error('Los valores revisados no coinciden con el formulario.');}
 if(body.action==='worldRespawn'){
  const match=typeof after?.RespawnDelay==='string'&&after.RespawnDelay.match(/^(?:(\d+)\.)?(\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?$/);
  if(!match||Math.abs((Number(match[1]??0)*86400+Number(match[2])*3600+Number(match[3])*60+Number(match[4])+Number('0.'+(match[5]??0)))-body.seconds)>1e-6)throw new Error('El intervalo revisado no coincide.');
 }
 if(body.action==='worldDrop'&&(body.addItemId||body.removeItemId)){
  const refs=after?.PossibleItems,old=before?.PossibleItems;if(!Array.isArray(refs)||!Array.isArray(old)||refs.length>100||old.length>100||[...refs,...old].some(r=>!r||typeof r!=='object'||Object.keys(r).length!==1||!id(r.$ref))||new Set(refs.map(r=>r.$ref)).size!==refs.length||new Set(old.map(r=>r.$ref)).size!==old.length)throw new Error('Faltan las referencias completas del grupo.');
  const expectedIds=[...new Set(old.map(r=>r?.$ref).filter(i=>i!==body.removeItemId).concat(body.addItemId?[body.addItemId]:[]))].sort();
  if(!same(refs.map(r=>r?.$ref).sort(),expectedIds))throw new Error('Los Items del grupo no coinciden con el cambio solicitado.');
 }
 return true;
}
export const worldDraftKey=(state,id)=>JSON.stringify([state.data?.configurationId,state.section,['spawns','drops','shops','gates','warps'].includes(state.section)?state.mapDefinitionId??state.mapScope:null,state.section==='shops'?state.npcNumber:null,id]);
export function worldDraftBase(state,key){
 const data=state.data;if(state.section==='rates'){
  if(key==='global-exp')return data?.experienceRate;
  if(key==='global-master')return data?.masterExperienceRate;
  if(key==='global-money')return data?.moneyAmount?.[0];
  return data?.servers?.find(s=>'server-'+s.serverId===key);
 }
 return data?.items?.find(i=>i.id===key)??data?.items?.flatMap(i=>i.fixedPrices??[]).find(p=>p.id===key);
}
export function reconcileWorldDrafts(state){
 const keys=state.section==='rates'?['global-exp','global-master','global-money',...(state.data?.servers??[]).map(s=>'server-'+s.serverId)]:(state.data?.items??[]).flatMap(i=>[i.id,...(i.fixedPrices??[]).map(p=>p.id)]);
 state.draftBases??={};
 for(const key of keys){const owner=worldDraftKey(state,key);if(Object.hasOwn(state.draftBases,owner)&&state.draftBases[owner]!==JSON.stringify(worldDraftBase(state,key))){delete state.drafts[owner];delete state.draftBases[owner];}}
}
export function worldPageQuery(state){
 if(state.section==='events')return new URLSearchParams({configurationId:state.access.configurationId,serverId:String(state.eventServerId)});
 const p=new URLSearchParams({offset:String(state.offset),limit:String(WORLD_PAGE_SIZE)});if(state.section==='drops'&&state.dropSource&&state.dropSource!=='all')p.set('dropSource',state.dropSource);if(state.section!=='gates')p.set('q',state.query);if(state.section==='kundun')p.set('variant',String(state.kundunVariant));if(state.access?.configurationId)p.set('configurationId',state.access.configurationId);if(state.mapDefinitionId&&['spawns','drops','shops','gates','warps'].includes(state.section))p.set('mapDefinitionId',state.mapDefinitionId);if(state.section==='shops'&&state.npcNumber!==null){p.delete('mapDefinitionId');p.set('npcNumber',String(state.npcNumber));}return p;}
