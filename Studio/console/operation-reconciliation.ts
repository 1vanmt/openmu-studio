import {itemCaption} from './public/item-variants.js';
import {createHash} from 'node:crypto';
import {readWorldState} from './world-management';
import {dropConditionKeys} from './public/studio/world-model.js';
import {gameDataAction,gameDataKinds,gameDataValues} from './public/studio/game-data-model.js';
import {readCharacterManagement,advancedCharacterAction} from './character-management';
import {sameIdentity,verifySavedManagement,verifySavedWorld} from './public/studio/management-model.js';
import {captureHarmonyProof,verifyHarmonySaved} from './harmony-reconciliation';
import {captureSocketProof,verifySocketSaved} from './socket-reconciliation';
import {operationMarker,verifyShopSaved} from './public/studio/shop-review.js';
import {type OperationReceipt,rejectRecoverySecrets,validateReceipt} from './operation-journal';
import {verifyKundunBatchDetails,type KundunBatchRequest} from './kundun-batch';
import {isBatchJewel} from './public/studio/model.js';

type Call=(tool:string,args:any)=>Promise<any>;
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
const stable=(value:any):string=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const eq=(a:any,b:any)=>stable(a)===stable(b);
const pick=(value:any,keys:string[])=>Object.fromEntries(keys.filter(key=>Object.hasOwn(value??{},key)).map(key=>[key,clone(value[key])]));
const normalize=(v:any):any=>Array.isArray(v)?v.map(normalize):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,value])=>[k[0].toLowerCase()+k.slice(1),normalize(value)])):v;
const sorted=(rows:any[])=>[...rows].sort((a,b)=>stable(a).localeCompare(stable(b)));
const whole=(v:any,max=255)=>Number.isInteger(v)&&v>=0&&v<=max;
const finite=(v:any,max=65535)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const guid=(v:any)=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v);
const stats=['strength','agility','vitality','energy','leadership','money'];
export const requestKeys:Record<string,string[]>={
 itemRemove:['payload'],item:['itemId','level','vault','fenrirVariant','skill','luck','optionLevel','excellentOptions','ancientSetId','ancientBonusLevel'],
 itemBatch:['itemId','level','quantity','vault'],
 equipment:['payload'],equipmentAncient:['payload'],equipmentHarmony:['payload'],equipmentSockets:['payload'],inventoryMove:['payload'],progression:['payload','level','masterLevel','levelUpPoints','masterLevelUpPoints'],
 stats:['changes'],teleport:['mapNumber','x','y'],level:['level'],zen:['amount'],
 characterStats:['changes','managementFingerprint'],characterStatsReset:['payload','managementFingerprint'],characterProgression:['payload','managementFingerprint'],characterSkill:['payload','managementFingerprint'],
 characterMasterSkill:['payload','managementFingerprint'],characterQuestCancel:['payload','managementFingerprint'],characterEvolution:['payload','managementFingerprint'],
 worldRate:['configurationId','rate','value','serverId'],worldDrop:['configurationId','groupId','chance','addItemId','removeItemId'],
 worldSpawn:['configurationId','mapDefinitionId','mapNumber','spawnId','x1','y1','x2','y2','quantity'],worldRespawn:['configurationId','monsterNumber','seconds'],
 worldSpawnCreate:['configurationId','mapDefinitionId','spawnId','monsterDefinitionId','x1','y1','x2','y2','quantity'],
 worldSpawnRemove:['configurationId','mapDefinitionId','spawnId'],
 worldGateCreate:['configurationId','mapDefinitionId','targetMapDefinitionId','enterGateId','exitGateId','number','levelRequirement','source','target'],
 worldGateRemove:['configurationId','mapDefinitionId','targetMapDefinitionId','enterGateId','exitGateId'],
 worldKundun:['configurationId','boxId','variant','groupId','addItemId','removeItemId'],
 worldBoxRewards:['configurationId','boxId','boxKind','groupId','addItemId','removeItemId'],
 worldDropCreate:['configurationId','mapDefinitionId','groupId','monsterDefinitionId','description','chance','itemIds'],
 worldMonsterDropLevel:['configurationId','groupId','monsterDefinitionId','impactRevision','expectedStateFingerprint','itemLevel'],
 worldConsumerDropChance:['configurationId','groupId','ownerId','bindingId','impactRevision','expectedStateFingerprint','chance'],
 worldEventRewardRolls:['configurationId','groupId','ownerId','bindingId','impactRevision','expectedStateFingerprint','rewardRolls'],
 worldSharedDropConditions:['configurationId','groupId','impactRevision','expectedStateFingerprint','conditions'],
 worldDropConditions:['configurationId','mapDefinitionId','groupId','expectedStateFingerprint','conditions'],
 worldWarp:['configurationId','mapDefinitionId','warpId','expectedStateFingerprint','levelRequirement','zen'],
 worldShop:['configurationId','npcNumber','itemId','level','quantity'],worldShopPrice:['configurationId','npcNumber','itemId','priceId','price'],
 worldShopAssortment:['configurationId','merchantId','storageId','expectedFingerprint','operations'],
 ...Object.fromEntries(Object.keys(gameDataKinds).map(action=>[action,['configurationId','targetId','expectedStateFingerprint','values']])),
};
/** Construct from whitelists, never from a browser's ignored outer properties. */
export function recoveryRequest(body:any) {
 const keys=requestKeys[body?.action];if(!keys)throw new Error('Esta acción no ofrece un registro recuperable.');
 const result={...pick(body,['action','characterName',...keys])};
 if(['equipment','equipmentAncient','equipmentHarmony','equipmentSockets','inventoryMove'].includes(body.action)&&!result.payload)result.payload=body;
 if(body.action==='characterMasterSkill')result.payload=pick(result.payload,['skillId']);
 else if(body.action==='characterQuestCancel')result.payload=pick(result.payload,['questId','questStateId']);
 else if(body.action==='characterEvolution')result.payload=pick(result.payload,['classId']);
 else if(result.payload)result.payload=pick(result.payload,body.action==='equipment'?['itemId','storage','level','skill','luck','optionLevel','excellentOptions']:body.action==='equipmentAncient'?['itemId','storage','setId','bonusLevel']:body.action==='equipmentSockets'?['itemId','storage','socketCount','slots','bonusMode','catalogFingerprint']:body.action==='equipmentHarmony'?['itemId','storage','optionId','level','catalogFingerprint']:body.action==='inventoryMove'?['itemId','from','to','slot']:body.action==='itemRemove'?['accountName','accountId','characterId','itemId','definitionId','storage','slot']:body.action==='characterSkill'?['skillId','operation']:body.action==='characterStats'?stats:['level','masterLevel','levelUpPoints','masterLevelUpPoints']);
 if(body.action==='equipmentSockets'&&Array.isArray(result.payload?.slots))result.payload.slots=result.payload.slots.map((row:any)=>pick(row,['index','optionId','level']));
 if(result.changes)result.changes=pick(result.changes,stats);
 if(['worldDropConditions','worldSharedDropConditions'].includes(body.action))result.conditions=pick(result.conditions,dropConditionKeys);
 if(gameDataAction(body.action))result.values=gameDataValues(body.action,result.values);
 if(result.operations)result.operations=result.operations.map((operation:any)=>({...pick(operation,['type','clientId','definitionId','itemSlot','level','quantity','itemId']),...(Object.hasOwn(operation,'options')?{options:operation.options===null?null:pick(operation.options,['skill','luck','optionLevel','excellentOptions','fenrirVariant'])}:{})}));
 rejectRecoverySecrets(result);return result;
}
export function publicOperation(receipt:OperationReceipt) {
 return {...pick(receipt,['schemaVersion','id','ownerId','scope','status','request','review','identity','configurationId','principalId','mapDefinitionId','merchantId','storageId','createdAt','updatedAt','resolution','manual','guidance']),...(receipt.resolution==='receipt_confirmed_live'?{guidance:'OpenMU confirmó la operación live y la identidad del destinatario. Inventory y valores posteriores no se comprobaron de forma independiente; revísalos después de salir del juego.'}:{})};
}
function shopReceiptReview(review:any,request:any) {
 rejectRecoverySecrets(review);
 const {before,after}=review.layoutReview??{};
 if(!before?.snapshot||!Array.isArray(before.snapshot.items)||before.fingerprint!==request.expectedFingerprint
  ||typeof after?.fingerprint!=='string'||!/^[a-f0-9]{64}$/i.test(after.fingerprint))throw new Error('La revisión no confirma el surtido y sus huellas.');
 // The full presentation stays in the live review. History needs the affected Items,
 // and recovery needs the exact saved snapshot and fingerprints.
 const fields=['id','scope','title','expiresAt','configurationId','action','targetId','merchantId','storageId','restartRequired','loadedValuesVerified','before','after'];
 return {...pick(review,fields.filter(key=>review[key]!==undefined)),
  layoutReview:{before:{fingerprint:before.fingerprint,snapshot:clone(before.snapshot)},after:{fingerprint:after.fingerprint}}};
}
export function makeOperationReceipt(ownerId:string,body:any,review:any,details:any={}):OperationReceipt {
 const now=new Date().toISOString(),request=recoveryRequest(body);
 const savedReview=request.action==='worldShopAssortment'?shopReceiptReview(review,request):clone(review);
 const receipt:any={schemaVersion:1,id:review.id,ownerId,scope:review.scope,status:'prepared',request,review:savedReview,createdAt:now,updatedAt:now,
  ...pick(details,['identity','configurationId','principalId','mapDefinitionId','merchantId','storageId','proof'])};
 validateReceipt(receipt);return receipt;
}
function completeManagement(data:any) {
 const snapshot=data?.snapshot;if(!snapshot)throw new Error('La ficha guardada está incompleta.');
 for(const [key,total]of [['attributes','attributesTotal'],['learnedSkills','learnedSkillsTotal'],['questStates','questStatesTotal']])if(!Array.isArray(snapshot[key])||snapshot[key].length!==snapshot[total]||snapshot[key].length>100)throw new Error('La ficha guardada excede la lectura completa.');
 if(snapshot.questStates.some((q:any)=>!Array.isArray(q.kills)||q.kills.length!==q.killsTotal||q.kills.length>100))throw new Error('La lectura de Quests está incompleta.');
}
function canonicalItem(item:any) {
 const advanced=normalize(item?.advancedOptions),current=item?.currentOptions;
 if(!guid(item?.id)||!guid(item.definitionId)||!whole(item.itemSlot)||!whole(item.level)||!finite(item.durability)||typeof item.hasSkill!=='boolean'||!whole(item.socketCount,5)
  ||!Array.isArray(item.options)||item.options.length>=100||!current||!whole(current.level)||typeof current.skill!=='boolean'||typeof current.luck!=='boolean'||!whole(current.optionLevel)||!whole(current.excellentOptions)
  ||current.level!==item.level||current.skill!==item.hasSkill||!advanced||!whole(advanced.socketCount,5)||advanced.socketCount!==item.socketCount)throw new Error('La lectura de un Item está incompleta o contiene valores inválidos.');
 for(const key of ['ancientSets','ancientBonusOptions','harmonyOptions','socketOptions','socketBonusOptions'])if(!Array.isArray(advanced[key])||advanced[key].length>=100)throw new Error('La lectura de las Options avanzadas está incompleta.');
 if(item.options.some((row:any)=>!whole(row.level)||!whole(row.index)||typeof row.name!=='string'||row.name.length>4096))throw new Error('Las Options guardadas contienen valores inválidos.');
 for(const key of ['ancientBonusOptions','harmonyOptions','socketOptions','socketBonusOptions'])if(advanced[key].some((row:any)=>!guid(row.id)||!guid(row.optionId)||!whole(row.level)||!whole(row.index)||typeof row.name!=='string'))throw new Error('Las Options avanzadas no tienen una identidad completa.');
 if(advanced.ancientSets.some((row:any)=>!guid(row.setId)||!guid(row.linkId)||!whole(row.discriminator)||typeof row.name!=='string'))throw new Error('Ancient no tiene una identidad completa.');
 const result=pick(item,['id','definitionId','itemSlot','level','durability','hasSkill','socketCount','options','currentOptions','advancedOptions']);
 result.options=sorted(normalize(result.options));return result;
}
const semanticAdvanced=(value:any)=>{
 const data=normalize(value);
 return {ancientSets:sorted((data?.ancientSets??[]).map((row:any)=>pick(row,['setId','name','discriminator']))),...Object.fromEntries(['ancientBonusOptions','harmonyOptions','socketOptions','socketBonusOptions'].map(key=>[key,sorted((data?.[key]??[]).map((row:any)=>pick(row,['optionId','level','index','name'])))])),socketCount:data?.socketCount};
};
const editableTypes=['6487c498-58e0-48e5-b409-35d7598313fc','3e3e9be8-4e16-4f27-a7cf-986d48454d76','f193f91e-86d7-4456-add8-a3667e731303'];
/** Only bounded exact configuration objects, with no generic browser-controlled reader. */
export async function captureItemFactoryProof(action:string,result:any,call:Call) {
 const after=normalize(result?.change?.after);
 if(action==='item') {
  const definitionId=after?.addItem?.itemId;if(!guid(definitionId))throw new Error('La revisión no identifica la definición original del Item.');
  const response=await call('config_get',{type:'ItemDefinition',id:definitionId,depth:0}),definition=response?.item;
  if(definition?.id!==definitionId||!finite(definition.Durability))throw new Error('La definición del Item no ofrece una Durability verificable.');
  return {factoryDurability:definition.Durability};
 }
 if(action!=='equipment')return {};
 const rows=after?.equipment?.options;if(!Array.isArray(rows)||rows.length>=100)throw new Error('La revisión de Options está incompleta.');
 const labels:string[]=[];
 for(const id of editableTypes) {
  const type=(await call('config_get',{type:'ItemOptionType',id,depth:0}))?.item;
  if(type?.id?.toLowerCase()!==id||typeof type.caption!=='string'||!type.caption||type.caption.length>256)throw new Error('No se pudieron vincular los tipos de Options revisados.');labels.push(type.caption);
 }
 const expected=[];
 for(const row of rows) {
  if(!guid(row.optionId)||!whole(row.level)||!whole(row.index))throw new Error('La revisión de Options contiene valores inválidos.');
  const option=(await call('config_get',{type:'IncreasableItemOption',id:row.optionId,depth:0}))?.item,index=editableTypes.indexOf(option?.OptionType?.$ref?.toLowerCase());
  if(option?.id!==row.optionId||index<0||!whole(option.Number,2147483647))throw new Error('La revisión no confirma una Option editable configurada.');
  expected.push({label:labels[index],number:option.Number,level:row.level,index:row.index});
 }
 return {editableOptionLabels:labels,editableOptions:expected};
}
function itemState(data:any) {
 const rules=data?.storageRules;
 const capacity=(size:any)=>Number.isInteger(size)&&size>0&&size<=256?size:100;
 const store=rules?.storeSegment;
 const storeCapacity=Number.isInteger(store?.start)&&Number.isInteger(store?.end)&&store.start>=rules?.inventoryEnd&&store.end>store.start&&store.end<=256?store.end-store.start:0;
 const inventoryMax=Math.min(256,capacity(rules?.inventoryEnd)+storeCapacity),vaultMax=capacity(rules?.vaultEnd);
 if(!Array.isArray(data?.inventory)||data.inventory.length!==data.inventoryTotal||data.inventory.length>inventoryMax||!(Array.isArray(data.vault)||data.vault===null)||data.vault===null&&data.vaultTotal!==null||Array.isArray(data.vault)&&(data.vault.length!==data.vaultTotal||data.vault.length>vaultMax))throw new Error('Inventory o Vault están incompletos.');
 const inventory=data.inventory.map(canonicalItem),vault=data.vault===null?null:data.vault.map(canonicalItem),ids=[...inventory,...(vault??[])].map(i=>i.id);
 if(new Set(ids).size!==ids.length)throw new Error('La lectura repite identidades de Items.');
 return {inventory:sorted(inventory),vault:vault===null?null:sorted(vault)};
}
/** Establish full ownership with fresh authoritative reads, even for original-panel name-only requests. */
export async function captureCharacterOperation(characterName:string,call:Call,raw?:any,harmonyTarget?:{itemId:string,storage:string},socketTarget?:{itemId:string,storage:string},removal=false,batch=false) {
 const management=await readCharacterManagement(characterName,call);completeManagement(management);
 const identity=management.identity,account=await call('accounts_get',{loginName:identity.accountName});
 if(account?.id!==identity.accountId||account.loginName!==identity.accountName||!Array.isArray(account.characters)||account.characters.length>100||account.characters.filter((c:any)=>c.id===identity.characterId&&c.name===identity.characterName).length!==1)throw new Error('La pertenencia del personaje cambió. Vuelve a consultar.');
 const data=raw??await call('characters_get',{characterName});
 if(data.character?.id!==identity.characterId||data.character?.name!==identity.characterName)throw new Error('El nombre del personaje ya corresponde a otra identidad.');
 const items=itemState(data);
 return {identity:clone(identity),management,data,proof:{managementBefore:clone(management.snapshot),...(batch?{batchItemsBefore:batchContentsProof(items,data)}:{itemsBefore:items}),characterBefore:pick(data.character,['id','name','map','positionX','positionY']),...(harmonyTarget?{harmonyBefore:captureHarmonyProof(data,identity,harmonyTarget)}:{}),...(socketTarget?{socketsBefore:captureSocketProof(data,identity,socketTarget)}:{}),...(removal?{removalLinksBefore:storedLinkIdentities(data)}:{})}};
}
function storedLinkIdentities(data:any) {
 const items=[...data.inventory,...(data.vault??[])],links=items.flatMap(item=>{
  const rows=item.optionLinkIdentities;
  if(!Array.isArray(rows)||rows.length!==item.options.length||rows.some((row:any)=>!guid(row?.id)||!guid(row.optionId)||!guid(row.typeId)||!whole(row.level)||!whole(row.index)))throw new Error('Los vínculos de Options guardadas están incompletos.');
  return rows.map(row=>({itemId:item.id,...pick(row,['id','optionId','typeId','level','index'])}));
 });
 if(new Set(links.map(row=>row.id)).size!==links.length)throw new Error('Los vínculos guardados tienen identidades repetidas.');
 return sorted(links);
}
/** Keep full equality checks while bounding the durable receipt even for expanded storage. */
function batchContentsProof(items:any,data:any,added=new Set<string>()) {
 const previous=(rows:any[])=>rows.filter(row=>!added.has(row.id));
 const inventory=previous(items.inventory),vault=items.vault===null?null:previous(items.vault);
 const {inventoryId,vaultId}=data.storageIdentity??{};
 const storageId=(value:unknown)=>guid(value)&&value!=='00000000-0000-0000-0000-000000000000';
 if(!storageId(inventoryId)||!(vault===null?vaultId===null:storageId(vaultId))||inventoryId===vaultId)throw new Error('Inventory o Vault no tienen una identidad guardada verificable.');
 const details=sorted(previous([...data.inventory,...(data.vault??[])]).map(row=>pick(row,['id','group','number','width','height','petExperience','storePrice','storePriceItemDefinitionId','storePriceCoinType'])));
 const digest=(value:any)=>createHash('sha256').update(stable(value)).digest('hex');
 return {
  inventoryId,vaultId,
  ids:[...inventory,...(vault??[])].map(row=>row.id).sort(),
  itemsDigest:digest({inventory,vault,details,storageRules:data.storageRules??null}),
  linksDigest:digest(storedLinkIdentities(data).filter(row=>!added.has(row.itemId))),
 };
}
function verifySavedKundunBatch(receipt:OperationReceipt,data:any,current:any) {
 const batch=verifyKundunBatchDetails(receipt.review,receipt.request as KundunBatchRequest,receipt.identity);
 const before=receipt.proof?.batchItemsBefore;
 if(!Array.isArray(before?.ids))throw new Error('Falta la prueba de los Items que ya estaban guardados.');
 const oldIds=new Set(before.ids),expectedSlots=new Set(batch.slots);
 const selected=batch.vault?'vault':'inventory';
 const newItems=[...current.inventory.map((item:any)=>({storage:'inventory',item})),...(current.vault??[]).map((item:any)=>({storage:'vault',item}))]
  .filter(({item})=>!oldIds.has(item.id));
 const dimensions=new Map([...data.inventory,...(data.vault??[])].map(row=>[row.id,row]));
 const options={level:batch.level,skill:false,luck:false,optionLevel:0,excellentOptions:0};
 if(newItems.length!==batch.quantity||newItems.some(({storage,item})=>{
  const row=dimensions.get(item.id);
  return storage!==selected||!expectedSlots.delete(item.itemSlot)||item.definitionId!==batch.itemId||item.level!==batch.level
   ||item.id==='00000000-0000-0000-0000-000000000000'||row?.width!==1||row?.height!==1||!(row?.group===14&&row?.number===11&&batch.level>=8||isBatchJewel(row)&&batch.level===0)
   ||item.durability!==1||item.hasSkill!==false||item.socketCount!==0||item.options.length!==0
   ||!eq(item.currentOptions,options)||['ancientSets','ancientBonusOptions','harmonyOptions','socketOptions','socketBonusOptions'].some(key=>item.advancedOptions[key].length);
 })) {
  throw new Error('El lote guardado no coincide con la cantidad, la variante o las casillas revisadas.');
 }
 const added=new Set<string>(newItems.map(({item})=>item.id));
 if(!eq(before,batchContentsProof(current,data,added)))throw new Error('Cambiaron otros Items, vínculos o dimensiones del almacenamiento.');
}
function verifySavedRemoval(receipt:OperationReceipt,data:any,before:any,current:any){
 const {itemId,definitionId,storage,slot}=receipt.request.payload;
 const previous=before[storage==='vault'?'vault':'inventory'];
 if(!previous?.some((item:any)=>item.id===itemId&&item.definitionId===definitionId&&item.itemSlot===slot)
  ||[...current.inventory,...(current.vault??[])].some((item:any)=>item.id===itemId)||receipt.review.after?.itemRemove?.removed!==true)throw new Error('La retirada del Item exacto sigue sin comprobarse.');
 const beforeLinks=receipt.proof?.removalLinksBefore;
 if(!Array.isArray(beforeLinks)||!eq(beforeLinks.filter(row=>row.itemId!==itemId),storedLinkIdentities(data)))throw new Error('Los vínculos de Options de otros Items cambiaron.');
 preserveItems(before,current,itemId);
}

