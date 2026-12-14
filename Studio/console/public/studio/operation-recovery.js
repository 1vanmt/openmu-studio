// This module never restores an armed preview or retries a game mutation.
import {worldMapAction,verifyWorldPreview} from './world-model.js';
import {gameDataAction} from './game-data-model.js';
export const RECOVERY_KEY='mu.studio.operation.pending.v2';
export const LEGACY_SHOP_KEY='mu.studio.shop.pending.v1';
const operationId=value=>typeof value==='string'&&/^[a-f0-9]{48}$/.test(value);
export async function discardPreparedPreview(id,fetcher=fetch){
 if(!operationId(id))return;
 // Closing the dialog is local even when the server is unreachable. The receipt then expires.
 try{await fetcher('/api/operations/cancel-preview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),credentials:'same-origin',keepalive:true});}catch{}
}
const ownerId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const scopes=['items','characterManagement','world'];
const states=['prepared','dispatched','applied','uncertain','resolved'];
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const validIdentity=value=>plain(value)&&['accountName','characterName'].every(key=>typeof value[key]==='string'&&/^[a-zA-Z0-9]{3,10}$/.test(value[key]))&&guid(value.accountId)&&guid(value.characterId);
export function recoveryReceipt(value,owner){
 if(!plain(value)||value.schemaVersion!==1||!operationId(value.id)||value.ownerId!==owner||!scopes.includes(value.scope)||!states.includes(value.status)||!plain(value.request)||!plain(value.review)||value.review.id!==value.id||value.review.scope!==value.scope||typeof value.review.title!=='string'||!value.review.title.trim()||typeof value.createdAt!=='string'||!Number.isFinite(Date.parse(value.createdAt))||typeof value.updatedAt!=='string'||!Number.isFinite(Date.parse(value.updatedAt))||JSON.stringify(value).length>262144)throw new Error('La comprobación recibida no corresponde a esta operación y acceso. No repitas el cambio.');
 if(value.status==='resolved'&&!['applied','receipt_confirmed_live','manual'].includes(value.resolution)||(value.resolution==='manual')!==(value.manual!==undefined)||value.manual!==undefined&&(!plain(value.manual)||!['applied','not_applied'].includes(value.manual.outcome))||value.status==='prepared'&&value.resolution!==undefined&&value.resolution!=='not_submitted'||!['resolved','prepared'].includes(value.status)&&value.resolution!==undefined)throw new Error('La resolución no acredita el estado de esta operación.');
 if(value.scope==='world'){
  if(!guid(value.configurationId)||!guid(value.principalId)||value.configurationId!==value.review.configurationId||value.request.configurationId!==value.configurationId)throw new Error('La comprobación no confirma la configuración y el administrador originales.');
  if(worldMapAction(value.request.action)&&(!guid(value.mapDefinitionId)||value.mapDefinitionId!==value.request.mapDefinitionId||value.mapDefinitionId!==value.review.mapDefinitionId))throw new Error('La comprobación no confirma el mapa del cambio.');
  if(worldMapAction(value.request.action)&&value.request.action!=='worldSpawn'||['worldKundun','worldBoxRewards'].includes(value.request.action))verifyWorldPreview(value.review,value.request);
 }else if(!validIdentity(value.identity)||value.identity.characterName!==value.request.characterName)throw new Error('La comprobación no confirma la cuenta y el personaje originales.');
 const inspect=(node,depth=0)=>depth<=30&&(node===null||typeof node!=='object'||Object.keys(node).every(key=>!/confirmationtoken|cookie|password|secret|sessionid|apikey/i.test(key)&&inspect(node[key],depth+1)));
 if(!inspect(value))throw new Error('La comprobación incluye datos de acceso que no deben llegar a Studio.');
 return value;
}
export const recoveryResolved=value=>value?.status==='resolved'&&['applied','receipt_confirmed_live','manual'].includes(value.resolution)||value?.status==='prepared'&&value.resolution==='not_submitted';
export function recoveryLocation(receipt){
 if(receipt?.request?.action==='worldShopAssortment')return '/studio/shops/';
 if(receipt?.scope==='world'&&receipt?.request?.action==='worldGameRules')return '/studio/rules/';
 if(receipt?.scope==='world'&&gameDataAction(receipt?.request?.action))return '/studio/game-data/';
 if(receipt?.scope==='world')return '/studio/world/';
 const identity=receipt?.identity;
 if(identity&&/^[a-zA-Z0-9]{3,10}$/.test(identity.accountName??'')&&/^[a-zA-Z0-9]{3,10}$/.test(identity.characterName??'')){
  const path=receipt.scope==='characterManagement'?'/studio/character/':'/studio/';
  return path+'?'+new URLSearchParams({account:identity.accountName,name:identity.characterName});
 }
 return '/studio/';
}
export function createOperationRecovery({api,storage=globalThis.sessionStorage,ownerId:owner,onChange=()=>{}}){
 if(typeof api!=='function'||!ownerId(owner))throw new Error('Actualiza la sesión de Studio para comprobar sus operaciones.');
 let records=[],error=null,reading=false,sending=false,storageFailed=false,unknown=true,markerIds=[],legacyPending=false;
 const changed=()=>onChange();
 function save(ids){
  if(!storage?.setItem||!storage?.getItem||!storage?.removeItem)throw new Error('El navegador no permite conservar la comprobación. No se enviará ningún cambio.');
  if(ids.length===0){storage.removeItem(RECOVERY_KEY);if(storage.getItem(RECOVERY_KEY)!==null)throw new Error('No se pudo cerrar la comprobación guardada.');return;}
  const raw=JSON.stringify({schemaVersion:1,ownerId:owner,ids:[...new Set(ids)]});
  storage.setItem(RECOVERY_KEY,raw);
  if(storage.getItem(RECOVERY_KEY)!==raw)throw new Error('No se pudo conservar la comprobación de esta pestaña.');
 }
 function load(){
  if(!storage?.getItem)throw new Error('No se puede leer la comprobación guardada de esta pestaña.');
  if(storage.getItem(LEGACY_SHOP_KEY)){legacyPending=true;throw new Error('Hay una comprobación anterior de Tiendas en esta pestaña. Ábrela para revisar su resultado; no se borró ni se repetirá.');}
  const raw=storage.getItem(RECOVERY_KEY);if(!raw)return [];
  if(raw.length>4096)throw new Error('La comprobación guardada necesita revisión manual.');
  const value=JSON.parse(raw);
  if(!plain(value)||Object.keys(value).sort().join(',')!=='ids,ownerId,schemaVersion'||value.schemaVersion!==1||value.ownerId!==owner||!Array.isArray(value.ids)||value.ids.length<1||value.ids.length>10||value.ids.some(id=>!operationId(id))||new Set(value.ids).size!==value.ids.length)throw new Error('Hay una comprobación de otro acceso o no legible en esta pestaña. No se borró ni se repetirá.');
  return value.ids;
 }
 function envelope(value){
  if(!plain(value)||value.schemaVersion!==1||value.ownerId!==owner)throw new Error('Studio no pudo verificar el acceso de la comprobación. Vuelve a iniciar sesión.');
  return value;
 }
 function remember(receipt){
  records=records.filter(row=>row.id!==receipt.id);
  if(!recoveryResolved(receipt))records.push(receipt);
  return receipt;
 }
 async function read(id){
  if(!operationId(id))throw new Error('La operación pendiente no tiene una identidad válida.');
  const data=envelope(await api('operations/status?'+new URLSearchParams({id})));
  const receipt=recoveryReceipt(data.operation,owner);
  if(receipt.id!==id)throw new Error('La respuesta corresponde a otra operación.');
  return remember(receipt);
 }
 const controller={
  get records(){return structuredClone(records);},
  get current(){return records[0]??null;},
  get error(){return error;},
  get busy(){return reading||sending;},
  get legacyPending(){return legacyPending;},
  get blocked(){return reading||sending||storageFailed||unknown||records.length>0||markerIds.length>0;},
  async initialize(){
   if(reading||sending)return null;reading=true;error=null;unknown=false;legacyPending=false;changed();
   try{
    markerIds=load();
    const data=envelope(await api('operations/pending'));
    if(!Array.isArray(data.items)||data.items.length>100||data.truncated===true||data.blockedByOtherOwner===true)throw new Error('Hay operaciones pendientes que requieren revisión del administrador.');
    records=data.items.map(value=>recoveryReceipt(value,owner));
    if(new Set(records.map(value=>value.id)).size!==records.length)throw new Error('La lista de operaciones repite identidades.');
    for(const id of markerIds)if(!records.some(row=>row.id===id))await read(id);
    const unresolved=records.filter(row=>!recoveryResolved(row));
    records=unresolved;
    // Never silently delete an ID merely because a pending list did not contain it.
    for(const id of [...markerIds]){
     const receipt=await read(id);
     if(recoveryResolved(receipt))markerIds=markerIds.filter(value=>value!==id);
    }
    save(markerIds);storageFailed=false;
    return records;
   }catch(cause){error=cause.message??String(cause);unknown=true;return null;}
   finally{reading=false;changed();}
  },
  read,
  async submit(id){
   if(controller.blocked)throw new Error('Comprueba la operación pendiente antes de guardar otro cambio.');
   if(!operationId(id))throw new Error('Prepara una revisión nueva antes de guardar.');
   error=null;
   try{save([id]);markerIds=[id];}catch(cause){storageFailed=true;error=cause.message;changed();throw cause;}
   sending=true;changed();
   try{
    // The only APPLY call. A failed transport is never automatically retried.
    const response=await api('apply',{id});
    try{await read(id);}catch(cause){unknown=true;error=cause.message;}
    return response;
   }catch(cause){unknown=true;error=(cause.message??String(cause))+' No repitas el cambio; comprueba su resultado.';try{await read(id);}catch{}throw cause;}
   finally{sending=false;changed();}
  },
  async reconcile(id=controller.current?.id??markerIds[0]){
   if(reading||sending)return null;
   if(!operationId(id))return controller.initialize();
   reading=true;error=null;changed();
   try{
    const response=envelope(await api('operations/reconcile',{id}));
    const receipt=recoveryReceipt(response.operation,owner);
    if(receipt.id!==id)throw new Error('Se recibió la comprobación de otro destino.');
    remember(receipt);
    if(recoveryResolved(receipt)){
     const remaining=markerIds.filter(value=>value!==id);save(remaining);markerIds=remaining;
     unknown=false;storageFailed=false;
    }else{unknown=true;error=receipt.guidance??'Todavía no se puede acreditar el resultado. No repitas el cambio.';}
    return receipt;
   }catch(cause){unknown=true;error=cause.message??String(cause);return null;}
   finally{reading=false;changed();}
  },
 };
 return controller;
}
export function recoveryMarkup(recovery){
 if(!recovery||!recovery.blocked&&!recovery.error)return '';
 const receipt=recovery.current;
 return `<aside class="availability warning studio-recovery" role="status" aria-label="Comprobación pendiente"><strong>${receipt?'Resultado pendiente de comprobar':'Comprobando las operaciones de Studio'}</strong><p>${esc(recovery.error??receipt?.guidance??'Puedes consultar los datos. Antes de guardar otro cambio, Studio comprobará la operación anterior.')}</p>${receipt?`<p>${esc(receipt.review.title)}</p><a class="button" href="${esc(recoveryLocation(receipt))}">Abrir su destino</a>`:recovery.legacyPending?'<a class="button" href="/studio/shops/">Abrir Tiendas</a>':''}<button type="button" class="button" data-recovery-check ${recovery.busy?'disabled':''}>Comprobar resultado</button></aside>`;
}
export function bindRecoveryPanel(root,recovery,{onResolved=()=>{},onError=()=>{}}={}){
 const click=async event=>{
  if(!event.target.closest('[data-recovery-check]'))return;
  event.preventDefault();
  try{
   const receipt=await recovery.reconcile();
   if(receipt&&recoveryResolved(receipt))await onResolved(receipt);
   else if(recovery.error)onError(new Error(recovery.error));
  }catch(error){onError(error);}
 };
 root.addEventListener('click',click);return ()=>root.removeEventListener('click',click);
}
