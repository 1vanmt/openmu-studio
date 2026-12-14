import {consumerDropAction,consumerDropChanceAction,eventRewardRollsAction,validConsumerDropChance,validEventRewardRolls,verifyConsumerDropChanceRead} from './public/studio/world-consumer-drop-chance.js';
import {verifySpawnTerrain} from './public/studio/world-spawn-terrain.js';
import {sharedDropAction,verifySharedDropRead} from './public/studio/world-shared-drop-conditions.js';
import {monsterDropLevelAction,validMonsterDropLevel,verifyMonsterDropLevelRead} from './public/studio/world-monster-drop-level.js';
import {verifyDropImpact} from './public/studio/world-drop-impact.js';
import {WORLD_DROP_SOURCES,dropConditionFingerprint,dropConditionKeys,kundunSnapshot,validDropConditions,validWorldDropDescription,verifyDropConditionsRead,verifyWorldPreview} from './public/studio/world-model.js';
import {boxKinds,boxCatalog,boxReadStatus,boxSnapshot,validBoxKind,verifyBoxRequest} from './public/studio/world-boxes.js';
import {verifyWarpsRead} from './public/studio/world-warps.js';
import {verifyMonsterDirectory} from './public/studio/world-monsters.js';
import {verifyEventDirectory} from './public/studio/world-events.js';
import {gameDataAction,gameDataGuid,gameDataKinds,gameDataRequest,gameDataTitles,verifyGameDataRead} from './public/studio/game-data-model.js';
/** Fixed, task-specific boundary. The caller supplies the authenticated AdminPanel transport. */
export type WorldInvoker = (operation:string,args:Record<string,unknown>)=>Promise<any>;
const guid=(value:unknown)=>{if(typeof value!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value))throw new Error('Selecciona una entrada válida y actualiza sus datos.');return value;};
const number=(value:unknown,min:number,max:number,whole=false)=>{if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||whole&&!Number.isInteger(value))throw new Error(`Introduce un número ${whole?'entero ':''}entre ${min} y ${max}.`);return value;};
const exact=(body:any,keys:string[])=>{if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['action','configurationId',...keys].includes(k)))throw new Error('El formulario contiene campos no permitidos.');};
const page=(query:URLSearchParams)=>({offset:number(Number(query.get('offset')??0),0,100000,true),limit:number(Number(query.get('limit')??25),1,100,true)});
async function canonicalMapRead(invoke:WorldInvoker,tool:string,args:Record<string,unknown>,stateOnly=false){
 const result=await invoke(tool,args);
 if(!result||result.configurationId!==args.configurationId||result.mapDefinitionId!==args.mapDefinitionId||result.identitySchemaVersion!==1||!stateOnly&&result.identityResolution!=='guid')throw new Error('OpenMU no confirma el mapa elegido. Actualiza antes de continuar; no se usará el número como reemplazo.');
 return result;
}
export const worldStructureActions=new Set(['worldSpawnCreate','worldSpawnRemove','worldGateCreate','worldGateRemove','worldDropCreate']);
export const worldMapActions=new Set(['worldSpawn','worldDropConditions','worldWarp',...worldStructureActions]);
export const worldActions=new Set([...Object.keys(gameDataKinds),'worldRate','worldDrop','worldRespawn','worldShop','worldShopPrice','worldKundun','worldBoxRewards',sharedDropAction,monsterDropLevelAction,eventRewardRollsAction,consumerDropChanceAction,...worldMapActions]);
function boxKind(value:unknown){
 if(typeof value!=='string'||!validBoxKind(value))throw Error('Elige una variante de caja disponible.');
 return value as keyof typeof boxKinds;
}
function exactBoxQuery(query:URLSearchParams,allowed:string[]){
 if([...query.keys()].some(key=>!allowed.includes(key)||query.getAll(key).length!==1))throw Error('La consulta contiene campos de caja no permitidos.');
}
function bounds(value:any){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==4)throw new Error('Selecciona los cuatro límites del rectángulo.');
 const x1=number(value.x1,0,255,true),y1=number(value.y1,0,255,true),x2=number(value.x2,0,255,true),y2=number(value.y2,0,255,true);
 if(x1>x2||y1>y2)throw new Error('Ordena las coordenadas del rectángulo.');
 return {x1,y1,x2,y2};
}
export function prepareWorld(body:any){
 let tool:string,args:Record<string,unknown>,title:string,target:string;
 if(gameDataAction(body?.action)){
  const request=gameDataRequest(body),kind=gameDataKinds[request.action as keyof typeof gameDataKinds];
  return {tool:'game_data_'+kind+'_change',args:{configurationId:request.configurationId,targetId:request.targetId,expectedStateFingerprint:request.expectedStateFingerprint,values:request.values},
   title:gameDataTitles[request.action as keyof typeof gameDataTitles][0]+' · '+request.targetId,target:request.targetId,scope:'world' as const};
 }
 if(worldStructureActions.has(body?.action)){
  const mapDefinitionId=guid(body.mapDefinitionId),remove=body.action.endsWith('Remove');
  if(body.action==='worldSpawnCreate'||body.action==='worldSpawnRemove'){
   exact(body,['mapDefinitionId','spawnId',...(remove?[]:['monsterDefinitionId','x1','y1','x2','y2','quantity'])]);
   target=guid(body.spawnId);tool='spawns_structure';title=remove?'Retirar Spawn':'Crear Spawn';
   args={mapDefinitionId,spawnId:target,remove,...(remove?{}:{monsterDefinitionId:guid(body.monsterDefinitionId),...bounds({x1:body.x1,y1:body.y1,x2:body.x2,y2:body.y2}),quantity:number(body.quantity,1,100,true)})};
  }else if(body.action==='worldGateCreate'||body.action==='worldGateRemove'){
   exact(body,['mapDefinitionId','targetMapDefinitionId','enterGateId','exitGateId',...(remove?[]:['number','levelRequirement','source','target'])]);
   target=guid(body.enterGateId);tool='gates_update';title=remove?'Retirar Gate':'Crear Gate';
   args={mapDefinitionId,targetMapDefinitionId:guid(body.targetMapDefinitionId),enterGateId:target,exitGateId:guid(body.exitGateId),remove,...(remove?{}:{number:number(body.number,1,32767,true),levelRequirement:number(body.levelRequirement,0,32767,true),source:bounds(body.source),target:bounds(body.target)})};
  }else{
   exact(body,['mapDefinitionId','monsterDefinitionId','groupId','description','chance','itemIds']);
   if(!validWorldDropDescription(body.description)||!Array.isArray(body.itemIds)||!body.itemIds.length||body.itemIds.length>25)throw new Error('Introduce una descripción y selecciona los Items del Drop.');
   if(body.chance===0)throw new Error('El Drop requiere un nombre válido y una probabilidad mayor que cero.');
   const itemIds=body.itemIds.map(guid);
   if(new Set(itemIds.map((id:string)=>id.toLowerCase())).size!==itemIds.length)throw new Error('El mismo Item está seleccionado dos veces.');
   target=guid(body.groupId);tool='drops_create';title='Crear regla de Drop';
   args={mapDefinitionId,groupId:target,monsterDefinitionId:body.monsterDefinitionId==null?null:guid(body.monsterDefinitionId),description:body.description,chance:number(body.chance,0,1),itemIds};
  }
 }else if(body?.action===sharedDropAction){
  exact(body,['groupId','impactRevision','expectedStateFingerprint','conditions']);
  if(!validDropConditions(body.conditions)||!dropConditionFingerprint(body.impactRevision)||!dropConditionFingerprint(body.expectedStateFingerprint))throw new Error('Actualiza el alcance guardado y ordena los Levels.');
  target=guid(body.groupId);tool='drops_shared_conditions_update';title='Condiciones del Drop compartido';
  args={groupId:target,impactRevision:body.impactRevision,expectedStateFingerprint:body.expectedStateFingerprint,conditions:body.conditions};
 }else if(body?.action===eventRewardRollsAction){
  exact(body,['groupId','ownerId','bindingId','impactRevision','expectedStateFingerprint','rewardRolls']);
  if(!validEventRewardRolls(body.rewardRolls)||!dropConditionFingerprint(body.impactRevision)||!dropConditionFingerprint(body.expectedStateFingerprint))throw new Error('Actualiza la recompensa y el número de intentos del evento.');
  target=guid(body.groupId);tool='event_reward_rolls_update';title='Intentos de recompensa del evento';
  args={groupId:target,ownerId:guid(body.ownerId),bindingId:guid(body.bindingId),impactRevision:body.impactRevision,expectedStateFingerprint:body.expectedStateFingerprint,rewardRolls:body.rewardRolls};
 }else if(body?.action===consumerDropChanceAction){
  exact(body,['groupId','ownerId','bindingId','impactRevision','expectedStateFingerprint','chance']);
  if(!validConsumerDropChance(body.chance)||!dropConditionFingerprint(body.impactRevision)||!dropConditionFingerprint(body.expectedStateFingerprint))throw new Error('Actualiza el propietario y la probabilidad de este Drop.');
  target=guid(body.groupId);tool='drops_consumer_chance_update';title='Probabilidad de Drop de Quest o evento';
  args={groupId:target,ownerId:guid(body.ownerId),bindingId:guid(body.bindingId),impactRevision:body.impactRevision,expectedStateFingerprint:body.expectedStateFingerprint,chance:body.chance};
 }else if(body?.action===monsterDropLevelAction){
  exact(body,['groupId','monsterDefinitionId','impactRevision','expectedStateFingerprint','itemLevel']);
  if(!validMonsterDropLevel(body.itemLevel)||!dropConditionFingerprint(body.impactRevision)||!dropConditionFingerprint(body.expectedStateFingerprint))throw new Error('Actualiza el alcance y el Item Level de este Monster Drop.');
  target=guid(body.groupId);tool='drops_monster_level_update';title='Item Level del Drop del Monster';
  args={groupId:target,monsterDefinitionId:guid(body.monsterDefinitionId),impactRevision:body.impactRevision,expectedStateFingerprint:body.expectedStateFingerprint,itemLevel:body.itemLevel};
 }else if(body?.action==='worldDropConditions'){
  exact(body,['mapDefinitionId','groupId','expectedStateFingerprint','conditions']);
  if(!validDropConditions(body.conditions)||!dropConditionFingerprint(body.expectedStateFingerprint))throw new Error('Ordena los Levels del Monster y carga el estado actual del Drop.');
  target=guid(body.groupId);tool='drops_conditions_update';title='Condiciones del Drop';
  args={mapDefinitionId:guid(body.mapDefinitionId),groupId:target,expectedStateFingerprint:body.expectedStateFingerprint,
   conditions:Object.fromEntries(dropConditionKeys.map(key=>[key,body.conditions[key]]))};
 }else if(body?.action==='worldBoxRewards'){
  exact(body,['boxId','boxKind','groupId','addItemId','removeItemId']);
  const kind=boxKind(body.boxKind),boxId=guid(body.boxId),groupId=guid(body.groupId);
  args={boxId,boxKind:kind,groupId,addItemId:body.addItemId??null,removeItemId:body.removeItemId??null};
  verifyBoxRequest({...args,configurationId:body.configurationId});
  target=groupId;tool='boxes_update';title=boxKinds[kind].name;
 }else if(body?.action==='worldWarp'){
  exact(body,['mapDefinitionId','warpId','expectedStateFingerprint','levelRequirement','zen']);
  if(!dropConditionFingerprint(body.expectedStateFingerprint))throw new Error('Actualiza los valores guardados del Warp.');
  target=guid(body.warpId);tool='warps_update';title='Requisitos del Warp';
  args={mapDefinitionId:guid(body.mapDefinitionId),warpId:target,expectedStateFingerprint:body.expectedStateFingerprint,
   levelRequirement:number(body.levelRequirement,0,32767,true),zen:number(body.zen,0,2147483647,true)};
 }else if(body?.action==='worldKundun'){
  exact(body,['boxId','variant','groupId','addItemId','removeItemId']);
  target=guid(body.groupId);tool='kundun_update';
  const variant=number(body.variant,1,5,true),boxId=guid(body.boxId),addItemId=body.addItemId==null?null:guid(body.addItemId),removeItemId=body.removeItemId==null?null:guid(body.removeItemId);
  if(addItemId===removeItemId)throw new Error('Elige un Item para agregar, retirar o sustituir.');
  args={boxId,variant,groupId:target,addItemId,removeItemId};title='Recompensas de Box of Kundun +'+variant;
 }else if(body?.action==='worldRate'){
  exact(body,['rate','value','serverId']);if(!['experience','masterExperience','money'].includes(body.rate))throw new Error('Elige un rate disponible.');
  const serverId=body.serverId===null||body.serverId===undefined?null:number(body.serverId,0,65535,true);if(serverId!==null&&body.rate!=='experience')throw new Error('Master EXP y Zen son globales.');
  args={rate:body.rate,value:number(body.value,body.rate==='money'?0:1,1000),serverId};tool='rates_set';target=serverId===null?'global':String(serverId);title=`${serverId===null?'Configuración global':`Server ${serverId}`}: ${body.rate} ×${body.value}`;
 }else if(body?.action==='worldDrop'){
  exact(body,['groupId','chance','addItemId','removeItemId']);const groupId=guid(body.groupId),addItemId=body.addItemId==null?null:guid(body.addItemId),removeItemId=body.removeItemId==null?null:guid(body.removeItemId);if(addItemId&&addItemId===removeItemId)throw new Error('Elige agregar o retirar ese Item.');
  args={groupId,chance:number(body.chance,0,1),addItemId,removeItemId};tool='drops_update';target=groupId;title=`Drop ${groupId}: ${body.chance*100}% por grupo${addItemId?' · agregar Item':''}${removeItemId?' · retirar Item':''}`;
 }else if(body?.action==='worldSpawn'){
  exact(body,['spawnId','mapDefinitionId','mapNumber','x1','y1','x2','y2','quantity']);target=guid(body.spawnId);const coordinates=Object.fromEntries(['x1','y1','x2','y2'].map(k=>[k,number(body[k],0,255,true)]));if(coordinates.x1>coordinates.x2||coordinates.y1>coordinates.y2)throw new Error('El inicio del rectángulo debe ser menor o igual al final.');
  const mapDefinitionId=guid(body.mapDefinitionId),mapNumber=number(body.mapNumber,0,32767,true),quantity=number(body.quantity,0,32767,true);args={spawnId:target,mapDefinitionId,mapNumber,patch:JSON.stringify({X1:coordinates.x1,Y1:coordinates.y1,X2:coordinates.x2,Y2:coordinates.y2,Quantity:quantity})};tool='world_spawns_update';title=`Spawn · mapa ${mapNumber}: (${body.x1}, ${body.y1})–(${body.x2}, ${body.y2}) · cantidad ${quantity}`;
 }else if(body?.action==='worldRespawn'){
  exact(body,['monsterNumber','seconds']);const monsterNumber=number(body.monsterNumber,0,32767,true);args={monsterNumber,seconds:number(body.seconds,0,604800)};tool='respawns_update';target=String(monsterNumber);title=`Monster ${monsterNumber}: reaparición ${body.seconds} s · todas sus apariciones`;
 }else if(body?.action==='worldShop'){
  exact(body,['npcNumber','itemId','level','quantity']);const npcNumber=number(body.npcNumber,0,32767,true),itemId=guid(body.itemId);args={npcNumber,itemId,level:number(body.level,0,15,true),quantity:body.quantity==null?null:number(body.quantity,1,255,true)};tool='shops_update';target=itemId;title=`Tienda NPC ${npcNumber}: Item +${body.level}${body.quantity==null?'':` · cantidad ${body.quantity}`}`;
 }else if(body?.action==='worldShopPrice'){
  exact(body,['npcNumber','itemId','priceId','price']);args={npcNumber:number(body.npcNumber,0,32767,true),itemId:guid(body.itemId),priceId:guid(body.priceId),price:number(body.price,0,3000000000,true)};tool='shops_price_update';target=String(args.priceId);title=`Precio base compartido: ${body.price} Zen por unidad · afecta todas las referencias`;
 }else throw new Error('Acción de Mundo no disponible.');
 args.configurationId=guid(body.configurationId);
 return {tool,args,title,target,scope:'world' as const};
}
export async function readWorld(section:string,query:URLSearchParams,invoke:WorldInvoker){
 if(section==='access')return invoke('world_access',{});
 if(section==='state'){
  const action=query.get('action')??'',targetId=query.get('targetId');
  if(!worldActions.has(action))throw new Error('Acción de Mundo no disponible.');
  const args={configurationId:guid(query.get('configurationId')),action,targetId,...(worldMapActions.has(action)?{mapDefinitionId:guid(query.get('mapDefinitionId'))}:{})};
  if(action==='worldBoxRewards')exactBoxQuery(query,['configurationId','action','targetId','boxId','boxKind']);
  return readWorldState(invoke,{...args,boxId:query.get('boxId'),variant:query.get('variant'),boxKind:query.get('boxKind'),targetMapDefinitionId:query.get('targetMapDefinitionId'),exitGateId:query.get('exitGateId'),monsterDefinitionId:query.get('monsterDefinitionId')});
 }
 const paging=page(query),text=(query.get('q')??'').slice(0,60);
 if(section.startsWith('game-data/')){
  const kind=section.slice('game-data/'.length),action=Object.keys(gameDataKinds).find(key=>gameDataKinds[key as keyof typeof gameDataKinds]===kind);
  if(!action||[...query.keys()].some(key=>!['configurationId','targetId'].includes(key)||query.getAll(key).length!==1))throw Error('Elige el objeto exacto. / Choose the exact object.');
  const scope={action,configurationId:guid(query.get('configurationId')).toLowerCase(),targetId:guid(query.get('targetId')).toLowerCase()};
  return verifyGameDataRead(await invoke('game_data_'+kind,{configurationId:scope.configurationId,targetId:scope.targetId}),scope);
 }
 if(section==='game-data-lists/warps'){
  if([...query.keys()].some(key=>!['configurationId','q','offset','limit'].includes(key)||query.getAll(key).length!==1))throw Error('La consulta contiene campos no permitidos.');
  return invoke('game_data_warps',{configurationId:guid(query.get('configurationId')),text,...paging});
 }
 if(section==='game-data-lists/exit-gates'){
  if([...query.keys()].some(key=>!['configurationId','mapDefinitionId'].includes(key)||query.getAll(key).length!==1))throw Error('Elige el mapa exacto.');
  return canonicalMapRead(invoke,'game_data_exit_gates',{configurationId:guid(query.get('configurationId')),mapDefinitionId:guid(query.get('mapDefinitionId'))});
 }
 if(section==='rates')return invoke('rates_get',{});
 if(section==='events'){
  if([...query.keys()].some(key=>!['configurationId','serverId'].includes(key)||query.getAll(key).length!==1)
      ||!/^\d{1,3}$/.test(query.get('serverId')??''))throw Error('Elige un canal válido para consultar Eventos.');
  const scope={configurationId:guid(query.get('configurationId')),serverId:number(Number(query.get('serverId')),0,255,true)};
  return verifyEventDirectory(await invoke('events_read',scope),scope);
 }
 if(section==='monsters'){
  if([...query.keys()].some(key=>!['configurationId','offset','limit','q'].includes(key)||query.getAll(key).length!==1))throw Error('La consulta contiene campos del catálogo no permitidos.');
  const scope={configurationId:guid(query.get('configurationId')),...paging};
  return verifyMonsterDirectory(await invoke('world_catalog',{kind:'monster-directory',text,...scope}),scope);
 }
 if(section==='kundun')return invoke('kundun_read',{configurationId:guid(query.get('configurationId')),variant:number(Number(query.get('variant')),1,5,true)});
 if(section==='kundun/catalog')return invoke('kundun_catalog',{configurationId:guid(query.get('configurationId')),text,...paging});
 if(section==='boxes/rewards'){
  exactBoxQuery(query,['configurationId','boxKind']);
  const configurationId=guid(query.get('configurationId')),kind=boxKind(query.get('boxKind'));
  const result=await invoke('boxes_rewards',{configurationId,boxKind:kind});
  const status=boxReadStatus(result,kind,configurationId);if(!status.ready)throw Error(status.message);
  return result;
 }
 if(section==='boxes/catalog'){
  exactBoxQuery(query,['configurationId','boxId','boxKind','groupId','q','offset','limit']);
  const scope={configurationId:guid(query.get('configurationId')),boxId:guid(query.get('boxId')),boxKind:boxKind(query.get('boxKind')),groupId:guid(query.get('groupId')),...paging};
  return boxCatalog(await invoke('boxes_catalog',{...scope,text}),scope);
 }
 const configuration=query.has('configurationId')?{configurationId:guid(query.get('configurationId'))}:{};
 const mapScope=()=>({configurationId:guid(query.get('configurationId')),mapDefinitionId:guid(query.get('mapDefinitionId'))});
 if(section==='catalog'){const kind=query.get('kind')??'maps';if(!['maps','monsters','items'].includes(kind))throw new Error('Catálogo no disponible.');return invoke('world_catalog',{kind,text,...paging,...configuration});}
 if(section==='drops'){
  const dropSource=query.get('dropSource');
  const keys=['q','offset','limit','configurationId','mapDefinitionId','mapNumber','dropSource'];
  if([...query.keys()].some(key=>!keys.includes(key)||query.getAll(key).length!==1)||dropSource!==null&&!WORLD_DROP_SOURCES.includes(dropSource))throw new Error('Elige un uso guardado de Drops válido.');
  const args={text,...paging,...configuration,...(query.has('mapDefinitionId')?mapScope():{}),...(dropSource===null?{}:{dropSource})};
  const result=await (query.has('mapDefinitionId')?canonicalMapRead(invoke,'world_drops_list',args):invoke('world_drops_list',args));
  if((result?.dropSource??'all')!==(dropSource??'all'))throw new Error('OpenMU no confirmó el filtro de usos de Drops.');
  return result;
 }
 if(section==='drops/explain'){if(!query.has('monsterNumber'))throw new Error('Selecciona un Monster.');return canonicalMapRead(invoke,'drops_explain',{...mapScope(),monsterNumber:number(Number(query.get('monsterNumber')),0,32767,true),...paging});}
 if(section==='drops/impact'){
  if([...query.keys()].some(key=>!['configurationId','groupId','offset','limit'].includes(key)||query.getAll(key).length!==1))throw Error('La consulta contiene campos de alcance no permitidos.');
  const scope={configurationId:guid(query.get('configurationId')).toLowerCase(),groupId:guid(query.get('groupId')).toLowerCase(),...paging};
  return verifyDropImpact(await invoke('drops_impact',scope),scope);
 }
 if(section==='drops/shared-conditions'){
  if([...query.keys()].some(key=>!['configurationId','groupId'].includes(key)||query.getAll(key).length!==1))throw new Error('Elige la regla compartida exacta.');
  const scope={configurationId:guid(query.get('configurationId')),groupId:guid(query.get('groupId'))};
  return verifySharedDropRead(await invoke('drops_shared_conditions',scope),scope);
 }
 if(section==='drops/consumer-chance'){
  if([...query.keys()].some(key=>!['configurationId','groupId'].includes(key)||query.getAll(key).length!==1))throw new Error('Elige la regla exacta del Drop.');
  const scope={configurationId:guid(query.get('configurationId')),groupId:guid(query.get('groupId'))};
  return verifyConsumerDropChanceRead(await invoke('drops_consumer_chance',scope),scope);
 }
 if(section==='drops/monster-level'){
  if([...query.keys()].some(key=>!['configurationId','groupId','monsterDefinitionId'].includes(key)||query.getAll(key).length!==1))throw new Error('Elige la regla y el Monster exactos.');
  const scope={configurationId:guid(query.get('configurationId')),groupId:guid(query.get('groupId')),monsterDefinitionId:guid(query.get('monsterDefinitionId'))};
  return verifyMonsterDropLevelRead(await invoke('drops_monster_level',scope),scope);
 }
 if(section==='drops/conditions')return readDropConditions(invoke,{...mapScope(),groupId:guid(query.get('groupId'))});
 if(section==='gates')return canonicalMapRead(invoke,'gates_list',{...mapScope(),...paging});
 if(section==='warps'){
  const scope=mapScope();
  return verifyWarpsRead(await canonicalMapRead(invoke,'warps_list',{...scope,...paging,text}),{...scope,...paging});
 }
 if(section==='spawns/terrain'){
  const keys=['configurationId','mapDefinitionId'];
  if([...query.keys()].some(key=>!keys.includes(key)||query.getAll(key).length!==1))throw Error('Elige el mapa exacto para consultar su terreno.');
  const scope=mapScope();
  return verifySpawnTerrain(await canonicalMapRead(invoke,'spawn_terrain',scope),scope);
 }
 if(section==='spawns')return canonicalMapRead(invoke,'spawns_list',{...mapScope(),text,...paging});
 if(section==='shops'){const args={npcNumber:query.has('npcNumber')?number(Number(query.get('npcNumber')),0,32767,true):null,text,...paging,...configuration,...(query.has('mapDefinitionId')?mapScope():{})};return query.has('mapDefinitionId')?canonicalMapRead(invoke,'shops_list',args):invoke('shops_list',args);}
 throw new Error('Sección de Mundo no disponible.');
}
export function worldPreview(result:any,body?:any){
 if(!result||typeof result.confirmationToken!=='string'||!result.confirmationToken||!result.change||typeof result.change!=='object')throw new Error('OpenMU no devolvió una revisión de Mundo válida.');
 const value={before:result.change.before,after:result.change.after,configurationId:result.configurationId,action:result.action,targetId:result.targetId,...worldMapPreview(result),restartRequired:result.restartRequired,...(result.action===sharedDropAction?{channelReloadRequired:result.channelReloadRequired}:{}),loadedValuesVerified:result.loadedValuesVerified,guidance:result.action===sharedDropAction?'Usa Recargar condiciones de Drops en el canal después de guardar.':'Se modifica configuración guardada. Planifica el reinicio controlado del canal activo y verifica el resultado en juego.'};
 if(body){const target=prepareWorld(body).target;if(result.configurationId!==body.configurationId||result.action!==body.action||result.targetId!==target)throw new Error('La revisión no corresponde a la configuración y destino solicitados.');verifyWorldPreview(value,body);}
 return value;
}
/** Applied map writes are reconciled only against the reviewed canonical owner. */
export function verifyWorldApplied(result:any,review:any,args:Record<string,unknown>){
 if(!result||result.configurationId!==review.configurationId||result.action!==review.action||result.targetId!==review.targetId||result.restartRequired!==(review.action!==sharedDropAction)||(review.action===sharedDropAction&&result.channelReloadRequired!==true)||result.loadedValuesVerified!==false)throw new Error('OpenMU no confirmó el destino revisado. Consulta el estado y el Historial antes de repetir.');
 if(['worldKundun','worldDropConditions','worldBoxRewards','worldWarp',...Object.keys(gameDataKinds),sharedDropAction,monsterDropLevelAction,eventRewardRollsAction,consumerDropChanceAction].includes(review.action)){
  const requested={action:review.action,configurationId:review.configurationId,...args};
  const applied=worldPreview({...result,confirmationToken:review.confirmationToken},requested);
  const pending=worldPreview(review,requested);
  if(JSON.stringify(applied.before)!==JSON.stringify(pending.before)||JSON.stringify(applied.after)!==JSON.stringify(pending.after))throw new Error('OpenMU respondió con otra revisión. Comprueba el Historial antes de repetir.');
 }
 if(worldMapActions.has(review.action)&&(worldMapPreview(result).identitySchemaVersion!==1||worldMapPreview(result).mapDefinitionId!==args.mapDefinitionId||worldMapPreview(result).mapDefinitionId!==worldMapPreview(review).mapDefinitionId))throw new Error('No se pudo confirmar el mapa de la operación. No repitas el cambio.');
 return true;
}