function preserveItems(before:any,after:any,exceptId?:string) {
 for(const storage of ['inventory','vault']) {
  const filter=(rows:any)=>rows===null?null:rows.filter((i:any)=>i.id!==exceptId);
  if(!eq(filter(before[storage]),filter(after[storage])))throw new Error('Otros Items o sus ubicaciones no coinciden con la revisión.');
 }
}
function verifyItemOperation(receipt:OperationReceipt,data:any,management:any) {
 const proof=(receipt as any).proof,request=receipt.request,review=normalize(receipt.review),after=review.after;
 if(!eq(proof?.characterBefore,pick(data.character,['id','name','map','positionX','positionY'])))throw new Error('La ubicación guardada del personaje cambió. No se declara comprobado.');
 if(!proof||!eq(proof.managementBefore,management.snapshot))throw new Error('Stats, Skills o progreso cambiaron después de la revisión. No se declara comprobado.');
 const current=itemState(data),before=proof.itemsBefore;
 if(request.action==='itemBatch'){verifySavedKundunBatch(receipt,data,current);return;}
 if(!before)throw new Error('Falta la lectura original de Inventory y Vault.');
 if(request.action==='itemRemove'){verifySavedRemoval(receipt,data,before,current);return;}
 if(request.action==='item') {
  const add=after?.addItem,details=after?.addItemDetails,storage=add?.vault?'vault':'inventory';
  if(!add||!Array.isArray(before[storage])||!Array.isArray(current[storage]))throw new Error('No se puede comprobar el almacenamiento original.');
  const oldIds=new Set([...before.inventory,...(before.vault??[])].map((i:any)=>i.id)),added=[...current.inventory,...(current.vault??[])].filter((i:any)=>!oldIds.has(i.id));
  if(added.length!==1)throw new Error('La entrega no tiene exactamente una nueva identidad de Item.');
  const item=added[0];preserveItems(before,current,item.id);
  if(!current[storage].some((i:any)=>i.id===item.id)||item.definitionId!==add.itemId||item.itemSlot!==add.slot||item.level!==add.level||item.hasSkill!==add.skill||!eq(item.currentOptions,pick(add,['level','skill','luck','optionLevel','excellentOptions']))
   ||item.durability!==proof.factoryDurability||item.socketCount!==details?.advancedOptions?.socketCount||!eq(semanticAdvanced(item.advancedOptions),semanticAdvanced(details?.advancedOptions))||!eq(item.options,sorted((details?.options??[]).map((o:any)=>pick(o,['name','level','index'])))))throw new Error('El nuevo Item no coincide con la posición y Options revisadas.');
  return;
 }
 const kind=request.action,expected=after?.[kind],itemId=request.payload?.itemId;
 if(!expected||expected.itemId!==itemId)throw new Error('La revisión no identifica el Item original.');
 const all=[...current.inventory.map((item:any)=>({storage:'inventory',item})),...(current.vault??[]).map((item:any)=>({storage:'vault',item}))],matches=all.filter(row=>row.item.id===itemId);
 if(matches.length!==1)throw new Error('El Item original no tiene una ubicación única.');
 const found=matches[0],old=[...before.inventory,...(before.vault??[])].find((i:any)=>i.id===itemId);if(!old)throw new Error('Falta el Item original.');preserveItems(before,current,itemId);
 if(found.storage!==expected.storage||found.item.itemSlot!==expected.slot||found.item.level!==expected.level)throw new Error('El Item no coincide con su ubicación y Level revisados.');
 if(kind==='inventoryMove') {const comparison={...found.item,itemSlot:old.itemSlot};if(!eq(comparison,old))throw new Error('El movimiento cambió campos ajenos al Item.');}
 else if(kind==='equipment') {
  const options=pick(expected,['level','skill','luck','optionLevel','excellentOptions']);if(!eq(found.item.currentOptions,options)||found.item.hasSkill!==expected.skill||!eq(found.item.advancedOptions,old.advancedOptions)||found.item.durability!==old.durability||found.item.definitionId!==old.definitionId||found.item.socketCount!==old.socketCount)throw new Error('Las Options guardadas no coinciden con la revisión.');
  const labels=proof.editableOptionLabels,descriptors=proof.editableOptions;
  if(!Array.isArray(labels)||labels.length!==3||!Array.isArray(descriptors))throw new Error('Falta la vinculación de las Options revisadas.');
  const editable=(row:any)=>labels.some((label:string)=>row.name.startsWith(label+': '));
  const kept=found.item.options.filter((row:any)=>!editable(row)),previous=old.options.filter((row:any)=>!editable(row)),changed=found.item.options.filter(editable);
  if(!eq(kept,previous)||changed.length!==descriptors.length)throw new Error('Se alteraron vínculos de Options ajenos a la revisión.');
  const unmatched=[...changed];for(const descriptor of descriptors){const index=unmatched.findIndex((row:any)=>row.level===descriptor.level&&row.index===descriptor.index&&row.name.startsWith(descriptor.label+': ')&&row.name.endsWith(' ('+descriptor.number+')'));if(index<0)throw new Error('Los niveles o índices de las Options no coinciden.');unmatched.splice(index,1);}
  if(!eq(sorted(changed.filter((row:any)=>row.name.startsWith(labels[0]+': ')).map((row:any)=>row.name)),sorted(expected.excellentNames??[])))throw new Error('Excellent Options no coinciden con sus nombres revisados.');
 } else if(kind==='equipmentAncient') {
  const advanced=found.item.advancedOptions,expectedAncient={ancientSets:sorted((expected.ancientSets??[]).map((row:any)=>pick(row,['setId','name','discriminator']))),ancientBonusOptions:sorted((expected.ancientBonusOptions??[]).map((row:any)=>pick(row,['optionId','level','index','name'])))};
  if(!eq(pick(semanticAdvanced(advanced),['ancientSets','ancientBonusOptions']),expectedAncient)||!eq(pick(advanced,['harmonyOptions','socketOptions','socketBonusOptions','socketCount']),pick(old.advancedOptions,['harmonyOptions','socketOptions','socketBonusOptions','socketCount']))||!eq(found.item.currentOptions,old.currentOptions)||found.item.durability!==old.durability||found.item.definitionId!==old.definitionId)throw new Error('Ancient u Options preservadas no coinciden.');
  const raw=(rows:any[])=>rows.map(row=>pick(row,['level','index','name'])),remaining=(rows:any[],remove:any[])=>{const copy=[...rows];for(const row of raw(remove)){const index=copy.findIndex(value=>eq(value,row));if(index<0)throw new Error('Falta una Option Ancient guardada.');copy.splice(index,1);}return sorted(copy);};
  if(!eq(remaining(found.item.options,advanced.ancientBonusOptions),remaining(old.options,old.advancedOptions.ancientBonusOptions)))throw new Error('Ancient cambió otros vínculos de Options.');
 } else if(kind==='equipmentSockets') {
  verifySocketSaved(proof.socketsBefore,captureSocketProof(data,receipt.identity,request.payload),old,found.item,expected,request.payload);
 } else if(kind==='equipmentHarmony') {
  verifyHarmonySaved(proof.harmonyBefore,captureHarmonyProof(data,receipt.identity,request.payload),old,found.item,expected,request.payload);
 } else throw new Error('Operación de Items no recuperable.');
}
/** Fresh pre-dispatch checks reject known stale/offline sources without calling a writer. */
export async function verifyPreparedOperationSource(receipt:OperationReceipt,call:Call,worldInvoke?:Call) {
 if(receipt.status!=='prepared'||receipt.resolution)throw new Error('Esta revisión ya se consumió.');
 if(receipt.scope==='world') {
  if(!worldInvoke)throw new Error('Renueva el acceso Administrator original.');
  if(receipt.request.action==='worldShopAssortment') {
   const current=await worldInvoke('shops_layout',{configurationId:receipt.configurationId,merchantId:receipt.merchantId}),before=receipt.review.layoutReview?.before;
   if(!before||current?.configurationId!==receipt.configurationId||current.merchantId!==receipt.merchantId||current.storageId!==receipt.storageId||current.fingerprint!==before.fingerprint||!eq(current.snapshot,before.snapshot))throw new Error('La tienda cambió desde la revisión. No se envió la operación; vuelve a revisarla.');
  } else {
   const saved=await readWorldState(worldInvoke,{...receipt.request,configurationId:receipt.configurationId,action:receipt.request.action,targetId:receipt.review.targetId,...(receipt.mapDefinitionId?{mapDefinitionId:receipt.mapDefinitionId}:{})});
   verifySavedWorld(saved,{...receipt.review,after:receipt.review.before},receipt.request);
  }
  return;
 }
 const batch=receipt.request.action==='itemBatch';
 const fresh=await captureCharacterOperation(receipt.identity!.characterName,call,undefined,receipt.request.action==='equipmentHarmony'?receipt.request.payload:undefined,receipt.request.action==='equipmentSockets'?receipt.request.payload:undefined,receipt.request.action==='itemRemove',batch);
 if(!sameIdentity(fresh.identity,receipt.identity))throw new Error('La cuenta o el personaje cambió. No se envió la operación.');
 if(receipt.proof?.legacyLive===true)return;
 if(fresh.management.online||fresh.management.accountOnline)throw new Error('Sal de la cuenta y detén Offline Helper antes de confirmar. No se envió la operación.');
 if(advancedCharacterAction(receipt.request.action)&&fresh.management.fingerprint!==receipt.request.managementFingerprint)throw new Error('Los requisitos de progreso cambiaron desde la revisión. No se envió la operación.');
 for(const key of ['managementBefore',batch?'batchItemsBefore':'itemsBefore','characterBefore'])if(!eq(fresh.proof[key],receipt.proof?.[key]))throw new Error('El personaje o su Inventory/Vault cambió desde la revisión. No se envió la operación; vuelve a revisarla.');
 if(receipt.request.action==='itemRemove'&&!eq(fresh.proof.removalLinksBefore,receipt.proof?.removalLinksBefore))throw new Error('Los vínculos guardados cambiaron desde la revisión. Vuelve a revisar el Item.');
 if(receipt.request.action==='equipmentSockets'&&!eq(fresh.proof.socketsBefore,receipt.proof?.socketsBefore))throw new Error('Los vínculos o el catálogo Sockets cambiaron. No se envió la operación.');
 if(receipt.request.action==='equipmentHarmony'&&!eq(fresh.proof.harmonyBefore,receipt.proof?.harmonyBefore))throw new Error('Los vínculos o el catálogo Harmony cambiaron. No se envió la operación; vuelve a revisarla.');
}
/** A status word without the same reviewed change is not an engine success receipt. */
export function verifySuccessfulCharacterReceipt(result:any,prepared:any) {
 if(result?.status!=='applied'||!result.change||!prepared?.change||!eq(result.change,prepared.change))throw new Error('OpenMU no confirmó el mismo personaje y cambio revisados. No repitas la operación.');
}
export async function verifyOperationSaved(receipt:OperationReceipt,call:Call,worldInvoke?:Call):Promise<'applied'|'receipt_confirmed_live'> {
 if(receipt.status!=='applied')throw new Error('OpenMU no tiene una respuesta de éxito durable para esta operación. Se requiere revisión manual; no repitas el cambio.');
 const request=receipt.request,review=receipt.review;
 if(receipt.scope==='world') {
  if(!worldInvoke)throw new Error('Renueva el acceso Administrator original.');
  if(request.action==='worldShopAssortment') {
   const marker=operationMarker(review,request),layout=await worldInvoke('shops_layout',{configurationId:receipt.configurationId,merchantId:receipt.merchantId});
   verifyShopSaved(layout,{items:[{id:receipt.id,status:'aplicado',scope:'world',action:'worldShopAssortment',configurationId:receipt.configurationId,merchantId:receipt.merchantId,storageId:receipt.storageId,beforeFingerprint:marker.beforeFingerprint,afterFingerprint:marker.expectedFingerprint}]},marker);
  } else {
   const saved=await readWorldState(worldInvoke,{...receipt.request,configurationId:receipt.configurationId,action:request.action,targetId:review.targetId,...(receipt.mapDefinitionId?{mapDefinitionId:receipt.mapDefinitionId}:{})});verifySavedWorld(saved,review,request);
  }
  return 'applied';
 }
 const saved=await captureCharacterOperation(receipt.identity!.characterName,call,undefined,receipt.request.action==='equipmentHarmony'?receipt.request.payload:undefined,receipt.request.action==='equipmentSockets'?receipt.request.payload:undefined,receipt.request.action==='itemRemove',request.action==='itemBatch');
 if(!sameIdentity(saved.identity,receipt.identity))throw new Error('La cuenta o el personaje guardados ya no corresponden al destinatario original.');
 const proof=(receipt as any).proof;
 if(proof?.legacyLive===true) {
  if(!['item','teleport','level','zen'].includes(request.action))throw new Error('Clasificación live no válida.');
  if(saved.management.online) {const response=await call('players_get',{characterName:receipt.identity!.characterName}),player=response?.player;if(player?.characterId!==receipt.identity!.characterId||player?.account!==receipt.identity!.accountName||player?.character!==receipt.identity!.characterName)throw new Error('La sesión live no corresponde a la identidad original.');}
  // The established live API has no Inventory read; preserve its successful-receipt
  // semantics explicitly, never use this exception for modern offline Studio.
  return 'receipt_confirmed_live';
 }
 if(saved.management.online||saved.management.accountOnline)throw new Error('Sal de la cuenta y detén Offline Helper para comprobar el estado guardado.');
 if(receipt.scope==='characterManagement') {verifySavedManagement(saved.management,review.after,receipt.identity);if(!eq(proof.itemsBefore,itemState(saved.data))||!eq(proof.characterBefore,pick(saved.data.character,['id','name','map','positionX','positionY'])))throw new Error('Inventory o ubicación cambiaron después de la ficha revisada.');return 'applied';}
 if(['item','itemBatch','itemRemove','equipment','equipmentAncient','equipmentHarmony','equipmentSockets','inventoryMove'].includes(request.action)) {verifyItemOperation(receipt,saved.data,saved.management);return 'applied';}
 const next=normalize(review.after),expected=clone(proof.managementBefore);
 if(request.action==='progression') expected.progression=next.progression;
 else if(request.action==='stats') for(const [key,value]of Object.entries(request.changes)) {
  if(key==='money')expected.money=value;
  else {const row=expected.stats.find((s:any)=>s.key===key);if(!row)throw new Error('Stat no verificado.');row.value=value;const attribute=expected.attributes.find((a:any)=>a.id===row.attributeId);if(!attribute)throw new Error('Atributo no verificado.');attribute.value=value;}
 } else if(request.action==='teleport') {
  if(saved.data.character.map!==request.mapNumber||saved.data.character.positionX!==request.x||saved.data.character.positionY!==request.y)throw new Error('El destino guardado no coincide.');
 } else throw new Error('La acción original no ofrece comprobación de estado.');
 if(request.action==='progression'&&Array.isArray(next.stats))for(const item of next.stats){const attribute=expected.attributes.find((a:any)=>a.id===item.id);if(attribute)attribute.value=item.value;const stat=expected.stats.find((s:any)=>s.attributeId===item.id);if(stat)stat.value=item.value;}
 if(request.action!=='teleport'&&!eq(proof.characterBefore,pick(saved.data.character,['id','name','map','positionX','positionY'])))throw new Error('La ubicación del personaje cambió después de la revisión.');
 if(!eq(expected,saved.management.snapshot)||!eq(proof.itemsBefore,itemState(saved.data)))throw new Error('Los campos guardados no coinciden con la revisión original.');
 return 'applied';
}

