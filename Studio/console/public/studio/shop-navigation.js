// Only proposed changes survive navigation. Every Item and capability comes from a fresh read.
import {catalogEntries,isVariantBox} from '../item-variants.js';
import {placementStatus} from './shop-geometry.js';
import {createShopState,guid,fingerprint,stable,ownerKey,layoutKey,shopItems,shopOperations,selectShopItem,selectCatalogEntry,setEditorValue,placeSelection,updateSelected,removeSelected,catalogPage,editorValues} from './shop-model.js';
const clone=value=>structuredClone(value);
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===[...keys].sort().join(',');
const bounded=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const query=value=>typeof value==='string'&&value.length<=60;
const optionKeys=['skill','luck','optionLevel','excellentOptions','fenrirVariant'];
const options=value=>exact(value,optionKeys)&&typeof value.skill==='boolean'&&typeof value.luck==='boolean'&&bounded(value.optionLevel,0,255)&&bounded(value.excellentOptions,0,255)&&(value.fenrirVariant===null||['red','black','blue','gold'].includes(value.fenrirVariant));
const quantity=value=>value===null||typeof value==='number'&&Number.isFinite(value)&&value>=1&&value<=Number.MAX_SAFE_INTEGER;
const selection=value=>value===null||exact(value,['kind','id'])&&value.kind==='item'&&guid(value.id)||exact(value,['kind','key'])&&value.kind==='catalog'&&typeof value.key==='string'&&value.key.length<=48&&guid(value.key.split('@')[0])&&(!value.key.includes('@')||/^\d{1,3}$/.test(value.key.split('@')[1]));
const editorKeys=['level','quantity','editOptions',...optionKeys];
const editor=value=>exact(value,editorKeys)&&typeof value.editOptions==='boolean'&&typeof value.skill==='boolean'&&typeof value.luck==='boolean'&&['level','quantity','optionLevel','excellentOptions'].every(key=>value[key]===null&&key==='quantity'||typeof value[key]==='number'&&Number.isFinite(value[key])||typeof value[key]==='string'&&value[key].length<=40)&&(value.fenrirVariant===null||['red','black','blue','gold'].includes(value.fenrirVariant));
function validChange(value){
 if(!value||typeof value!=='object')return false;
 if(value.type==='remove')return exact(value,['type','itemId'])&&guid(value.itemId);
 if(value.type==='move')return exact(value,['type','itemId','itemSlot'])&&guid(value.itemId)&&bounded(value.itemSlot,0,119);
 if(value.type==='update')return exact(value,['type','itemId','level','quantity','options'])&&guid(value.itemId)&&bounded(value.level,0,15)&&quantity(value.quantity)&&(value.options===null||options(value.options));
 return value.type==='add'&&exact(value,['type','clientId','definitionId','itemSlot','level','quantity','options'])&&guid(value.clientId)&&guid(value.definitionId)&&bounded(value.itemSlot,0,119)&&bounded(value.level,0,15)&&quantity(value.quantity)&&options(value.options);
}
const scopeKey=value=>stable([value.configurationId,value.mapScope,value.mapDefinitionId,value.merchantId,value.storageId]);
const contextFields=['configurationId','mapScope','mapDefinitionId','mapQuery','directoryQuery','directoryOffset','last','records'];
// A link suggests an identity; the controller must establish its current placement before opening it.
export function shopLocationContext(search=''){
 const params=new URLSearchParams(search),keys=['configurationId','mapDefinitionId','mapScope','merchantId','storageId'];
 if(!keys.some(key=>params.has(key)))return null;
 const all=params.get('mapScope')==='all',expected=all?['configurationId','mapScope','merchantId','storageId']:['configurationId','mapDefinitionId','merchantId','storageId'];
 if([...params.keys()].some(key=>!expected.includes(key))||expected.some(key=>params.getAll(key).length!==1)||!['configurationId','merchantId','storageId'].every(key=>guid(params.get(key)))||!all&&!guid(params.get('mapDefinitionId')))throw new Error('El enlace de la tienda está incompleto. Elige un mapa y un NPC de la lista.');
 return {configurationId:params.get('configurationId'),mapScope:all?'all':'map',mapDefinitionId:all?null:params.get('mapDefinitionId'),merchantId:params.get('merchantId'),storageId:params.get('storageId')};
}
function validUI(value){return exact(value,['catalogQuery','catalogGroup','catalogOffset','catalogOpen','focusedSlot','selection'])&&query(value.catalogQuery)&&typeof value.catalogGroup==='string'&&value.catalogGroup.length<=32&&bounded(value.catalogOffset,0,10000)&&typeof value.catalogOpen==='boolean'&&bounded(value.focusedSlot,0,119)&&selection(value.selection);}
function validRecord(value){
 return exact(value,['configurationId','mapScope','mapDefinitionId','merchantId','storageId','fingerprint','ui','changes','editors'])&&['configurationId','merchantId','storageId'].every(key=>guid(value[key]))&&fingerprint(value.fingerprint)&&['map','all'].includes(value.mapScope)&&(value.mapScope==='map'?guid(value.mapDefinitionId):value.mapDefinitionId===null)&&validUI(value.ui)&&Array.isArray(value.changes)&&value.changes.length<=20&&value.changes.every(validChange)&&Array.isArray(value.editors)&&value.editors.length<=20&&value.editors.every(record=>exact(record,['selection','values'])&&record.selection!==null&&selection(record.selection)&&editor(record.values))&&new Set(value.editors.map(record=>stable(record.selection))).size===value.editors.length;
}
export function validShopNavigation(value){return exact(value,contextFields)&&guid(value.configurationId)&&['choose','map','all'].includes(value.mapScope)&&(value.mapScope==='map'?guid(value.mapDefinitionId):value.mapDefinitionId===null)&&query(value.mapQuery)&&query(value.directoryQuery)&&bounded(value.directoryOffset,0,10000)&&(value.last===null||exact(value.last,['merchantId','storageId','fingerprint'])&&guid(value.last.merchantId)&&guid(value.last.storageId)&&fingerprint(value.last.fingerprint))&&Array.isArray(value.records)&&value.records.length<=20&&value.records.every(record=>validRecord(record)&&record.configurationId===value.configurationId)&&new Set(value.records.map(scopeKey)).size===value.records.length;}
export function shopNavigationRecord(state){
 if(!state.layout||!['map','all'].includes(state.mapScope))return null;
 const editors=[];
 for(const [key,values]of Object.entries(state.editorDrafts??{})){
  let stamp,target;try{[stamp,target]=JSON.parse(key);}catch{throw new Error('No se pudo conservar una edición local. Descártala antes de salir.');}
  if(stamp!==layoutKey(state.layout))continue;
  if(!selection(target)||!target||!editor(values))throw new Error('La edición local de un Item es demasiado grande o no se puede conservar. Descártala antes de salir.');
  editors.push({selection:clone(target),values:clone(values)});
 }
 if(editors.length>20)throw new Error('Hay más de 20 ediciones locales. Descarta algunas antes de cambiar de pantalla.');
 const result={configurationId:state.layout.configurationId,mapScope:state.mapScope,mapDefinitionId:state.mapDefinitionId,merchantId:state.layout.merchantId,storageId:state.layout.storageId,fingerprint:state.layout.fingerprint,ui:{catalogQuery:state.catalogQuery,catalogGroup:state.catalogGroup,catalogOffset:state.catalogOffset,catalogOpen:state.catalogOpen,focusedSlot:state.focusedSlot,selection:clone(state.selection)},changes:shopOperations(state),editors};
 if(!validRecord(result))throw new Error('No se pudo conservar el contexto de la tienda. Guarda o descarta sus borradores antes de salir.');return result;
}
export function shopNavigationContext(state,previous=null){
 const configurationId=state.access?.configurationId;if(!guid(configurationId))return null;
 const sameConfig=validShopNavigation(previous)&&previous.configurationId===configurationId;
 let records=sameConfig?clone(previous.records):[];
 const current=shopNavigationRecord(state);
 if(current&&state.navigationReadyOwner===scopeKey(current)){records=records.filter(record=>scopeKey(record)!==scopeKey(current));records.push(current);}
 while(records.length>20){const index=records.findIndex(record=>!record.changes.length&&!record.editors.length&&scopeKey(record)!==scopeKey(current??{}));if(index<0)throw new Error('Hay borradores en más de 20 tiendas. Descarta algunos antes de cambiar de pantalla.');records.splice(index,1);}
 const sameMap=sameConfig&&previous.mapScope===state.mapScope&&previous.mapDefinitionId===state.mapDefinitionId;
 return {configurationId,mapScope:state.mapScope,mapDefinitionId:state.mapDefinitionId,mapQuery:state.mapQuery,directoryQuery:state.directoryQuery,directoryOffset:state.directoryOffset,last:current?{merchantId:current.merchantId,storageId:current.storageId,fingerprint:current.fingerprint}:sameMap?previous.last:null,records};
}
export function matchingShopRecord(state,value){return validShopNavigation(value)&&value.records.find(record=>record.configurationId===state.layout?.configurationId&&record.mapScope===state.mapScope&&record.mapDefinitionId===state.mapDefinitionId&&ownerKey(record)===ownerKey(state.layout))||null;}
export function markShopNavigationReady(state){if(state.layout)state.navigationReadyOwner=scopeKey({...state.layout,mapScope:state.mapScope,mapDefinitionId:state.mapDefinitionId});}
export function discardStoredShopScope(state,value){if(!validShopNavigation(value)||!state.layout)return value;const key=scopeKey({...state.layout,mapScope:state.mapScope,mapDefinitionId:state.mapDefinitionId});return {...value,records:value.records.filter(record=>scopeKey(record)!==key)};}
function setValues(state,values){for(const [key,value]of Object.entries(values))setEditorValue(state,key,value);}
function findEntry(state,definitionId,level){
 const entries=catalogEntries(state.catalog.items);const index=entries.findIndex(entry=>entry.id===definitionId&&(!isVariantBox(entry)||entry.defaultLevel===level));
 if(index<0)throw new Error('Un Item del borrador ya no está en el catálogo actual.');state.catalogQuery='';state.catalogGroup='';state.catalogOffset=Math.floor(index/25)*25;selectCatalogEntry(state,entries[index].key);
}
const canonical=changes=>changes.map(change=>stable(change)).sort();
/** Replay on a detached, freshly-read model. Failed replay never partially changes the current UI. */
export async function replayShopRecord(state,record,refreshCapabilities,isCurrent=()=>true){
 if(!validRecord(record)||record.configurationId!==state.layout?.configurationId||record.mapDefinitionId!==state.mapDefinitionId||record.mapScope!==state.mapScope||ownerKey(record)!==ownerKey(state.layout)||record.fingerprint!==state.layout.fingerprint)throw new Error('La tienda cambió. Se descartó su borrador anterior; revisa los valores actuales.');
 const candidate={...createShopState(),session:state.session,layout:clone(state.layout),catalog:clone(state.catalog),phase:'ready'};
 for(const change of record.changes.filter(change=>change.type==='remove')){selectShopItem(candidate,change.itemId);removeSelected(candidate);}
 for(const change of record.changes.filter(change=>change.type==='update')){
  selectShopItem(candidate,change.itemId);setValues(candidate,{level:change.level,quantity:change.quantity,editOptions:change.options!==null,...change.options??{}});await refreshCapabilities(candidate);updateSelected(candidate);
 }
 const moves=record.changes.filter(change=>change.type==='move').map(clone);let attempts=0;
 while(moves.length){
  if(++attempts>moves.length*8+160)throw new Error('No se pudo reconstruir la distribución. Revisa el borrador antes de volver a mover Items.');
  const index=moves.findIndex(change=>{const item=shopItems(candidate).find(item=>item.id===change.itemId);return item&&placementStatus(shopItems(candidate),item,change.itemSlot,candidate.layout.geometry).allowed;});
  if(index>=0){const [change]=moves.splice(index,1);selectShopItem(candidate,change.itemId);if(shopItems(candidate).find(item=>item.id===change.itemId).itemSlot!==change.itemSlot)placeSelection(candidate,change.itemSlot);continue;}
  const item=shopItems(candidate).find(item=>item.id===moves[0].itemId),temporary=item&&Array.from({length:120},(_,slot)=>slot).find(slot=>slot!==item.itemSlot&&placementStatus(shopItems(candidate),item,slot,candidate.layout.geometry).allowed);if(temporary===null||temporary===undefined||temporary===item.itemSlot)throw new Error('No hay una posición temporal para recuperar este arrastre.');selectShopItem(candidate,item.id);placeSelection(candidate,temporary);
 }
 for(const change of record.changes.filter(change=>change.type==='add')){
  findEntry(candidate,change.definitionId,change.level);setValues(candidate,{level:change.level,quantity:change.quantity,...change.options});await refreshCapabilities(candidate);placeSelection(candidate,change.itemSlot,()=>change.clientId);
 }
 if(stable(canonical(shopOperations(candidate)))!==stable(canonical(record.changes)))throw new Error('Las propuestas no coinciden con el borrador original después de consultar sus capacidades.');
 Object.assign(candidate,record.ui);candidate.selection=clone(record.ui.selection);
 if(candidate.selection?.kind==='item'&&!shopItems(candidate).some(item=>item.id===candidate.selection.id)||candidate.selection?.kind==='catalog'&&!catalogPage(candidate).items.some(entry=>entry.key===candidate.selection.key))candidate.selection=null;
 for(const editorRecord of record.editors){
  if(editorRecord.selection.kind==='item'&&!shopItems(candidate).some(item=>item.id===editorRecord.selection.id))continue;
  if(editorRecord.selection.kind==='catalog'&&!catalogEntries(candidate.catalog.items).some(entry=>entry.key===editorRecord.selection.key))continue;
  candidate.editorDrafts[stable([layoutKey(candidate.layout),editorRecord.selection])]=clone(editorRecord.values);
 }
 if(!isCurrent())throw new Error('La tienda o el borrador cambió durante la recuperación.');
 state.drafts[ownerKey(state.layout)]=candidate.drafts[ownerKey(candidate.layout)]??{fingerprint:state.layout.fingerprint,items:clone(state.layout.items),revision:0};
 for(const [key,values]of Object.entries(candidate.editorDrafts))state.editorDrafts[key]=values;
 Object.assign(state,record.ui);state.selection=candidate.selection;state.capabilities=null;state.capabilityKey=null;state.revision++;markShopNavigationReady(state);return true;
}
