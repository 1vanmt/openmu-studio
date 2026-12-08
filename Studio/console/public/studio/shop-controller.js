import {createNavigationState} from './navigation-state.js';
import {createOperationRecovery,recoveryResolved,bindRecoveryPanel} from './operation-recovery.js';
import {validShopNavigation,shopNavigationContext,matchingShopRecord,markShopNavigationReady,replayShopRecord,discardStoredShopScope,shopLocationContext} from './shop-navigation.js';
import {readMapCatalog,mapScopeStatus,mapGuid} from './map-identity-model.js';
import {createPreviewGate} from './model.js';
import {BOX_NAMES} from '../item-variants.js';
import {createShopState,guid,fingerprint,stable,ownerKey,layoutKey,assertLayout,acceptLayout,shopItems,catalogStatus,matchShopCatalogIndex,capabilityReadStatus,capabilityContext,capabilityStamp,shopRequest,editable,discardShopDraft} from './shop-model.js';
import {snapshotStatus,verifyShopPreview,operationMarker,validMarker,verifyShopSaved,verifyShopSavedLayout} from './shop-review.js';
export const SHOP_PENDING_KEY='mu.studio.shop.pending.v1';
export const shopNavigationLocked=state=>['preparing','review','applying','verifying'].includes(state.phase);
export const shopLocked=state=>shopNavigationLocked(state)||state.phase==='uncertain'||!!state.operation||!!state.recovery?.blocked;
const contextQuery=layout=>new URLSearchParams(Object.fromEntries(['configurationId','merchantId','storageId'].map(key=>[key,layout[key]]).concat([['layoutFingerprint',layout.fingerprint]])));
const capabilityQuery=context=>new URLSearchParams(Object.entries(context).filter(([key,value])=>!['catalogFingerprint','searchIndexFingerprint'].includes(key)&&value!==null).map(([key,value])=>[key,String(value)]));
const catalogPageSize=100;
const searchReuseMs=30_000;
const searchCacheLimit=12;
const searchIndexLimit=1000;
const searchLabel=value=>value.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const boxLabels=new Set(BOX_NAMES.map(searchLabel));
function needsCatalog(record){
 return record.changes.some(change=>change.type==='add'||change.type==='update')||
  record.editors.some(editor=>editor.selection.kind==='catalog')||
  record.ui.selection?.kind==='catalog'||
  record.ui.catalogOpen&&(record.ui.catalogGroup!==''||record.ui.catalogOffset>0);
}
function checkCatalogPage(page,source,offset,prior){
 if(!page||!['configurationId','merchantId','storageId'].every(key=>page[key]===source[key])||
    page.layoutFingerprint!==source.fingerprint||!fingerprint(page.catalogFingerprint)||
    prior&&(prior.catalogFingerprint!==page.catalogFingerprint||prior.total!==page.total)||
    !Array.isArray(page.items)||page.items.length>catalogPageSize||page.offset!==offset||page.limit!==catalogPageSize||
    !Number.isInteger(page.total)||page.total<offset+page.items.length||page.total>10000||
    Object.hasOwn(page,'truncated')&&page.truncated!==false){
  throw new Error('El catálogo cambió mientras se leía o está incompleto. Actualiza la tienda.');
 }
}
export function createShopApi(fetcher=(...args)=>fetch(...args)){
 return async(path,body)=>{
  const url=new URL('/api/'+path,'http://studio.local'),queries={'/api/session':[],'/api/world/access':[],'/api/world/catalog':['kind','configurationId','offset','limit'],'/api/world/shops':['configurationId','mapDefinitionId','q','offset','limit'],'/api/world/shops/layout':['configurationId','merchantId'],'/api/world/shops/catalog':['configurationId','merchantId','storageId','layoutFingerprint','q','offset','limit'],'/api/world/shops/capabilities':['configurationId','merchantId','storageId','layoutFingerprint','definitionId','level','optionsJson'],'/api/operations/pending':[],'/api/operations/status':['id'],'/api/operations/reconcile':[],'/api/operations/cancel-preview':[],'/api/history':[],'/api/preview':[],'/api/apply':[]};
  if(typeof path!=='string'||path.startsWith('/')||path.includes('://')||!Object.hasOwn(queries,url.pathname)||[...url.searchParams.keys()].some(key=>!queries[url.pathname].includes(key))||body&&!(url.pathname==='/api/preview'&&body.action==='worldShopAssortment'||['/api/apply','/api/operations/reconcile','/api/operations/cancel-preview'].includes(url.pathname)&&typeof body.id==='string'&&Object.keys(body).length===1)||!body&&['/api/preview','/api/apply','/api/operations/reconcile','/api/operations/cancel-preview'].includes(url.pathname))throw new Error('Operación fuera del editor de tiendas.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{const response=await fetcher(url.pathname+url.search,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,headers:body?{'Content-Type':'application/json'}:undefined,credentials:'same-origin',cache:'no-store',signal:controller.signal});let data;try{data=await response.json();}catch{throw new Error('La respuesta no contiene datos legibles.');}if(!response.ok){const error=new Error(response.status===401?'Tu sesión de Studio venció. Abre el panel actual para entrar y vuelve a consultar.':response.status===428?'Renueva el acceso Administrator de OpenMU y consulta otra vez.':String(data.error??'No se pudo completar la operación.'));error.status=response.status;throw error;}return data;}catch(error){if(error.name==='AbortError')throw new Error('La respuesta tardó demasiado. Comprueba el estado y el Historial antes de repetir.');throw error;}finally{clearTimeout(timer);}
 };
}
export function createShopController({api,state=createShopState(),storage=globalThis.sessionStorage,locationSearch='',onChange=()=>{},onError=()=>{},now=Date.now}){
 let disposed=false,epoch=0,navigation=null,savedNavigation=null,navigationEnabled=false,recovery=null,recoveryInitialized=false,legacyOperation=false,completeCatalogCache=null,catalogRevision=null,searchIndex=null,searchIndexRevision=null;
 const recentSearches=new Map(),tickets={directory:0,layout:0,catalog:0,capabilities:0},gate=createPreviewGate();
 const draw=()=>{if(!disposed){saveNavigation();onChange(state);}},fail=error=>{if([401,403,409,428].includes(error.status)){recentSearches.clear();searchIndex=null;}state.error=error.message;onError(error);},available=()=>{if(disposed||shopNavigationLocked(state)||state.loading)throw new Error('Resuelve la revisión o comprueba el resultado antes de cambiar de tienda.');},same=(key,number,view,owner)=>!disposed&&tickets[key]===number&&epoch===view&&layoutKey(state.layout)===owner;
 function rememberCatalogRevision(revision){
  if(catalogRevision!==revision)recentSearches.clear();
  catalogRevision=revision;
 }
 function clearOfferReads(){
  searchIndex=null;
  Object.assign(state,{catalog:null,catalogLoading:false,catalogProgress:null,catalogMatches:null,catalogSearchState:'idle',capabilities:null,capabilityLoading:false,capabilityKey:null});
 }
 function acceptSearchableLayout(response){
  const {catalogSearchIndex:projection,...layout}=response;
  acceptLayout(state,layout);
  // Display only. The native capabilities call must match this exact catalogue fingerprint.
  const index=projection?{...projection,catalogFingerprint:projection.searchIndexFingerprint,searchIndex:true}:null;
  if(Array.isArray(index?.items)&&index.items.length<=searchIndexLimit&&index.items.every(item=>
   item&&typeof item.name==='string'&&item.name.length>0&&item.name.length<=200&&
   Number.isInteger(item.group)&&Number.isInteger(item.number)&&typeof item.stackable==='boolean')&&catalogStatus(index,layout)){
   searchIndexRevision=index.catalogFingerprint;
   searchIndex={index,receivedAt:now(),owner:layoutKey(layout)};
  }
 }
 function freshSearchIndex(owner){
  const age=searchIndex?now()-searchIndex.receivedAt:Infinity;
  return searchIndex?.owner===owner&&age>=0&&age<searchReuseMs&&searchIndex.index.catalogFingerprint===searchIndexRevision?searchIndex.index:null;
 }
 function navigationWarning(error){state.persistenceWarning=error.message??String(error);onError(error);}
 function saveNavigation(){
  if(!navigation||!navigationEnabled)return true;
  try{const value=shopNavigationContext(state,savedNavigation);if(!value)return;const saved=navigation.set('shops',value);const dirty=value.records.some(record=>record.changes.length||record.editors.length);state.persistenceError=!saved&&dirty;if(saved){savedNavigation=value;state.persistenceWarning='';}return !state.persistenceError;}
  catch(error){state.persistenceError=true;navigationWarning(error);return false;}
 }
 function ensureRecovery(){
  if(recovery)return recovery;
  const owner=state.session?.ownerId;if(typeof owner!=='string'||!/^[a-f0-9]{64}$/.test(owner))throw new Error('Actualiza la sesión de Studio para comprobar operaciones antes de guardar.');
  recovery=createOperationRecovery({api,storage,ownerId:owner,onChange:()=>draw()});state.recovery=recovery;return recovery;
 }
 async function mutationAvailable(){available();const checker=ensureRecovery();if(!recoveryInitialized){await checker.initialize();recoveryInitialized=true;}available();if(state.navigationRecoveryPending||state.operation||state.phase==='uncertain'||checker.blocked)throw new Error('Comprueba el resultado pendiente antes de preparar otro cambio.');}
 async function freshCapabilities(candidate){
  const context=capabilityContext(candidate),owner=layoutKey(state.layout),view=epoch;
  if(!context)throw new Error('No se pudo comprobar el Item del borrador.');
  const params=capabilityQuery(context);
  const result=await api('world/shops/capabilities?'+params);
  if(disposed||view!==epoch||owner!==layoutKey(state.layout))throw new Error('La tienda cambió mientras se recuperaba el borrador.');
  const catalogueField=candidate.catalog?.searchIndex?'searchIndexFingerprint':'catalogFingerprint';
  if(!['configurationId','merchantId','storageId','layoutFingerprint','definitionId','level'].every(key=>result[key]===context[key])||!fingerprint(result.catalogFingerprint)||result[catalogueField]!==candidate.catalog?.catalogFingerprint||typeof result.selectedValid!=='boolean'||stable(result.selectedOptions)!==stable(JSON.parse(context.optionsJson))||!capabilityReadStatus(result.capabilities))throw new Error('No se pudieron renovar las capacidades del Item guardado en el borrador.');
  candidate.capabilities={...result.capabilities,...context,catalogFingerprint:result.catalogFingerprint,selectedValid:result.selectedValid,selectedOptions:result.selectedOptions,selectedItem:result.selectedItem,dimensions:result.dimensions,selectedOptionLinks:result.capabilities.selectedOptionLinks??result.selectedOptionLinks};candidate.capabilityKey=capabilityStamp(candidate);
 }
 async function restoreDraft(){
  const view=epoch,owner=layoutKey(state.layout),revision=state.revision,current=()=>!disposed&&view===epoch&&owner===layoutKey(state.layout)&&revision===state.revision;
  const record=matchingShopRecord(state,savedNavigation);if(!record){state.navigationRecoveryPending=false;state.draftRestoreWarning='';markShopNavigationReady(state);return;}
  if(record.fingerprint!==state.layout.fingerprint){savedNavigation=discardStoredShopScope(state,savedNavigation);state.navigationRecoveryPending=false;state.draftRestoreWarning='';markShopNavigationReady(state);state.message='La tienda cambió. Su borrador anterior se descartó; revisa los valores actuales.';return;}
  if(recovery?.blocked||state.operation){state.navigationRecoveryPending=true;state.message='El borrador sigue conservado. Comprueba la operación pendiente antes de recuperarlo.';return;}
  try{
   const needCatalog=needsCatalog(record);
   if(needCatalog&&!catalogStatus(state.catalog,state.layout))throw new Error('No se completó la lectura del catálogo.');
   await replayShopRecord(state,record,freshCapabilities,current);
   if(disposed||view!==epoch||owner!==layoutKey(state.layout))return;
   state.navigationRecoveryPending=false;
   state.draftRestoreWarning='';
   state.message=record.changes.length||record.editors.length?(needCatalog?'Borrador recuperado con el surtido, catálogo y capacidades actuales.':'Borrador recuperado con el surtido actual.'):'Tienda recuperada con una lectura nueva.';
  }
  catch(error){if(!current())return;state.navigationRecoveryPending=true;state.draftRestoreWarning=error.message+' El borrador original sigue conservado; puedes descartarlo expresamente.';onError(error);}
 }
 async function directory(query='',offset=0){
  available();if(state.mapScope==='choose'){state.directory=null;draw();return null;}
  const ticket=++tickets.directory,configurationId=state.access?.configurationId,mapDefinitionId=state.mapDefinitionId,catalogFingerprint=state.maps?.catalogFingerprint;
  state.directoryQuery=String(query).slice(0,60);state.directoryOffset=offset;state.directoryLoading=true;draw();
  try{
   const params=new URLSearchParams({configurationId,q:state.directoryQuery,offset:String(offset),limit:'25'});if(mapDefinitionId)params.set('mapDefinitionId',mapDefinitionId);
   const page=await api('world/shops?'+params);if(disposed||ticket!==tickets.directory||configurationId!==state.access?.configurationId||mapDefinitionId!==state.mapDefinitionId)return null;
   if(page.configurationId!==configurationId||!Array.isArray(page.items)||page.items.length>25||page.offset!==offset||page.limit!==25||!Number.isInteger(page.total)||page.total>10000||page.total<offset+page.items.length||page.items.some(row=>!guid(row.id))||new Set(page.items.map(row=>row.id)).size!==page.items.length)throw new Error('La lista de tiendas está incompleta o cambió de configuración.');
   if(mapDefinitionId&&!mapScopeStatus(page,{configurationId,mapDefinitionId,catalogFingerprint}).ready)throw new Error('La lista de tiendas no confirma el mapa seleccionado.');
   if(page.items.some(row=>!guid(row.storageId)||!row.locations||!Array.isArray(row.locations.items)||row.locations.items.length>100||!Number.isInteger(row.locations.total)||row.locations.total<row.locations.items.length||row.locations.truncated!==(row.locations.total>row.locations.items.length)||typeof row.sharedAcrossMaps!=='boolean'||!Number.isInteger(row.locationMapCount)||row.locationMapCount<0||row.sharedAcrossMaps!==(row.locationMapCount>1)||mapDefinitionId&&row.locations.total<1||new Set(row.locations.items.map(location=>location.spawnId)).size!==row.locations.items.length||row.locations.items.some(location=>!mapGuid(location.spawnId)||!mapGuid(location.mapDefinitionId)||location.storageId!==row.storageId||location.monsterDefinitionId!==row.id||mapDefinitionId&&location.mapDefinitionId!==mapDefinitionId)))throw new Error('Las ubicaciones de las tiendas están incompletas o no corresponden al mapa y NPC elegidos. Actualiza.');
   state.directory=page;return page;
  }catch(error){if(!disposed&&ticket===tickets.directory){state.directory=null;fail(error);}return null;}
  finally{if(!disposed&&ticket===tickets.directory){state.directoryLoading=false;draw();}}
 }
 async function maps(){
  const configurationId=state.access?.configurationId,view=epoch;
  const result=await readMapCatalog(api,configurationId,()=>!disposed&&epoch===view&&state.access?.configurationId===configurationId);
  if(!result)return null;state.maps=result;draw();return result;
 }
 async function refreshMaps(){
  available();if(!saveNavigation())throw new Error('No se pudo conservar el borrador. Descártalo antes de cambiar de mapa o tienda.');const view=++epoch;tickets.directory++;tickets.layout++;gate.invalidate();state.loading=true;state.maps=null;state.directory=null;state.navigationReadyOwner=null;state.draftRestoring=false;state.layout=null;clearOfferReads();state.selection=null;state.mapDefinitionId=null;state.mapScope='choose';state.error=null;state.phase='idle';draw();
  try{const access=await api('world/access');if(disposed||view!==epoch)return null;if(!guid(access.configurationId))throw new Error('No se pudo comprobar la configuración activa.');state.access=access;return await maps();}
  catch(error){if(!disposed&&view===epoch)fail(error);return null;}finally{if(!disposed&&view===epoch){state.loading=false;draw();}}
 }

 async function selectMap(value){
  available();if(!saveNavigation())throw new Error('No se pudo conservar el borrador. Descártalo antes de cambiar de mapa o tienda.');const map=state.maps?.items.find(row=>row.id===value);if(value&&value!=='all'&&!map)throw new Error('Elige un mapa de la lista actual.');
  epoch++;tickets.directory++;tickets.layout++;gate.invalidate();state.mapDefinitionId=map?.id??null;state.mapScope=map?'map':value==='all'?'all':'choose';state.directory=null;state.directoryQuery='';state.directoryOffset=0;state.navigationReadyOwner=null;state.draftRestoring=false;state.layout=null;clearOfferReads();state.selection=null;state.review=null;state.placing=false;state.catalogOpen=false;state.showDirectory=true;state.error=null;state.message='';state.phase='idle';state.directoryLoading=false;draw();return directory();
 }
 async function readCatalogPage(source,offset,query=''){
  const params=contextQuery(source);
  params.set('offset',String(offset));
  params.set('limit',String(catalogPageSize));
  if(query)params.set('q',query);
  return await api('world/shops/catalog?'+params);
 }
 async function catalog(){
  if(!state.layout)return null;
  const ticket=++tickets.catalog,view=epoch,owner=layoutKey(state.layout),source=structuredClone(state.layout);
  const current=()=>same('catalog',ticket,view,owner);
  state.catalogLoading=true;
  state.catalogProgress={read:0,total:null};
  state.catalog=null;
  state.catalogMatches=null;
  state.catalogSearchState='idle';
  draw();
  try{
   const index=freshSearchIndex(owner);
   if(index){
    state.catalog=index;
    state.catalogProgress={read:index.total,total:index.total};
    return index;
   }
   const rows=[];
   let first=null;
   for(let offset=0;offset<10000;offset+=catalogPageSize){
    const page=await readCatalogPage(source,offset);
    if(!current())return null;
    checkCatalogPage(page,source,offset,first);
    rememberCatalogRevision(page.catalogFingerprint);
   const cached=completeCatalogCache;
   if(!first&&cached?.configurationId===source.configurationId&&cached.catalogFingerprint===page.catalogFingerprint&&
      cached.items.length===page.total&&stable(cached.items.slice(0,catalogPageSize))===stable(page.items)){
    const combined={...page,items:structuredClone(cached.items),truncated:false};
    if(!catalogStatus(combined,source))throw new Error('El catálogo no contiene definiciones completas y únicas.');
    state.catalog=combined;
    state.catalogProgress={read:page.total,total:page.total};
    return combined;
   }
    first??=page;
    rows.push(...page.items);
    state.catalogProgress={read:rows.length,total:page.total};
    draw();
    if(rows.length===page.total){
     const combined={...page,items:rows,offset:0,truncated:false};
     if(!catalogStatus(combined,source))throw new Error('El catálogo no contiene definiciones completas y únicas.');
     state.catalog=combined;
     completeCatalogCache={configurationId:source.configurationId,catalogFingerprint:combined.catalogFingerprint,items:structuredClone(rows)};
     return combined;
    }
    if(page.items.length!==catalogPageSize)throw new Error('Faltan páginas del catálogo.');
   }
   throw new Error('El catálogo excede el límite de lectura del editor.');
  }catch(error){
   if(current())fail(error);
   return null;
  }finally{
   if(current()){state.catalogLoading=false;draw();}
  }
 }
 async function searchCatalog(query){
  if(!state.layout||state.catalogLoading)return null;
  const ticket=++tickets.catalog,view=epoch,owner=layoutKey(state.layout),source=structuredClone(state.layout);
  const current=()=>same('catalog',ticket,view,owner);
  const title=String(query).trim().slice(0,60);
  state.catalogQuery=title;
  state.catalogOffset=0;
  state.catalogMatches=null;
  state.catalogSearchState=title.length<2?'idle':'loading';
  state.error=null;
  if(state.selection?.kind==='catalog'){
   state.selection=null;
   state.placing=false;
   state.capabilities=null;
   state.capabilityKey=null;
   state.capabilityLoading=false;
  }
  if(title.length<2){draw();return null;}
  try{
   const index=freshSearchIndex(owner);
   if(index){
    state.catalogMatches=matchShopCatalogIndex(index,title,state.catalogGroup);
    state.catalogSearchState='ready';
    return state.catalogMatches;
   }
   const label=searchLabel(title);
   const search=boxLabels.has(label)||/\b(kundun|kundum)\b/.test(label)?'Box of Luck':title;
   const searchKey=JSON.stringify([state.session?.ownerId,owner,search]);
   const recent=recentSearches.get(searchKey);
   const age=recent?now()-recent.receivedAt:Infinity;
   const reused=!!recent&&age>=0&&age<searchReuseMs&&recent.page.catalogFingerprint===catalogRevision;
   if(!reused)draw();
   const page=reused?recent.page:await readCatalogPage(source,0,search);
   if(!current())return null;
   checkCatalogPage(page,source,0,null);
   rememberCatalogRevision(page.catalogFingerprint);
   if(page.total>catalogPageSize){
    state.catalogSearchState='refine';
    return null;
   }
   const matches={...page,query:title,truncated:false};
   if(!catalogStatus(matches,source))throw new Error('El catálogo no contiene definiciones completas y únicas.');
   if(!reused&&matches.items.length){
    recentSearches.delete(searchKey);
    if(recentSearches.size>=searchCacheLimit)recentSearches.delete(recentSearches.keys().next().value);
    recentSearches.set(searchKey,{page,receivedAt:now()});
   }
   state.catalogMatches=matches;
   state.catalogSearchState='ready';
   return matches;
  }catch(error){
   if(current()){state.catalogSearchState='error';fail(error);}
   return null;
  }finally{
   if(current())draw();
  }
 }
 async function capabilities(){
  const context=capabilityContext(state);
  if(!context||state.selection.kind==='catalog'&&!context.catalogFingerprint&&!context.searchIndexFingerprint)return;
  const ticket=++tickets.capabilities,view=epoch,owner=layoutKey(state.layout),stamp=capabilityStamp(state);
  state.capabilityLoading=true;state.capabilities=null;state.capabilityKey=null;draw();
  try{
   const params=capabilityQuery(context);
   const result=await api('world/shops/capabilities?'+params);
   if(!same('capabilities',ticket,view,owner)||stamp!==capabilityStamp(state))return null;
   if(!['configurationId','merchantId','storageId','layoutFingerprint','definitionId','level'].every(key=>result[key]===context[key])||
    !fingerprint(result.catalogFingerprint)||typeof result.selectedValid!=='boolean'||stable(result.selectedOptions)!==stable(JSON.parse(context.optionsJson))||
    !capabilityReadStatus(result.capabilities))throw new Error('Las capacidades pertenecen a otro Item o lectura.');
   rememberCatalogRevision(result.catalogFingerprint);
   searchIndexRevision=result.searchIndexFingerprint??null;
   if(context.catalogFingerprint!=null&&result.catalogFingerprint!==context.catalogFingerprint||
      context.searchIndexFingerprint!=null&&result.searchIndexFingerprint!==context.searchIndexFingerprint){
    state.catalog=null;state.catalogMatches=null;state.catalogSearchState='idle';state.selection=null;state.placing=false;
    fail(new Error('El catálogo cambió. Busca el Item de nuevo antes de continuar.'));
    return null;
   }
   state.capabilities={...result.capabilities,...context,catalogFingerprint:result.catalogFingerprint,selectedValid:result.selectedValid,selectedOptions:result.selectedOptions,selectedItem:result.selectedItem,dimensions:result.dimensions,selectedOptionLinks:result.capabilities.selectedOptionLinks??result.selectedOptionLinks};
   state.capabilityKey=stamp;
   return state.capabilities;
  }catch(error){
   if(same('capabilities',ticket,view,owner)&&stamp===capabilityStamp(state))fail(error);
   return null;
  }finally{
   if(same('capabilities',ticket,view,owner)){state.capabilityLoading=false;draw();}
  }
 }
 async function openMerchant(merchantId,{closeDirectory=false}={}){available();if(!saveNavigation())throw new Error('No se pudo conservar el borrador. Descártalo antes de cambiar de mapa o tienda.');if(!guid(merchantId))throw new Error('Elige una tienda de la lista.');const selectedMerchant=state.directory?.items.find(row=>row.id===merchantId),retained=state.layout?.merchantId===merchantId&&state.layout?.configurationId===state.access?.configurationId?state.layout:null,expectedStorageId=selectedMerchant?.storageId??retained?.storageId;if(state.mapScope==='map'&&(!mapScopeStatus(state.directory,{configurationId:state.access?.configurationId,mapDefinitionId:state.mapDefinitionId,catalogFingerprint:state.maps?.catalogFingerprint}).ready||!selectedMerchant&&!retained))throw new Error('La tienda no está en la lista consultada de este mapa. Actualiza la lista antes de abrirla.');const ticket=++tickets.layout,view=++epoch;gate.invalidate();state.loading=true;state.navigationRecoveryPending=true;state.phase='loading';state.error=null;state.review=null;state.navigationReadyOwner=null;state.draftRestoring=true;state.layout=null;clearOfferReads();state.catalogOpen=false;state.selection=null;state.placing=false;draw();try{const access=await api('world/access');if(disposed||ticket!==tickets.layout||view!==epoch)return null;if(!guid(access.configurationId))throw new Error('No se pudo comprobar la configuración activa.');if(state.access?.configurationId!==access.configurationId){state.access=access;state.maps=null;state.mapDefinitionId=null;state.mapScope='choose';state.directory=null;state.directoryQuery='';state.directoryOffset=0;throw new Error('La configuración cambió. Actualiza los mapas y elige de nuevo la tienda.');}state.access=access;const layout=await api('world/shops/layout?'+new URLSearchParams({configurationId:access.configurationId,merchantId}));if(disposed||ticket!==tickets.layout||view!==epoch)return null;assertLayout(layout);snapshotStatus(layout);if(layout.configurationId!==access.configurationId||layout.merchantId!==merchantId||expectedStorageId&&layout.storageId!==expectedStorageId)throw new Error('La lectura pertenece a otra tienda o su surtido cambió desde el directorio.');acceptSearchableLayout(layout);if(closeDirectory)state.showDirectory=false;state.phase='ready';state.loading=false;draw();
   const record=matchingShopRecord(state,savedNavigation);
   if(record?.fingerprint===layout.fingerprint&&needsCatalog(record))await catalog();
   if(disposed||ticket!==tickets.layout||view!==epoch)return null;
   await restoreDraft();
   if(disposed||ticket!==tickets.layout||view!==epoch)return null;
   state.draftRestoring=false;
   draw();
   if(!state.catalog&&!state.navigationRecoveryPending&&state.catalogOpen&&state.catalogQuery.trim().length>=2)await searchCatalog(state.catalogQuery);
   if(disposed||ticket!==tickets.layout||view!==epoch)return null;
   // A clean assortment can be consulted before asking OpenMU for editable values.
   if(!state.navigationRecoveryPending&&(state.selection?.kind==='catalog'||
    record?.fingerprint===layout.fingerprint&&(record.changes.length||record.editors.length)))await capabilities();
   return !disposed&&ticket===tickets.layout&&view===epoch?layout:null;}catch(error){if(!disposed&&ticket===tickets.layout&&view===epoch){state.phase='idle';fail(error);}return null;}finally{if(!disposed&&ticket===tickets.layout&&view===epoch){state.loading=false;state.draftRestoring=false;draw();}}}
 function invalidate(){if(shopLocked(state))throw new Error('Cancela la revisión antes de editar el borrador.');gate.invalidate();state.review=null;state.revision++;state.error=null;draw();}
 async function prepare(){await mutationAvailable();const body=shopRequest(state),source=structuredClone(state.layout),expected=structuredClone(shopItems(state)),key=layoutKey(source)+':'+state.revision,ticket=gate.begin(key,body);state.phase='preparing';state.error=null;draw();try{const result=await api('preview',body);if(disposed)return null;const fields=verifyShopPreview(result,body,source,expected);if(!gate.accept(ticket,result,body,layoutKey(state.layout)+':'+state.revision,body,fields))throw new Error('La tienda o el borrador cambió durante la revisión.');state.review={result,body,fields,key};state.phase='review';return result;}catch(error){gate.invalidate();state.review=null;state.phase='ready';fail(error);return null;}finally{draw();}}
 function cancelReview(){if(state.phase!=='review')return;const id=state.review?.result.id;if(id)void api('operations/cancel-preview',{id}).catch(()=>{});gate.invalidate();state.review=null;state.phase='ready';state.message='Revisión cancelada. Tu borrador se conserva.';draw();}
 function modernMarker(receipt){
  if(receipt?.scope!=='world'||receipt.request?.action!=='worldShopAssortment'||recoveryResolved(receipt))return null;
  const marker=operationMarker(receipt.review,receipt.request);if(!validMarker(marker))throw new Error('La comprobación pendiente de Tiendas necesita revisión manual.');return marker;
 }
 async function reconcile(resolvedReceipt=null){
  if(state.phase==='applying'||state.phase==='verifying')return;
  if(!state.operation){const receipt=resolvedReceipt??await ensureRecovery().reconcile();if(receipt&&recoveryResolved(receipt)){await ensureRecovery().initialize();draw();return true;}draw();return false;}
  const marker=state.operation;if(!validMarker(marker))throw new Error('La comprobación pendiente necesita revisión manual. No repitas el cambio.');
  state.phase='verifying';state.error=null;draw();
  try{
   let receipt=null;if(!legacyOperation){receipt=resolvedReceipt?.id===marker.operationId?resolvedReceipt:await ensureRecovery().reconcile(marker.operationId);if(!receipt||!recoveryResolved(receipt))throw new Error(recovery.error??'El servidor aún no acredita el resultado. No repitas el cambio.');}
   const layout=await api('world/shops/layout?'+new URLSearchParams({configurationId:marker.configurationId,merchantId:marker.merchantId}));
   if(legacyOperation){const history=await api('history');verifyShopSaved(layout,history,marker);if(!storage?.removeItem)throw new Error('No se pudo cerrar la comprobación anterior.');storage.removeItem(SHOP_PENDING_KEY);if(storage.getItem(SHOP_PENDING_KEY)!==null)throw new Error('La comprobación anterior no se pudo cerrar.');legacyOperation=false;}
   else if(!['not_submitted','manual'].includes(receipt.resolution))verifyShopSavedLayout(layout,marker);else{assertLayout(layout);snapshotStatus(layout);if(ownerKey(layout)!==ownerKey(marker))throw new Error('La lectura corresponde a otra tienda.');}
   const showSaved=!!state.layout&&ownerKey(state.layout)===ownerKey(marker),browsedCatalog=!!state.catalog,quickLookup=!!state.catalogMatches;gate.acknowledgeRead();state.operation=null;state.review=null;delete state.drafts[ownerKey(marker)];
   if(showSaved){state.navigationReadyOwner=null;clearOfferReads();acceptSearchableLayout(layout);}state.phase=state.layout?'ready':'idle';state.message=receipt?.resolution==='not_submitted'?'La operación no se envió. Consulta el surtido actual antes de otra revisión.':receipt?.resolution==='manual'?'Un Administrator resolvió la operación manualmente. Consulta el surtido actual antes de otra revisión.':'Guardado confirmado en la tienda y en el registro de la operación. Falta comprobar su carga en el canal.';
   await ensureRecovery().initialize();if(showSaved){if(browsedCatalog)await catalog();await restoreDraft();if(quickLookup&&state.catalogOpen)await searchCatalog(state.catalogQuery);await capabilities();}return true;
  }catch(error){state.phase='uncertain';fail(error);return false;}finally{draw();}
 }
 async function apply(){
  if(state.session?.preview===true||state.phase!=='review'||state.operation||ensureRecovery().blocked)return;
  const review=state.review;let pending;
  try{pending=gate.consume(review.key,review.body);state.operation=operationMarker(review.result,review.body);if(!validMarker(state.operation))throw new Error('La revisión de Tiendas no ofrece una comprobación válida.');}
  catch(error){gate.finish();state.review=null;state.phase='ready';fail(error);draw();return;}
  state.review=null;state.phase='applying';draw();
  try{await ensureRecovery().submit(pending.result.id);gate.finish();state.phase='uncertain';await reconcile();}
  catch(error){gate.finish(true);state.phase='uncertain';fail(error);}finally{draw();}
 }
 async function restoreContext(value){
  if(!validShopNavigation(value)||value.configurationId!==state.access?.configurationId){if(value)navigation?.remove('shops');savedNavigation=null;return;}
  savedNavigation=value;state.mapQuery=value.mapQuery;
  const map=value.mapScope==='map'?state.maps?.items.find(row=>row.id===value.mapDefinitionId):null;
  if(value.mapScope==='map'&&!map){savedNavigation=null;navigation?.remove('shops');state.message='El mapa recordado ya no está en esta configuración. Elige otro.';return;}
  state.mapScope=value.mapScope;state.mapDefinitionId=map?.id??null;if(value.mapScope==='choose')return;
  const last=value.last;let row=null,view=epoch;const current=()=>!disposed&&view===epoch&&state.access?.configurationId===value.configurationId&&state.mapDefinitionId===(map?.id??null)&&state.mapScope===value.mapScope;
  // Establish placement with fresh unfiltered pages before reopening a stored merchant.
  if(last){for(let offset=0;offset<10000;offset+=25){const page=await directory('',offset);if(!page||!current())return;row=page.items.find(item=>item.id===last.merchantId&&item.storageId===last.storageId);if(row||offset+page.items.length>=page.total)break;}if(row){const opening=openMerchant(row.id);view=epoch;const opened=await opening;if(!opened||!current())return;}else state.message='La tienda recordada ya no tiene una ubicación comprobable en este mapa. Elige otra tienda.';}
  if(!current())return;await directory(value.directoryQuery,value.directoryOffset);if(!current())return;if(!state.layout&&state.directory?.items.length===0&&value.directoryOffset>0)await directory(value.directoryQuery,0);
 }
 async function openLinkedContext(target){
  if(target.configurationId!==state.access?.configurationId)throw new Error('El enlace pertenece a otra configuración. Elige el mapa en la configuración actual.');
  const map=target.mapScope==='map'?state.maps?.items.find(row=>row.id===target.mapDefinitionId):null;
  if(target.mapScope==='map'&&!map)throw new Error('El mapa del enlace ya no está en esta configuración. Elige otro mapa.');
  state.mapScope=target.mapScope;state.mapDefinitionId=map?.id??null;state.mapQuery='';state.directoryQuery='';state.directoryOffset=0;
  const view=epoch,current=()=>!disposed&&view===epoch&&state.access?.configurationId===target.configurationId&&state.mapDefinitionId===target.mapDefinitionId&&state.mapScope===target.mapScope;
  let found=null,total=null;const seen=new Set();
  for(let offset=0;offset<10000;offset+=25){
   const page=await directory('',offset);if(!page||!current())return;
   if(total!==null&&page.total!==total||page.items.some(row=>seen.has(row.id)))throw new Error('Las tiendas cambiaron durante la consulta. Actualiza el mapa antes de abrir.');
   total=page.total;page.items.forEach(row=>seen.add(row.id));
   found=page.items.find(row=>row.id===target.merchantId);
   if(found||offset+page.items.length>=page.total)break;
   if(page.items.length!==25)throw new Error('Faltan tiendas en la consulta. Actualiza el mapa antes de abrir.');
  }
  if(!current())return;
  if(!found||found.storageId!==target.storageId)throw new Error('La tienda del enlace ya no corresponde a este mapa y surtido. Elige un NPC de la lista actual.');
  await openMerchant(found.id,{closeDirectory:true});
 }
 async function initialize(){
  try{
   const raw=storage?.getItem(SHOP_PENDING_KEY);if(raw){legacyOperation=true;try{state.operation=raw.length<=4096?JSON.parse(raw):{};}catch{state.operation={};}state.phase='uncertain';}
   const [session,access]=await Promise.all([api('session'),api('world/access')]);if(disposed)return;state.session=session;state.access=access;
   ensureRecovery();navigation=createNavigationState({storage,owner:session.ownerId,onError:navigationWarning});const stored=navigation.get('shops');
   await recovery.initialize();recoveryInitialized=true;if(!legacyOperation)state.operation=modernMarker(recovery.current);
   await maps();if(legacyOperation){state.message='Hay una comprobación anterior de Tiendas en esta pestaña. Se conserva hasta cotejar tienda e Historial.';if(validMarker(state.operation))await reconcile();}
   else if(state.operation)state.phase='uncertain';
   savedNavigation=validShopNavigation(stored)&&stored.configurationId===access.configurationId?stored:null;
   const target=shopLocationContext(locationSearch);if(target)await openLinkedContext(target);else await restoreContext(stored);
   navigationEnabled=true;saveNavigation();
  }catch(error){
   if(!disposed){
    if(!state.access&&[401,428].includes(error.status))state.accessStatus=error.status;
    fail(error);
    navigationEnabled=!!navigation;
   }
  }finally{draw();}
 }
 function discardSavedDraft(){if(!state.layout)return;discardShopDraft(state);savedNavigation=discardStoredShopScope(state,savedNavigation);state.navigationRecoveryPending=false;state.draftRestoreWarning='';markShopNavigationReady(state);state.persistenceWarning='';state.persistenceError=false;saveNavigation();draw();}
 function bindRecovery(root){return bindRecoveryPanel(root,ensureRecovery(),{onResolved:async receipt=>{if(receipt.request?.action==='worldShopAssortment'){if(!state.operation)state.operation=operationMarker(receipt.review,receipt.request);await reconcile(receipt);}else{await recovery.initialize();draw();}},onError:fail});}

 return {state,initialize,saveNavigation,discardSavedDraft,bindRecovery,directory,maps,refreshMaps,selectMap,openMerchant,catalog,searchCatalog,capabilities,invalidate,prepare,cancelReview,apply,reconcile,render:draw,dispose(){disposed=true;epoch++;gate.invalidate();for(const key of Object.keys(tickets))tickets[key]++;}};
}