export function worldMapPreview(result:any){
 if(!worldMapActions.has(result.action))return {};
 const map=worldStructureActions.has(result.action)||['worldDropConditions','worldWarp'].includes(result.action)?result.change??result:result;
 return {mapDefinitionId:map.mapDefinitionId,identitySchemaVersion:map.identitySchemaVersion,...(worldStructureActions.has(result.action)&&map.dependencies?{dependencies:map.dependencies}:{})};
}

/** Normalize only the exact, canonical object read. Empty pages prove absence for that identity. */
export async function readWorldState(invoke:WorldInvoker,args:any){
 const {configurationId,action,targetId}=args;
 if(action==='worldBoxRewards'){
  const scope={configurationId,boxId:guid(args.boxId),boxKind:boxKind(args.boxKind),groupId:guid(targetId)};
  const result=await invoke('boxes_state',scope);
  if(result?.configurationId!==configurationId||result.action!==action||result.targetId!==targetId||!boxSnapshot(result.state,scope))throw Error('OpenMU no confirmó la regla guardada de esta caja.');
  return {configurationId,action,targetId,state:result.state};
 }
 if(gameDataAction(action)){
  const kind=gameDataKinds[action as keyof typeof gameDataKinds],scope={action,configurationId:String(configurationId).toLowerCase(),targetId:guid(targetId).toLowerCase()};
  const result=verifyGameDataRead(await invoke('game_data_'+kind,{configurationId:scope.configurationId,targetId:scope.targetId}),scope);
  return {configurationId,action,targetId,state:result.state};
 }
 if(action==='worldWarp'){
  const target={configurationId,mapDefinitionId:guid(args.mapDefinitionId),warpId:guid(targetId),offset:0,limit:1};
  const value=verifyWarpsRead(await canonicalMapRead(invoke,'warps_list',target),target);
  return {configurationId,action,targetId,mapDefinitionId:target.mapDefinitionId,identitySchemaVersion:1,state:value.items[0].state};
 }
 if(action===sharedDropAction){
  const scope={configurationId,groupId:guid(targetId)};
  const {state}=verifySharedDropRead(await invoke('drops_shared_conditions',scope),scope);
  if(!state)throw new Error('No se pudo releer el alcance de las condiciones guardadas.');
  return {configurationId,action,targetId,state};
 }
 if(consumerDropAction(action)){
  const scope={configurationId,groupId:guid(targetId)};
  const result=verifyConsumerDropChanceRead(await invoke('drops_consumer_chance',scope),{
   ...scope,...(args.ownerId?{ownerId:guid(args.ownerId)}:{}),...(args.bindingId?{bindingId:guid(args.bindingId)}:{})
  });
  if(action===eventRewardRollsAction&&result.state.ownerKind!=='eventReward')throw new Error('OpenMU no confirmó la recompensa guardada del evento.');
  return {...result,action};
 }
 if(action===monsterDropLevelAction){
  const scope={configurationId,groupId:guid(targetId),monsterDefinitionId:guid(args.monsterDefinitionId)};
  return verifyMonsterDropLevelRead(await invoke('drops_monster_level',scope),scope);
 }
 if(action==='worldDropConditions'){
  const {state,mapDefinitionId,identitySchemaVersion}=await readDropConditions(invoke,{configurationId,mapDefinitionId:guid(args.mapDefinitionId),groupId:guid(targetId)});
  return {configurationId,action,targetId,mapDefinitionId,identitySchemaVersion,state};
 }
 if(action==='worldKundun'){
  const boxId=guid(args.boxId),variant=number(Number(args.variant),1,5,true),groupId=guid(targetId);
  const result=await invoke('kundun_state',{configurationId,boxId,variant,groupId});
  if(result?.configurationId!==configurationId||result.action!==action||result.targetId!==groupId||!kundunSnapshot(result.state,{boxId,variant,groupId}))throw new Error('OpenMU no confirmó el grupo exacto de la caja.');
  return result;
 }
 if(!worldStructureActions.has(action)){
  const stateArgs={configurationId,action,targetId,...(args.mapDefinitionId?{mapDefinitionId:args.mapDefinitionId}:{})};
  return action==='worldSpawn'?canonicalMapRead(invoke,'world_state',stateArgs,true):invoke('world_state',stateArgs);
 }
 const mapDefinitionId=guid(args.mapDefinitionId),target=guid(targetId),common={configurationId,mapDefinitionId};
 let result;
 if(action==='worldSpawnCreate'||action==='worldSpawnRemove')result=await canonicalMapRead(invoke,'spawns_list',{...common,spawnId:target});
 else if(action==='worldGateCreate'||action==='worldGateRemove')result=await canonicalMapRead(invoke,'gates_list',{...common,enterGateId:target,targetMapDefinitionId:guid(args.targetMapDefinitionId),exitGateId:guid(args.exitGateId)});
 else result=await canonicalMapRead(invoke,'drops_created',{...common,groupId:target,monsterDefinitionId:args.monsterDefinitionId==null?null:guid(args.monsterDefinitionId)});
 if(!Array.isArray(result.items)||result.items.length>1||result.total!==result.items.length||result.offset!==0||result.items.some((item:any)=>item?.id!==target))throw new Error('OpenMU no confirmó el objeto guardado.');
  const {canRemove:_,...gate}=result.items[0]??{};
 const state=result.items.length===0?null:action.startsWith('worldGate')?gate:result.items[0];
 return {configurationId,action,targetId:target,mapDefinitionId,identitySchemaVersion:1,state};
}

async function readDropConditions(invoke:WorldInvoker,target:{configurationId:string,mapDefinitionId:string,groupId:string}){
 return verifyDropConditionsRead(await canonicalMapRead(invoke,'drops_conditions',target),target);
}
