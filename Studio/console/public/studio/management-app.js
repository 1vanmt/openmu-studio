import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {sharedDropAction,sharedDropText} from './world-shared-drop-conditions.js';
import {bindStudioLanguage,createNavigationState,navigationIdentity,sameNavigationIdentity,navigationLocation,studioLanguage,studioText,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
import {worldNavigationContext,restoreWorldNavigation} from './world-navigation.js';
import {createOperationRecovery,recoveryMarkup,bindRecoveryPanel,recoveryResolved,discardPreparedPreview} from './operation-recovery.js';
import {accountStatus,createPreviewGate} from './model.js';
import {advancedCharacterAction,characterManagementKey,characterManagementStatus,verifyCharacterPreview,createCharacterDrafts} from './character-model.js';
import {renderCharacterPanel,bindCharacterPanel} from './character-panel.js';
import {mountCharacterReset} from './character-reset-panel.js';
import {mountWorldPanel} from './world-panel.js';
import {dropConditionText} from './world-drop-conditions.js';
import {verifyWorldPreview,createWorldState,worldAction,worldMapAction,worldAuthoringAction} from './world-model.js';
import {sameIdentity,historyForOperation,verifySavedManagement,verifySavedWorld,worldPreviewFields} from './management-model.js';
const root=document.getElementById('management-root'),gate=createPreviewGate();
const scope=location.pathname.includes('/world')?'world':'characterManagement';
let navigation=null,recovery=null;
const query=new URLSearchParams(location.search),drafts=createCharacterDrafts({onChange:()=>persistCharacterContext()});
const state={authenticated:false,previewMode:false,loading:false,busy:false,revision:0,request:0,body:null,data:null,account:null,identity:null,operation:null,persistenceError:false,persistenceWarning:'',world:createWorldState(),worldController:null,dispose:null,skillOffset:0,questOffset:0};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const navigationLocked=()=>state.busy||gate.applying||!!gate.pending;
const locked=()=>!!accessStatus||navigationLocked()||gate.uncertain||!!state.operation||!recovery||recovery.blocked;
const key=()=>scope==='world'?JSON.stringify([scope,state.revision]):characterManagementKey(state.data);
let reviewOrigin=null;
const uiText=(es,en)=>studioLanguage(root.ownerDocument)==='en'?en:es;
const context=()=>({scope,identity:state.identity,revision:state.revision,body:state.body});
function notice(message,error=false){const el=root.querySelector('#management-status');if(el){el.textContent=message;el.classList.toggle('error',error);}}
let accessStatus=0,studioOwnerId=null,recheckingAccess=false,managementConnectionLabel='managementConnecting';
function syncWorldAccess(){
 const accessNote=root.querySelector('#world-access-note');
 if(!accessNote)return;
 const code=accessStatus;
 const lang=studioLanguage(root.ownerDocument);
 const marker=code+':'+lang;
 if(accessNote.dataset.sessionNotice!==marker){
  accessNote.dataset.sessionNotice=marker;
  accessNote.innerHTML=studioSignInNotice(code,location.hostname,uiText);
 }
 accessNote.hidden=!code;
 const retry=accessNote.querySelector('[data-studio-recheck]');
 if(retry)retry.disabled=recheckingAccess||navigationLocked()||state.loading;
 const controls=root.querySelector('#management-controls');
 if(controls)controls.hidden=!!code;
 const connection=root.querySelector('#management-mode');
 if(connection){
  const key=code===401?'managementStudioRequired':code===428?'managementOpenMuRequired':managementConnectionLabel;
  connection.dataset.studioI18n=key;
  connection.textContent=studioText(key,lang);
 }
}
function noteAccess(error){
 if([401,428].includes(error.status)){accessStatus=error.status;notice('');syncWorldAccess();return;}
 notice(error.message??String(error),true);
}
function sync(){
 const controls=root.querySelector('#management-controls');if(controls)controls.disabled=state.loading||navigationLocked();
 for(const el of root.querySelectorAll('[data-navigation]')){el.setAttribute('aria-disabled',String(navigationLocked()));}
 syncWorldAccess();
 const refresh=root.querySelector('#management-refresh');if(refresh)refresh.disabled=state.busy||gate.applying||state.loading;
 const select=root.querySelector('#management-character-select');if(select)select.disabled=navigationLocked()||state.loading;
 const footer=root.querySelector('#management-operation');if(footer)footer.textContent=gate.pending?uiText('Una revisión preparada','One review prepared'):state.operation||recovery?.blocked?uiText('Resultado pendiente de comprobar','Result still to be checked'):uiText('Sin cambios pendientes','No pending changes');
 const recoveryHost=root.querySelector('#management-recovery');if(recoveryHost)recoveryHost.innerHTML=recovery?recoveryMarkup(recovery):'';
 const persistence=root.querySelector('#management-persistence');if(persistence){persistence.hidden=!state.persistenceWarning;persistence.textContent=state.persistenceWarning;}
}
function persistenceWarning(error){state.persistenceWarning=error.message??String(error);notice(state.persistenceWarning,true);sync();}

function persistCharacterContext(){
 if(!navigation||!navigationIdentity(state.identity))return;
 try{const records=drafts.exportRecords?.()??[];const saved=navigation.set('character',{identity:state.identity,skillOffset:state.skillOffset,questOffset:state.questOffset,records});state.persistenceError=!saved&&records.length>0;if(saved)state.persistenceWarning='';}catch(error){state.persistenceError=true;persistenceWarning(error);}
}
function persistWorldContext(){
 if(!navigation)return;
 try{const value=worldNavigationContext(state.world);if(value){const saved=navigation.set('world',value);state.persistenceError=!saved&&value.records.length>0;if(saved)state.persistenceWarning='';}}catch(error){state.persistenceError=true;persistenceWarning(error);}
}
function itemsLocation(){return navigationLocation(state.identity,query.get('view')==='vault'?'vault':'character');}
function updateItemsLinks(){if(scope!=='characterManagement'||!state.identity)return;for(const link of root.querySelectorAll('[data-items-link]'))link.href=itemsLocation();}
function operationFromReceipt(receipt){
 const sameArea=scope==='characterManagement'?receipt?.scope===scope:receipt?.scope==='world'&&worldAction(receipt.request?.action);
 if(!sameArea||recoveryResolved(receipt))return null;
 return {id:receipt.id,scope,identity:structuredClone(receipt.identity??null),request:structuredClone(receipt.request),result:structuredClone(receipt.review),confirmed:receipt.status==='applied'};
}
function waitingForMap(){return !state.world.error&&state.world.mapScope==='choose'&&state.world.maps?.configurationId===state.world.access?.configurationId;}

async function api(path,body){
 const deadline=path==='apply'&&state.body?.action===sharedDropAction?60000:25000;
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),deadline);
 try{
  const response=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,credentials:'same-origin',cache:'no-store',signal:controller.signal});
  if([401,428].includes(response.status)){
   accessStatus=response.status;
   if(response.status===401)state.authenticated=false;
   syncWorldAccess();
  }
  let data;try{data=await response.json();}catch{throw new Error('El servidor no devolvió una respuesta legible.');}
  if(!response.ok){const error=new Error(typeof data.error==='string'?data.error:'No se pudo completar la consulta.');error.status=response.status;throw error;}
  return data;
 }catch(error){if(error.name==='AbortError')throw new Error('La consulta tardó demasiado. Consulta el estado y el Historial antes de repetir.');throw error;}finally{clearTimeout(timer);}
}
function invalidate(){if(state.busy||gate.applying||state.operation)return;reviewOrigin=null;gate.invalidate();state.body=null;state.revision++;renderReview();sync();}
function shell(){
 // The page file is shared by World and Character profile: the tab title names the one that is open.
 root.ownerDocument.title='Mi MU Studio · '+(scope==='world'?uiText('Mundo','World'):uiText('Ficha del personaje','Character profile'));
 root.innerHTML=`<section class="studio-shell management-shell${scope==='world'?' management-world':''}">${renderStudioSidebar({active:scope==='characterManagement'?'accounts':'world',hostname:location.hostname,language:studioLanguage(root.ownerDocument),navigation:'world'})}<main class="main"><header class="topbar"><span data-studio-i18n="${scope==='world'?'worldTrail':'characterTrail'}">Studio / ${scope==='world'?'Mundo':'Ficha del personaje'}</span><span id="management-mode" data-studio-i18n="managementConnecting">Conexión local a OpenMU</span></header><div class="workspace"><div class="management-heading studio-cover${scope==='world'?' studio-cover-world':''}"><div><p class="eyebrow" data-studio-i18n="characterSettings"${scope==='world'?' hidden':''}>GESTIÓN DEL PERSONAJE</p><h1 id="management-title" data-studio-i18n="${scope==='world'?'world':'characterProfile'}">${scope==='world'?'Configuración del mundo':'Ficha del personaje'}</h1><p class="muted" id="management-subtitle"${scope==='world'?' hidden':''} data-studio-i18n="${scope==='world'?'worldSubtitle':'characterSubtitle'}">${scope==='world'?'Rates, Drops, Spawns y NPC Shops. Cambios revisables, uno por vez.':'Stats, progreso y Skills con las reglas de OpenMU.'}</p></div><div class="profile-actions">${scope==='world'?'':'<a data-navigation data-items-link class="button" href="/studio/">Equipment, Inventory & Vault</a>'}<button id="management-refresh" type="button" class="button" data-studio-i18n="refresh">↻ Actualizar</button></div></div><p id="management-readonly" class="availability warning" hidden>Esta candidata permite consultar. Los cambios están deshabilitados.</p><div id="management-recovery"></div><div id="management-recipient"></div><div id="world-access-note" hidden></div><p id="management-status" class="status" role="status"${scope==='world'?' tabindex="-1"':''} aria-live="polite">${scope==='world'?'':'Consultando…'}</p><p id="management-persistence" class="availability warning" role="status" hidden></p><fieldset id="management-controls" class="management-controls"><legend class="visually-hidden" data-studio-i18n="${scope==='world'?'world':'characterProfile'}">${scope==='world'?'Configuración del mundo':'Ficha del personaje'}</legend><div id="management-panel"></div></fieldset></div><footer class="footer"><span id="management-operation">Sin cambios pendientes</span>${scope==='characterManagement'?(()=>{const q=new URLSearchParams(location.search),account=q.get('account'),name=q.get('name');return account&&name?'<a class="plain-link" href="/studio/activity/?'+new URLSearchParams({account,character:name}).toString().replace(/&/g,'&amp;')+'">Ver actividad →</a>':'';})():''}</footer></main></section><div id="management-review-host"></div>`;
 root.querySelector('#world-access-note').addEventListener('click',event=>{
  if(event.target.closest('[data-studio-recheck]'))void run(recheckAccess);
 });
 root.querySelector('#management-refresh').addEventListener('click',()=>run(refresh));
}
function renderRecipient(){
 if(scope!=='characterManagement'||!state.identity)return;
 const {accountName,characterName}=state.identity;
 const title=root.querySelector('#management-title'),subtitle=root.querySelector('#management-subtitle');
 title.removeAttribute('data-studio-i18n');subtitle.removeAttribute('data-studio-i18n');
 title.removeAttribute('lang');subtitle.removeAttribute('lang');
 title.textContent=characterName;
 subtitle.textContent=state.data.character.characterClass+' · Level '+state.data.snapshot.progression.level+' · Master '+state.data.snapshot.progression.masterLevel;
 root.querySelector('#management-recipient').innerHTML=`<section class="recipient-summary"><div><span>${uiText('Cuenta','Account')} <strong>${esc(accountName)}</strong></span><label>${uiText('Personaje','Character')}<select id="management-character-select" aria-label="${uiText('Personaje de la cuenta','Account character')}">${state.account.characters.map(c=>`<option value="${esc(c.name)}" ${c.name===characterName?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label></div><a class="button ghost" data-navigation href="/studio/?accounts=1">${uiText('Cambiar cuenta','Change account')}</a></section>`;
 root.querySelector('#management-character-select').addEventListener('change',event=>run(async()=>{if(navigationLocked())return;invalidate();state.dispose?.();state.dispose=null;query.set('name',event.target.value);state.data=null;state.identity=null;state.skillOffset=0;state.questOffset=0;history.replaceState(null,'',location.pathname+'?'+query);await loadCharacter();}));
}
function renderCharacterControls(){
 state.dispose?.();
 const panel=root.querySelector('#management-panel'), language=studioLanguage(root.ownerDocument);
 panel.innerHTML=renderCharacterPanel(state.data,{disabled:state.previewMode||locked(),drafts,pagination:true,language});
 const unbind=bindCharacterPanel(panel,{getData:()=>state.data,drafts,disabled:()=>state.previewMode||locked(),onPreview:prepare,onInvalidate:invalidate,onError:error=>notice(error.message??String(error),true),onPage:page=>run(async()=>{if(navigationLocked())return;invalidate();await loadCharacter(page);})});
 const releaseReset=mountCharacterReset(panel,state.data.identity,language);
 state.dispose=()=>{unbind();releaseReset();};
}
async function loadCharacter(offsets={}){
 if(state.busy||gate.applying)return;
 const accountName=query.get('account'),name=query.get('name');
 if(!/^[a-zA-Z0-9]{3,10}$/.test(accountName??'')||!/^[a-zA-Z0-9]{3,10}$/.test(name??''))throw new Error('Elige una cuenta y un personaje desde Equipment, Inventory & Vault para abrir su ficha.');
 const ticket=++state.request;state.loading=true;sync();
 const skillOffset=offsets.skillOffset??state.skillOffset,questOffset=offsets.questOffset??state.questOffset;
 try{
  const [account,data]=await Promise.all([api('account?name='+encodeURIComponent(accountName)),api('character-management?name='+encodeURIComponent(name)+'&skillOffset='+skillOffset+'&questOffset='+questOffset)]);
  if(ticket!==state.request)return;
  const status=accountStatus(account,accountName),member=account?.characters?.find(c=>c.name===name),expected={accountName,accountId:account?.id,characterName:name,characterId:member?.id};
  if(!status.ready||!member||!sameIdentity(expected,data.identity)||data.character?.name!==name||data.character?.id!==member.id||typeof data.accountOnline!=='boolean'||data.accountOnline!==account.online)throw new Error('La lectura no corresponde a la cuenta y el personaje elegidos. Vuelve a consultar.');
  if(state.restoredIdentity&&!sameNavigationIdentity(state.restoredIdentity,expected)){navigation?.remove('character');state.restoredIdentity=null;throw new Error('La cuenta o personaje recordado cambió de identidad. Vuelve a elegirlo desde Cuentas y personajes.');}
  state.restoredIdentity=null;state.identity=expected;state.account=account;state.data=data;state.skillOffset=skillOffset;state.questOffset=questOffset;state.revision++;
  renderCharacterControls();
  renderRecipient();updateItemsLinks();persistCharacterContext();notice(characterManagementStatus(data).message,!characterManagementStatus(data).ready);
 }finally{if(ticket===state.request){state.loading=false;sync();}}
}
async function prepare(body){
 if(!state.authenticated||state.previewMode||state.loading||locked())throw new Error('Actualiza el estado y resuelve la operación pendiente antes de preparar otro cambio.');
 if(scope==='characterManagement'&&(!sameIdentity(state.identity,state.data?.identity)||(!['characterStats','characterStatsReset','characterProgression','characterSkill'].includes(body.action)&&!advancedCharacterAction(body.action))||body.characterName!==state.identity.characterName||!characterManagementStatus(state.data).ready))throw new Error('El personaje cambió o no está disponible para editar.');
 if(scope==='world'&&!worldAction(body.action))throw new Error('Operación de mundo no disponible.');
 const active=root.ownerDocument?.activeElement;
 reviewOrigin=active&&root.contains(active)?active:null;
 state.body=structuredClone(body);const source=state.data,ticket=gate.begin(key(),context()),revision=state.revision;state.busy=true;sync();notice(uiText('OpenMU está comprobando el cambio…','OpenMU is checking the change…'));
 try{
  const result=await api('preview',body);
  const language=studioLanguage(root.ownerDocument);
  const fields=scope==='world'?worldPreviewFields(result,body,verifyWorldPreview,state.world,language):verifyCharacterPreview(result,body,source,language);
  if(revision!==state.revision||!gate.accept(ticket,result,body,key(),context(),fields))throw new Error('La selección cambió. Prepara otra revisión.');
  notice(uiText('Revisión lista para confirmar.','Review ready for confirmation.'));renderReview();
 }catch(error){gate.invalidate();notice(error.message,true);throw error;}
 finally{
  state.busy=false;sync();
  if(!gate.pending)restoreReviewFocus();
 }
}
function restoreReviewFocus(){
 const origin=reviewOrigin;
 reviewOrigin=null;
 if(origin?.isConnected&&!origin.matches(':disabled'))origin.focus({preventScroll:true});
 else root.querySelector('#management-refresh')?.focus({preventScroll:true});
}
function renderReview(){
 const host=root.querySelector('#management-review-host');if(!host)return;const p=gate.pending;
 const isEnglish=studioLanguage(root.ownerDocument)==='en';
 const t=uiText;
 const guidance=p?.body?.action===sharedDropAction?sharedDropText('reload',isEnglish?'en':'es'):scope==='world'?t('Se guarda la configuración. Verifica su carga en el canal después del reinicio controlado.','This saves the configuration. Check the game channel after a controlled restart.'):t('El personaje debe permanecer desconectado.','Keep the character offline.');
 const title=p?.body?.action===sharedDropAction?sharedDropText('title',isEnglish?'en':'es'):p?.body?.action==='worldMonsterDropLevel'?t('Item Level del Drop','Drop Item Level'):p?.body?.action==='worldWarp'?t('Requisitos del Warp','Warp requirements'):p?.body?.action==='worldDropConditions'?dropConditionText('reviewTitle',studioLanguage(root.ownerDocument)):p?.result.title;
 host.innerHTML=p?`<dialog id="management-review" aria-labelledby="management-review-title"><div class="review-heading"><div><p class="eyebrow">${t('VISTA PREVIA DE OPENMU','OPENMU REVIEW')}</p><h2 id="management-review-title">${t('Revisar antes de guardar','Review before saving')}</h2></div><button type="button" class="button ghost" data-review-cancel aria-label="${t('Cancelar revisión','Cancel review')}">×</button></div><p class="review-title">${esc(title)}</p><dl class="review-diff">${Object.entries(p.fields).map(([k,v])=>`<div><dt>${esc(k)}</dt><dd>${esc(typeof v==='object'?JSON.stringify(v):v)}</dd></div>`).join('')}</dl><p class="small muted">${t('Confirmación de un solo uso.','Confirm once.')} ${guidance}</p><div class="review-actions"><button type="button" class="button" data-review-cancel>${t('Cancelar','Cancel')}</button><button id="management-apply" type="button" class="button primary">${t('Confirmar cambio real','Confirm change')}</button></div></dialog>`:'';
 if(!p)return;
 const dialog=host.querySelector('dialog');
 const cancel=()=>{
  if(state.busy||gate.applying)return;
  void discardPreparedPreview(p.result.id);
  gate.invalidate();state.body=null;renderReview();sync();
  notice(t('Revisión descartada.','Review discarded.'));
  restoreReviewFocus();
 };
 for(const button of host.querySelectorAll('[data-review-cancel]'))button.addEventListener('click',cancel);
 dialog.addEventListener('cancel',event=>{event.preventDefault();cancel();});host.querySelector('#management-apply').addEventListener('click',()=>run(apply));dialog.showModal();
}
function trackWorldSaveFocus(){
 const doc=root.ownerDocument,controller=new AbortController();
 const cancel=()=>controller.abort();
 const options={capture:true,signal:controller.signal};
 for(const type of ['focusin','keydown','pointerdown','wheel','visibilitychange'])doc.addEventListener(type,cancel,options);
 window.addEventListener('pagehide',cancel,options);
 return ()=>{
  const shouldFocus=!controller.signal.aborted&&doc.hasFocus();
  cancel();
  if(shouldFocus)root.querySelector('#management-status')?.focus();
 };
}
async function apply(){
 if(state.previewMode||state.busy||state.operation||!state.authenticated)return;
 const followResult=scope==='world'&&root.ownerDocument.activeElement?.id==='management-apply';
 reviewOrigin=null;
 let pending;try{pending=gate.consume(key(),context());}catch(error){renderReview();sync();throw error;}
 state.operation={id:pending.result.id,scope,identity:structuredClone(state.identity),request:structuredClone(pending.body),result:pending.result,confirmed:false};
 state.busy=true;renderReview();sync();notice(uiText('Guardando una sola operación…','Saving one change…'));
 const finishFocus=followResult?trackWorldSaveFocus():null;
 try{
  try{await recovery.submit(state.operation.id);state.operation.confirmed=true;gate.finish();}
  catch(error){gate.finish(true);notice(error.message+' '+uiText('No repitas el cambio. Usa Actualizar para comprobar el resultado y el Historial.','Do not repeat the change. Use Refresh to check the result and History.'),true);}
  finally{state.busy=false;sync();}
  if(state.operation?.confirmed)await refresh();
 }finally{finishFocus?.();}
}
async function refresh(resolvedReceipt=null){
 if(state.busy||gate.applying||state.loading)return;
 if(!state.operation){gate.invalidate();state.body=null;state.revision++;renderReview();if(scope==='world'){const saved=await state.worldController.reload();const needsMap=waitingForMap();if(!saved&&!needsMap)throw new Error(state.world.error??'No se pudo consultar el mundo.');notice(needsMap?'Elige un mapa para consultar sus NPCs, ubicaciones o Drops.':'Configuración guardada consultada de nuevo. Elige el cambio que quieras revisar.');}else await loadCharacter();sync();return;}
 const operation=state.operation;
 let worldSaveVerified=false;
 state.loading=true;sync();notice(uiText('Comprobando el estado guardado y el Historial de esta operación…','Checking the saved state and History for this change…'));
 try{
  const receipt=resolvedReceipt?.id===operation.id?resolvedReceipt:await recovery.reconcile(operation.id);
  if(!receipt||!recoveryResolved(receipt))throw new Error(recovery.error??'Todavía no se pudo acreditar el resultado. No repitas el cambio.');
  if(receipt.resolution==='not_submitted'||receipt.resolution==='manual'){gate.acknowledgeRead();state.operation=null;state.body=null;state.revision++;notice(receipt.resolution==='manual'?uiText('Un Administrator resolvió la operación manualmente. Consulta los valores actuales antes de preparar otra revisión.','An Administrator resolved this change manually. Check the current values before starting another review.'):uiText('La operación no se envió. Consulta los valores actuales antes de preparar otra revisión.','The change was not sent. Check the current values before starting another review.'));if(scope==='world')await state.worldController.reload();else{state.loading=false;await loadCharacter();state.loading=true;}return;}
  let saved;
  if(scope==='world'){
   const params=new URLSearchParams({configurationId:operation.result.configurationId,action:operation.result.action,targetId:operation.result.targetId});
   if(worldMapAction(operation.request.action))params.set('mapDefinitionId',operation.request.mapDefinitionId);
   if(worldAuthoringAction(operation.request.action))for(const field of ['targetMapDefinitionId','exitGateId','monsterDefinitionId'])if(operation.request[field])params.set(field,operation.request[field]);
   if(operation.request.action==='worldMonsterDropLevel')params.set('monsterDefinitionId',operation.request.monsterDefinitionId);
   if(operation.request.action==='worldKundun'){params.set('boxId',operation.request.boxId);params.set('variant',operation.request.variant);}
   if(operation.request.action==='worldBoxRewards'){params.set('boxId',operation.request.boxId);params.set('boxKind',operation.request.boxKind);}
   saved=await api('world/state?'+params);verifySavedWorld(saved,operation.result,operation.request);
   worldSaveVerified=true;
  }else{if(!navigationIdentity(operation.identity))throw new Error('No se pudo acreditar la identidad original del personaje.');query.set('account',operation.identity.accountName);query.set('name',operation.identity.characterName);state.restoredIdentity=operation.identity;state.loading=false;await loadCharacter();saved=state.data;verifySavedManagement(saved,operation.result.after,operation.identity);state.loading=true;}
  // The server has reconciled the exact durable receipt beyond the paged history window.
  gate.acknowledgeRead();state.operation=null;state.body=null;state.revision++;
  if(scope==='world'){const saved=await state.worldController.reload(worldAuthoringAction(operation.request.action)||['worldKundun','worldDropConditions','worldBoxRewards','worldWarp'].includes(operation.request.action)?operation.request:undefined);if(!saved)throw new Error(state.world.error??'No se pudo consultar el mundo.');}else{state.loading=false;await loadCharacter();state.loading=true;}
  notice(uiText('Cambio confirmado. Estado guardado y destino consultados de nuevo.','Change confirmed. Saved state and target checked.'));
 }catch(error){
  const message=worldSaveVerified?uiText('El cambio quedó guardado. Usa Actualizar para volver a consultar el destino.','The change was saved. Use Refresh to load the target again.'):error.message;
  notice(message,true);
 }finally{state.loading=false;sync();}
}
async function recheckAccess(){
 if(!accessStatus||recheckingAccess||navigationLocked()||state.loading)return;
 if(!recovery||scope==='world'&&!state.worldController){location.reload();return;}
 recheckingAccess=true;syncWorldAccess();
 try{
  if(!state.authenticated){
   const session=await api('session');
   if(session.ownerId!==studioOwnerId)throw new Error(uiText('Abre la sesión original de Studio para consultar esta operación.','Use the original Studio sign-in to check this operation.'));
   state.authenticated=true;
  }
  accessStatus=0;
  if(!state.operation&&recovery.blocked){
   await recovery.initialize();
   if(accessStatus)return;
   state.operation=operationFromReceipt(recovery.current);
  }
  await refresh();
 }finally{recheckingAccess=false;sync();}
}
async function run(fn){try{await fn();}catch(error){noteAccess(error);sync();}}
root.addEventListener('click',event=>{const anchor=event.target.closest('[data-navigation]');if(anchor&&(navigationLocked()||state.persistenceError)){event.preventDefault();notice(state.persistenceError?'El borrador no se pudo conservar. Guarda o descarta esos cambios antes de salir.':'Cancela la revisión preparada antes de cambiar de pantalla.',true);}});
window.addEventListener('beforeunload',event=>{if(navigationLocked()||gate.uncertain||state.operation||recovery?.blocked||state.persistenceError){event.preventDefault();event.returnValue='';}});
async function boot(){
 shell();
 bindStudioLanguage(root.ownerDocument);
 root.ownerDocument.addEventListener(STUDIO_LANGUAGE_EVENT,()=>{
  syncWorldAccess();
  if(scope==='characterManagement'&&state.data&&!state.loading&&!navigationLocked())renderCharacterControls();
 });
 try{
  const session=await api('session');state.authenticated=true;
  if(typeof session.ownerId!=='string'||!/^[a-f0-9]{64}$/.test(session.ownerId))throw new Error('Esta versión del servidor no permite recuperar operaciones. Actualiza Studio antes de guardar cambios.');
  studioOwnerId=session.ownerId;
  navigation=createNavigationState({owner:session.ownerId,onError:persistenceWarning});
  const savedCharacter=navigation.get('character');
  if(savedCharacter&&Object.keys(savedCharacter).sort().join(',')==='identity,questOffset,records,skillOffset'&&navigationIdentity(savedCharacter.identity)&&Array.isArray(savedCharacter.records)&&Number.isInteger(savedCharacter.skillOffset)&&savedCharacter.skillOffset>=0&&savedCharacter.skillOffset<=100000&&Number.isInteger(savedCharacter.questOffset)&&savedCharacter.questOffset>=0&&savedCharacter.questOffset<=100000&&drafts.restoreRecords(savedCharacter.records)){
   if(!query.has('account')&&!query.has('name')){query.set('account',savedCharacter.identity.accountName);query.set('name',savedCharacter.identity.characterName);state.restoredIdentity=savedCharacter.identity;state.skillOffset=savedCharacter.skillOffset;state.questOffset=savedCharacter.questOffset;}
  }else if(savedCharacter){navigation.remove('character');persistenceWarning(new Error('El contexto guardado de la ficha no era válido. Se consultarán valores actuales al elegir el personaje.'));}
  const savedWorld=navigation.get('world');if(savedWorld&&!restoreWorldNavigation(state.world,savedWorld))navigation.remove('world');
  recovery=createOperationRecovery({api,ownerId:session.ownerId,onChange:()=>{sync();state.worldController?.render();}});
  bindRecoveryPanel(root,recovery,{onResolved:async receipt=>{const operation=operationFromReceipt({...receipt,status:'applied'});if(operation){state.operation=operation;await refresh(receipt);}else{if(state.operation?.id===receipt.id)state.operation=null;gate.acknowledgeRead();sync();notice('La operación quedó comprobada. Puedes consultar su destino antes de continuar.');}},onError:error=>notice(error.message,true)});
  await recovery.initialize();
  state.operation=operationFromReceipt(recovery.current);
  if(state.operation&&scope==='characterManagement'&&navigationIdentity(state.operation.identity)){query.set('account',state.operation.identity.accountName);query.set('name',state.operation.identity.characterName);state.restoredIdentity=state.operation.identity;}
  state.previewMode=session.preview===true;
  root.querySelector('#management-readonly').hidden=!state.previewMode;
  managementConnectionLabel=session.qa===true?'managementQa':state.previewMode?'managementPreview':'managementLocal';
  if(scope==='world'){
   state.worldController=mountWorldPanel({root:root.querySelector('#management-panel'),api,onPreview:prepare,onInvalidate:invalidate,onError:noteAccess,getState:()=>state.world,disabled:()=>navigationLocked(),readOnly:()=>state.previewMode||locked(),onChange:()=>{persistWorldContext();syncWorldAccess();}});
   await state.worldController.reload();
  }else await loadCharacter();
 }catch(error){noteAccess(error);}finally{sync();}
}
void boot();