/** Checks the exact visible selection before using the fixed Administrator item operation. */
export function prepareItemRemoval(body:any,state:any,identity:any,configurationId:string){
 const payload=body?.payload,keys=['accountName','accountId','characterId','itemId','definitionId','storage','slot'];
 if(!body||Object.keys(body).sort().join('|')!=='action|characterName|payload'||!payload||Object.keys(payload).sort().join('|')!==keys.sort().join('|')
  ||body.action!=='itemRemove'||body.characterName!==identity.characterName||payload.accountName!==identity.accountName||payload.accountId!==identity.accountId
  ||payload.characterId!==identity.characterId||!['equipment','inventory','vault'].includes(payload.storage)||!guid(payload.itemId)||!guid(payload.definitionId)||!whole(payload.slot)
  ||state.online!==false||state.accountOnline!==false||!guid(configurationId))throw new Error('Elige exactamente un Item de una cuenta desconectada y vuelve a revisar.');
 const {storage}=payload,rows=storage==='vault'?state.vault:state.inventory;
 const matches=rows?.filter((item:any)=>item.id===payload.itemId)??[],item=matches[0],slots=state.storageRules?.equipmentSlots;
 if(matches.length!==1||item.definitionId!==payload.definitionId||item.itemSlot!==payload.slot||!Number.isInteger(slots)
  ||storage!==(storage==='vault'?'vault':item.itemSlot<slots?'equipment':'inventory'))throw new Error('El Item ya no coincide con su posición. Actualiza antes de retirarlo.');
 const name=itemCaption(item);
 return {tool:'studio_items_remove',args:{configurationId,characterName:body.characterName,...payload},title:'Retirar '+name+' de '+body.characterName,target:payload.itemId};
}

