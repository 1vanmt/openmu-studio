import {renderStudioSidebar} from './studio-sidebar.js';
import {renderMaintenanceDetails} from './maintenance-details.js';
import {exportFailure,exportKind} from './backup-model.js';
import {openAccountAction} from './account-actions.js';
import {openAccountAdmin} from './account-admin.js';
import {openMoveCharacter} from './move-character.js';
import {openChannelAnnouncement,openChannelRestart,renderChannels} from './channel-operations.js';
import {openAnnounceAll,openServicePower,renderServices} from './services-panel.js';
import {bindStudioLanguage,createNavigationState,renderStudioLanguage,sameNavigationIdentity,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
import {itemsInitialTarget,rememberItemsContext,restoreItemsContext,savedItemsContext,legacyItemsContext,discardLegacyItemsContext} from './items-navigation.js';
import {createOperationRecovery,recoveryMarkup,bindRecoveryPanel,recoveryResolved,discardPreparedPreview} from './operation-recovery.js';
import {accountStatus,statusMessageText,snapshotReadStatus,gearNames,text,allItems,snapshotKey,snapshotStatus,selectedItem,validDestinations,destinationSlot,moveRequest,removeItemRequest,optionKeys,optionValues,defaultOptions,optionCapabilityStatus,validateOptions,optionsRequest,ancientValues,ancientChoices,validateAncient,ancientRequest,creationCapabilitiesMatch,itemRequest,KUNDUN_BATCH_MAXIMUM,kundunBatchEligible,kundunBatchSpace,kundunBatchRequest,createItemDrafts,requiresExcellentSkill,previewFields,createPreviewGate} from './model.js';
import {itemIconMarkup,bindItemIconFallback,inventoryItemPresentation} from '../item-icons.js';
import {catalogEntries,variantName} from '../item-variants.js';
import {catalogFilterOptions,filterCatalogEntries} from './item-categories.js';
import {friendlyOption,optionLevelLabel} from './option-labels.js';
import {harmonyStatus,harmonyProposal,highestHarmonyLevel} from './harmony-model.js';
import {harmonyPanel,harmonyOptionMarkup} from './harmony-panel.js';
import {socketStatus,socketProposal,highestSocketLevel} from './socket-model.js';
import {socketPanel,socketOptionMarkup} from './socket-panel.js';
import {ancientSetOverviewMarkup,storedAncientGroups} from './ancient-set-overview.js';

let ancientOverview=null;
const root=document.getElementById('studio-root'),gate=createPreviewGate(),itemDrafts=createItemDrafts();
let navigation=null,recovery=null,recoveryDispose=null,navigationReady=false,navigationFailure=false,accountsSearchValue=null;
// While OpenMU asks for the second factor, the typed user and password wait here (memory only) for the code.
let loginSecondFactor=null;
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={socketOpen:false,socketQueries:['','','','',''],legacyDiscardReview:false,harmonyOpen:false,harmonyQuery:'',authenticated:false,previewMode:false,authGeneration:0,data:null,catalog:[],catalogError:null,selected:null,view:'character',catalogOpen:false,catalogSize:'comfortable',catalogTrigger:'catalog-trigger-global',catalogScroll:0,deliveryScroll:0,storageScroll:{character:0,vault:0},inspectorScroll:{},inspectorFocus:{},accountsExpanded:true,catalogIdentity:null,previewAction:null,previewLevel:null,previewPayload:null,previewFocus:null,busy:false,query:'',group:'',limit:30,gift:null,giftLevel:0,giftQuantity:'1',giftOptions:defaultOptions(),giftAncient:{setId:null,bonusLevel:0},giftCapabilities:null,giftCapabilitiesLoading:false,giftCapabilitiesError:null,giftCapabilitiesRequest:0,giftVault:false,fenrir:'red',destination:'vault',slot:null,notice:'Consultando OpenMU…',error:false,loadedAt:null,drag:null,uncertainId:null,operation:null,reconciling:false,accountName:null,characterName:null,account:null,accounts:[],accountsQuery:'',accountsOffset:0,accountsTotal:null,accountsLoading:false,accountsError:null,accountLoading:false,characterLoading:false,selectionGeneration:0,accountRequest:0,characterRequest:0,accountsRequest:0};
bindItemIconFallback(root);
// Account directory: state filter and the list of active temporary bans.
state.accountsFilter='';state.temporaryBans=null;state.temporaryBansError=null;
const accountFilters=['','Normal','Banned','TemporarilyBanned'];
const icon={person:'♙',items:'▦',vault:'▣',review:'☷',refresh:'↻',arrow:'→',plus:'+',back:'←',info:'ⓘ'};
const title=item=>{const box=variantName(item);if(box)return box;const name=text(item.name)||'Item';if(item.group===13&&item.number===37||name==='Horn of Fenrir'){const variant=['Gold','Black','Blue'].find(color=>(item.options??[]).some(option=>text(option.name).includes(color+' Fenrir')));return name+(variant?' ('+variant+')':Array.isArray(item.options)?' (Red)':'');}return name+(Number.isInteger(item.currentOptions?.level??item.level)?' +'+(item.currentOptions?.level??item.level):'');};
const art=item=>itemIconMarkup(inventoryItemPresentation(item,state.catalog).image,'✧');
const selected=()=>selectedItem(state.data,state.selected);
const permission=()=>snapshotStatus(state.data);
const selectionLocked=()=>gate.applying||state.reconciling;
const mutationLocked=()=>selectionLocked()||gate.uncertain||!!state.operation||!recovery||recovery.blocked;
const writable=()=>!state.previewMode&&!state.busy&&!mutationLocked()&&!state.accountLoading&&!state.characterLoading&&permission().ready;
const controlDisabled=()=>writable()?'':'disabled';
const catalogAvailable=()=>snapshotReadStatus(state.data).ready&&!state.accountLoading&&!state.characterLoading&&!gate.applying;
const identity=()=>state.data?.identity??{accountName:state.accountName,accountId:state.account?.id,characterName:state.characterName};
const optionDraft=()=>{const entry=selected();return entry?itemDrafts.get(identity(),entry):null;};
const ancientDraft=()=>{const entry=selected();return entry?itemDrafts.get(identity(),entry,'ancient'):null;};
const harmonyDraft=()=>{const entry=selected();return entry?itemDrafts.get(identity(),entry,'harmony'):null;};
const harmonyContext=()=>{const entry=selected();return entry?{identity:identity(),item:entry.item,storage:entry.storage,online:state.data.online,accountOnline:state.data.accountOnline}:null;};
const socketDraft=()=>{const entry=selected();return entry?itemDrafts.get(identity(),entry,'sockets'):null;};
const socketContext=()=>{const entry=selected();return entry?{identity:identity(),item:entry.item,storage:entry.storage,online:state.data.online,accountOnline:state.data.accountOnline}:null;};
const giftOptions=()=>({...state.giftOptions,level:state.giftLevel});
const optionOrder=['skill','option','luck','excellent','wing','pet','ancient','harmony','socket','other'];
const itemControls=[['options','Options'],['ancient','Ancient'],['harmony','Harmony']];
const operationSection=typeof location!=='undefined'&&new URLSearchParams(location.search).get('section')==='operations';
const offlineState={loading:false,page:null,error:null};
const operationState={loading:false,services:null,diagnostics:null,diagnosticsError:null,online:null,offset:0,sessionError:null,channels:null,channelError:null,channelsCheckedAt:null,serviceList:null,serviceError:null,openChannels:[],checkedAt:null,query:'',filter:'all',exportState:null};
const uiText=(spanish,english)=>typeof window!=='undefined'&&studioLanguage(document)==='en'?english:spanish;
function accountStateLabel(value){
 switch(value){
  case 'Normal': return 'Normal';
  case 'Spectator': return uiText('Espectador','Spectator');
  case 'GameMaster': return 'Game Master';
  case 'GameMasterInvisible': return uiText('Game Master invisible','Invisible Game Master');
  case 'Banned': return uiText('Bloqueada','Banned');
  case 'TemporarilyBanned': return uiText('Bloqueada temporalmente','Temporarily banned');
  default: return typeof value==='string'&&value?value:'—';
 }
}
function moderationTarget(state){
 if(state==='Normal')return 'Banned';
 if(state==='Banned'||state==='TemporarilyBanned')return 'Normal';
 return null;
}
const serviceStatus={running:['En ejecución','Running'],stopped:['Detenido','Stopped'],unknown:['Sin confirmar','Unconfirmed']};
const serviceLabels={game:'Game server',proxy:'Browser connection',client:'Web client',console:'Admin panel',database:'PostgreSQL database'};
const numberOrDash=value=>Number.isSafeInteger(value)&&value>=0?value:'—';
/** Finds the live connection of one account in the paged session list (a local server has few players). */
async function findConnection(loginName){
 if(typeof loginName!=='string')return null;
 for(let offset=0;offset<200;offset+=25){
  const page=await api('studio-accounts/connected-sessions?'+new URLSearchParams({offset}));
  const row=page.items.find(entry=>entry.account===loginName);
  if(row)return row;
  if(offset+page.items.length>=page.total)break;
 }
 return null;
}
function dateLabel(value){
 if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))return uiText('Sin fecha confirmada','Date unavailable');
 return new Intl.DateTimeFormat(uiText('es-PE','en-US'),{dateStyle:'short',timeStyle:'short'}).format(new Date(value));
}
function sessionKind(row){
 return Object.hasOwn(sessionLabels(),row.kind)?row.kind:'unavailable';
}
function sessionTable(online){
 const {query,filter}=operationState;
 const filters=[['all',uiText('Todas las sesiones','All sessions')],...Object.entries(sessionLabels())];
 return `<div class="session-filters">
  <label>${uiText('Buscar sesión','Find a session')}<input type="search" id="studio-session-query" data-session-filter="query" maxlength="60" value="${esc(query)}"></label>
  <label>${uiText('Tipo de sesión','Session type')}<select id="studio-session-filter" data-session-filter="filter">${filters.map(([key,label])=>`<option value="${key}" ${key===filter?'selected':''}>${label}</option>`).join('')}</select></label>
 </div><div id="studio-session-results" aria-live="polite">${filteredSessionResults(online)}</div>`;
}
function sessionLabels(){
 return {playing:uiText('Personaje en juego','Character in game'),selecting:uiText('En selección de personaje','Character selection'),unavailable:uiText('Detalle sin confirmar','Details unavailable')};
}
function filteredSessionResults(online){
 const {query,filter}=operationState;
 const search=query.toLowerCase().trim();
 const rows=online.items.filter(row=>(filter==='all'||sessionKind(row)===filter)&&
  [row.account,sessionKind(row)==='playing'?row.character:''].some(value=>typeof value==='string'&&value.toLowerCase().includes(search)));
 const count=online.total>online.items.length
  ?uiText(`${rows.length} coincidencias en esta página · ${online.total} sesiones en total`,`${rows.length} matches on this page · ${online.total} sessions in total`)
  :uiText(`${rows.length} de ${online.total} sesiones`,`${rows.length} of ${online.total} sessions`);
 // The search box only sees the sessions loaded on this page; say so instead of implying a search of every session.
 const note=online.total>online.items.length?`<p class="small muted session-scope-note">${uiText(`Esta búsqueda solo revisa las ${online.items.length} sesiones de esta página. Usa Anterior y Siguiente para ver las demás (${online.total} en total).`,`This search only looks at the ${online.items.length} sessions on this page. Use Previous and Next to see the rest (${online.total} in total).`)}</p>`:'';
 return sessionResults(rows,sessionLabels(),count,note);
}
function sessionResults(rows,labels,count,note=''){
 if(!rows.length)return `<p class="small muted">${count}</p>${note}<p class="ops-empty">${uiText('Ninguna sesión coincide con los filtros.','No sessions match these filters.')}</p>`;
 const headers=[uiText('Cuenta','Account'),uiText('Personaje','Character'),uiText('Sesión','Session'),'Server',uiText('Mapa (número)','Map (number)'),'Level',uiText('Acción','Action')];
 return `<p class="small muted">${count}</p>${note}<div class="ops-table"><table><thead><tr>${headers.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>{
  const kind=sessionKind(row);
  const link=kind==='playing'&&/^[a-zA-Z0-9]{3,10}$/.test(row.account)&&/^[a-zA-Z0-9]{3,10}$/.test(row.character)
   ?'/studio/?'+new URLSearchParams({account:row.account,name:row.character}):null;
  const character=kind==='playing'?esc(row.character):'—';
  return `<tr><td>${esc(row.account)}</td><td>${link?`<a href="${esc(link)}">${character}</a>`:character}</td>
   <td>${labels[kind]}</td><td>${row.serverId}</td><td>${kind==='playing'?numberOrDash(row.map):'—'}</td><td>${kind==='playing'?numberOrDash(row.level):'—'}</td><td>${row.generation&&row.accountId&&kind!=='unavailable'&&!state.previewMode?'<button type="button" class="button" data-action="account-disconnect" data-generation="'+esc(row.generation)+'">'+uiText('Cerrar conexión','Disconnect')+'</button>':''}</td></tr>`;
 }).join('')}</tbody></table></div>`;
}
function sessionPages(page){
 if(!page||page.total<=25)return '';
 return '<div class="world-pagination"><button class="button" data-action="session-prev" '+(page.offset===0?'disabled':'')+'>'
  +uiText('← Anterior','← Previous')+'</button><span>'+(page.offset+1)+'–'+(page.offset+page.items.length)+' / '+page.total+'</span>'
  +'<button class="button" data-action="session-next" '+(page.offset+page.limit>=page.total?'disabled':'')+'>'+uiText('Siguiente →','Next →')+'</button></div>';
}
function operationsMaintenance(value){
 if(!Array.isArray(value?.services)||!Array.isArray(value.backups)||value.backups.length>20)return null;
 if(value.services.some(row=>typeof row?.label!=='string'||!Object.hasOwn(serviceStatus,row.status)))return null;
 if(value.backups.some(row=>typeof row?.createdAt!=='string'||!Number.isFinite(Date.parse(row.createdAt))))return null;
 return value;
}
// OpenMU's configured port, read again at every render and click (the session may report it after the page loads).
const openMuAdmin=()=>'http://'+(typeof location!=='undefined'&&location.hostname==='localhost'?'localhost':'127.0.0.1')+':'+(globalThis.studioOpenMu?.port??8090);
let originalAdmin=openMuAdmin();
const adminSections=[
 [['Diagnóstico','Diagnostics'],[
  ['Network Analyzer','/network-analyzer',['Inspecciona conexiones y paquetes del juego.','Inspect game connections and packets.']],
  ['Log Files','/logfiles',['Registros del servidor.','Server logs.']],
  ['Logging Configuration','/logging-configuration',['Niveles y destinos de los registros.','Log levels and destinations.']],
  ['Audit History','/audit',['Registro de operaciones del administrador original.','The OpenMU audit log.']],
 ]],
 [['Operación','Operations'],[
  ['Servers','/servers',['Canales, listeners y configuración de cada servidor.','Channels, listeners and server settings.']],
  ['Online Accounts','/logged-in',['Sesiones de jugadores y Offline Helper.','Player sessions and Offline Helper.']],
  ['Setup','/setup',['Estado de la base, copias e instalación.','Database, backups and installation status.']],
  ['Config Updates','/config-updates',['Actualizaciones de configuración.','Configuration updates.']],
  ['Admin Users','/users',['Usuarios administrativos y roles.','Administrator accounts and roles.']],
  ['API Keys','/api-keys',['Gestión de accesos mediante clave.','Manage API key access.']],
 ]],
 [['Comunidad y economía','Community and economy'],[['Accounts','/accounts',['Crear y administrar cuentas.','Create and manage accounts.']],['Guilds','/guilds',['Guilds, alianzas y miembros.','Guilds, alliances and members.']],['Leaderboards','/leaderboards',['Rankings de minijuegos.','Mini-game rankings.']],['Cash Shop','/cash-shop-catalog',['Categorías, paquetes y precios.','Categories, packages and prices.']]]],
 [['Configuración','Configuration'],[
  [['Configuración completa','Full configuration'],'/edit-config/MUnique.OpenMU.DataModel.Configuration.GameConfiguration/',['Items, Monsters, Skills y reglas del mundo.','Items, Monsters, Skills and game rules.']],
  ['Map Editor','/map-editor',['Spawns y Gates por mapa.','Spawns and Gates by map.']],
  ['Terrain Editor','/terrain-editor',['Terreno y atributos de las celdas.','Terrain and cell attributes.']],
  ['Castle Siege','/castle-siege',['Estado, Guild propietaria e impuestos.','State, owning Guild and taxes.']],
  ['Content Activation','/content-activation',['Contenido activo de la configuración.','Content enabled in the configuration.']],
  ['Plugins','/plugins',['Extensiones y compatibilidad.','Extensions and compatibility.']],
  ['Chat Commands','/chat-commands',['Comandos disponibles y permisos.','Available commands and permissions.']],
 ]],
];
function renderOfflineSessions(){
 const {loading,page,error}=offlineState;
 const heading=uiText('Sesiones de Offline Helper','Offline Helper sessions');
 const location=originalAdmin+'/login?returnUrl=logged-in';
 const buttons=page?'<div class="world-pagination"><button class="button" data-action="offline-prev" '+(loading||page.offset===0?'disabled':'')+'>'+uiText('← Anterior','← Previous')+'</button><span>'+esc(page.total?String(page.offset+1)+'–'+String(page.offset+page.items.length)+' / '+page.total:'0')+'</span><button class="button" data-action="offline-next" '+(loading||page.offset+25>=page.total?'disabled':'')+'>'+uiText('Siguiente →','Next →')+'</button></div>':'';
 const rows=page?.items.map(row=>'<li><div><strong>'+esc(row.characterName)+'</strong><small>'+esc(row.loginName)+' · Server '+row.serverId+' · '+esc(dateLabel(row.startedAt))+'</small></div>'
  +(!state.previewMode&&/^[A-Za-z0-9]{3,10}$/.test(row.loginName)?'<button class="button" type="button" data-action="account-stopOffline" data-generation="'+esc(row.generation)+'">'+uiText('Detener Helper','Stop Helper')+'</button>':'')+'</li>').join('');
 return '<section class="ops-panel ops-offline" aria-labelledby="ops-offline-title" aria-busy="'+loading+'"><div class="ops-section-head"><div><h2 id="ops-offline-title">'+heading+'</h2><p class="muted">'+uiText('Personajes que siguen en juego con Offline Helper.','Characters still in game with Offline Helper.')+'</p></div><button type="button" class="button" data-action="offline-refresh" '+(loading?'disabled':'')+'>'+uiText('Actualizar','Refresh')+'</button></div>'
  +(loading?'<p role="status">'+uiText('Consultando Offline Helper…','Loading Offline Helper…')+'</p>':error
   ?'<p role="status">'+esc(error.message)+(error.status===428?' <a href="'+location+'" target="_blank" rel="noopener">'+uiText('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a>':'')+'</p>'
   :page?.items.length?'<ul class="ops-list ops-offline-list">'+rows+'</ul>'+buttons:'<p class="muted">'+uiText('Sin sesiones de Offline Helper.','No Offline Helper sessions.')+'</p>'+buttons)+'</section>';
}
async function loadOffline(offset=0){
 if(offlineState.loading)return;
 const auth=state.authGeneration;
 offlineState.loading=true;offlineState.error=null;render();
 try{
  const page=await api('studio-accounts/offline-sessions?'+new URLSearchParams({offset}));
  if(auth!==state.authGeneration)return;
  if(page.offset!==offset||page.limit!==25||!Number.isInteger(page.total)||!Array.isArray(page.items)||page.items.some(row=>!row?.generation||!row?.accountId||!Number.isInteger(row.serverId)))throw Error(uiText('OpenMU devolvió una lista incompleta.','OpenMU returned an incomplete list.'));
  offlineState.page=page;
 }catch(error){if(auth===state.authGeneration){offlineState.page=null;offlineState.error=error;}}
 finally{if(auth===state.authGeneration){offlineState.loading=false;render();}}
}


function renderOperationsDiagnostics(loading){
 const {diagnostics,diagnosticsError}=operationState;
 const pending=diagnostics?.pendingConfigurationUpdates;
 const labels=[
  ['version',uiText('Versión de OpenMU','OpenMU version'),diagnostics?.version??'—'],
  ['database',uiText('Conexión a la base','Database connection'),diagnostics?.databaseReachable===true?uiText('Disponible','Reachable'):diagnostics?.databaseReachable===false?uiText('Sin conexión','Unavailable'):'—'],
  ['updates',uiText('Actualizaciones de configuración pendientes','Pending configuration updates'),numberOrDash(pending)]
 ];
 const message=loading?uiText('Consultando diagnóstico…','Loading diagnostics…'):diagnosticsError?.status===428
  ?uiText('Inicia sesión como Administrator en OpenMU.','Sign in as an Administrator in OpenMU.')
  :!diagnostics?uiText('OpenMU no confirmó el diagnóstico.','OpenMU diagnostics unavailable.'):'';
 return '<section class="ops-panel" aria-labelledby="ops-diagnostics-heading" aria-busy="'+loading+'"><h2 id="ops-diagnostics-heading">'+uiText('Diagnóstico de OpenMU','OpenMU diagnostics')+'</h2>'
  +(diagnostics?'<dl class="ops-facts">'+labels.map(([key,label,value])=>'<div><dt>'+label+'</dt><dd data-diagnostic="'+key+'">'+esc(value)+'</dd></div>').join('')+'</dl>'
   :'<p class="muted" role="status">'+esc(message)+(diagnosticsError?.status===428?' <a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'+uiText('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a>':'')+'</p>')
  +'<div class="ops-diagnostic-links"><a href="'+originalAdmin+'/config-updates" target="_blank" rel="noopener">'+uiText('Abrir Config Updates','Open Config Updates')+' ↗</a><a href="'+originalAdmin+'/logfiles" target="_blank" rel="noopener">'+uiText('Abrir Log Files','Open Log Files')+' ↗</a></div></section>';
}

function renderOperationsBackups(services,loading){
 const backup=services?.backups[0],verification=services?.restoreVerification;
 const name=value=>typeof value==='string'&&/^openmu-\d{8}-\d{6}\.dump$/.test(value)?value:'—';
 const backupMarkup=backup
  ?'<span>'+name(backup.name)+'</span><small>'+esc(dateLabel(backup.createdAt))+'</small>'
  :loading?uiText('Consultando…','Loading…'):services?uiText('Sin archivos .dump locales. Exporta una copia desde OpenMU abajo.','No local .dump files. Export a backup from OpenMU below.'):uiText('No disponible','Unavailable');
 const restoreMarkup=verification?.status==='verified'
  ?'<span>'+name(verification.backupName)+'</span><small>'+esc(dateLabel(verification.checkedAt))
   +(Number.isSafeInteger(verification.tableCount)&&verification.tableCount>0?' · '+verification.tableCount+' '+uiText('tablas','tables'):'')+'</small>'
  :loading?uiText('Consultando…','Loading…'):verification?.status==='failed'
   ?uiText('La última prueba falló','Latest check failed'):uiText('Sin verificación disponible','Verification unavailable');
 return '<section class="ops-panel" aria-labelledby="ops-backup-heading"><h2 id="ops-backup-heading">'+uiText('Respaldos','Backups')+'</h2>'
  +'<dl class="ops-facts ops-backup-facts"><div><dt>'+uiText('Copia más reciente','Latest backup')+'</dt><dd data-backup="latest">'+backupMarkup+'</dd></div>'
  +'<div><dt>'+uiText('Última restauración verificada','Last verified restore')+'</dt><dd data-backup="verified">'+restoreMarkup+'</dd></div></dl>'
  +'<a href="'+originalAdmin+'/setup" class="plain-link" target="_blank" rel="noopener">'+uiText('Abrir Setup en OpenMU ↗','Open Setup in OpenMU ↗')+'</a></section>';
}

function renderOperations(openDetails){
 const {loading,services,online,checkedAt}=operationState;
 const rows=online?.items??[];
 const originals=adminSections.map(([label,links])=>'<section class="ops-link-group" lang="'+uiText('es','en')+'"><h3>'+uiText(...label)+'</h3>'+links.map(([name,path,detail])=>
  '<a href="'+originalAdmin+path+'" target="_blank" rel="noopener"><strong>'+(Array.isArray(name)?uiText(...name):name)+' <span aria-hidden="true">↗</span></strong><small>'+uiText(...detail)+'</small></a>'
 ).join('')+'</section>').join('');
 return '<main class="main"><header class="topbar"><span>Studio / <strong>'+uiText('Operación','Operations')+'</strong></span><span>OpenMU local</span></header>'+
 '<div class="workspace operations-workspace" lang="'+uiText('es','en')+'"><div class="ops-heading studio-cover studio-cover-audit"><div><h1>'+uiText('Operación','Operations')+'</h1><p class="muted">'+uiText('Estado de tu mundo, sesiones y respaldos.','World status, sessions and backups.')+'</p></div><div class="ops-header-actions">'+
 (operationState.channelsCheckedAt&&!loading?'<p class="ops-snapshot">'+uiText('Canales consultados · ','Channels checked · ')+esc(dateLabel(operationState.channelsCheckedAt))+'</p>':'')+
 '<a class="button secondary" href="#ops-directory-heading">'+uiText('Herramientas de OpenMU','OpenMU tools')+'</a><button id="operations-refresh" class="button" type="button" data-action="operations-refresh" '+(loading?'disabled':'')+'>'+uiText('↻ Actualizar','↻ Refresh')+'</button></div></div>'+
 renderChannels({page:operationState.channels,loading,error:operationState.channelError,preview:state.previewMode,open:operationState.openChannels,announced:operationState.announced??{}},{t:uiText,esc,originalAdmin})+
 (!state.previewMode&&!loading&&operationState.channels?.items.some(row=>row.canAnnounce)?'<div class="ops-announce-all"><button type="button" class="button" data-action="channels-announce-all">'+uiText('Anuncio a todos los canales en ejecución','Announcement to all running channels')+'</button>'
  +(operationState.announcedAll?'<p class="channel-announced" role="status">'+esc(operationState.announcedAll)+'</p>':'')+'</div>':'')+
 renderServices({page:operationState.serviceList,loading,error:operationState.serviceError,preview:state.previewMode},{t:uiText,esc,originalAdmin})+
 '<div class="ops-overview" aria-busy="'+loading+'"><section class="ops-panel" aria-labelledby="ops-service-heading"><h2 id="ops-service-heading">'+uiText('Servicios locales','Local services')+'</h2>'+
 (services?'<ul class="ops-list">'+services.services.map(row=>'<li><span>'+esc(uiText(row.label,Object.hasOwn(serviceLabels,row.id)?serviceLabels[row.id]:row.label))+'</span><span class="ops-state" data-state="'+esc(row.status)+'"'+(row.detectedBy==='port'?' title="'+esc(uiText('Responde en el puerto '+row.port+'; iniciado fuera del launcher','Answers on port '+row.port+'; started outside the launcher'))+'"':'')+'>'+esc(uiText(...serviceStatus[row.status]))+'</span></li>').join('')+'</ul>':'<p class="muted">'+(loading?uiText('Consultando servicios…','Loading services…'):uiText('Sin lectura de servicios.','Service data unavailable.'))+'</p>')+
 '<p class="small muted">'+uiText('Estado de los procesos locales · ','Local process status · ')+(services?esc(dateLabel(services.checkedAt)):'—')+'</p></section>'+
 renderOperationsDiagnostics(loading)+renderOperationsBackups(services,loading)+'</div>'+
 renderMaintenanceDetails({diagnostics:operationState.diagnostics,services,loading,open:openDetails,exportState:operationState.exportState},{t:uiText,esc,dateLabel,originalAdmin})+
 '<section class="ops-panel" aria-labelledby="ops-online-heading" aria-busy="'+loading+'"><div class="ops-section-head"><div><h2 id="ops-online-heading">'+uiText('Cuentas conectadas','Connected accounts')+'</h2><p class="muted">'+uiText('Sesiones de jugador registradas por OpenMU. Las sesiones de Offline Helper se listan aparte, en su propio panel.','Player sessions recorded by OpenMU. Offline Helper sessions are listed separately, in their own panel.')+'</p></div><a href="'+originalAdmin+'/logged-in" class="plain-link">'+uiText('Abrir Online Accounts ↗','Open Online Accounts ↗')+'</a></div>'+
 (online?(rows.length?sessionTable(online)+sessionPages(online):'<p class="ops-empty">'+uiText('No hay cuentas conectadas en esta consulta.','No accounts are connected in this snapshot.')+'</p>')
  :'<p class="ops-empty">'+(loading?uiText('Consultando sesiones…','Loading sessions…'):operationState.sessionError?esc(operationState.sessionError.message):uiText('No se pudo consultar la lista de sesiones.','Unable to load sessions.'))
   +(operationState.sessionError?.status===428?' <a href="'+originalAdmin+'/login?returnUrl=logged-in" target="_blank" rel="noopener">'+uiText('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a>':'')+'</p>')+
 '<p class="small muted" role="status">'+(operationState.notice?esc(operationState.notice)+' · ':'')+(loading?uiText('Actualizando…','Refreshing…'):checkedAt?uiText('Vista actualizada · ','View updated · ')+esc(dateLabel(checkedAt)):'')+'</p></section>'+
 renderOfflineSessions()+'<section class="ops-directory" aria-labelledby="ops-directory-heading"><h2 id="ops-directory-heading" tabindex="-1">'+uiText('Herramientas de OpenMU','OpenMU tools')+'</h2><p class="muted">'+uiText('Abre cada herramienta en el administrador original, en otra pestaña.','Open each tool in the original administration panel in a new tab.')+'</p><div class="ops-links">'+originals+'</div></section></div></main>';
}
async function loadOperations({fromRefresh=false,offset=operationState.offset}={}){
 if(operationState.loading)return;
 const auth=state.authGeneration;
 operationState.loading=true;
 void loadOffline();
 operationState.services=null;
 operationState.diagnostics=null;
 operationState.diagnosticsError=null;
 operationState.online=null;
 operationState.checkedAt=null;
 operationState.sessionError=null;
 operationState.channelError=null;
 render();
 const [maintenance,diagnostics,sessions,channels,serviceList]=await Promise.allSettled([
  api('maintenance'),
  api('studio-maintenance'),
  api('studio-accounts/connected-sessions?'+new URLSearchParams({offset})),
  api('studio-accounts/channels').then(page=>({page,checkedAt:new Date().toISOString()})),
  api('studio-services/services')
 ]);
 if(auth!==state.authGeneration||!state.authenticated)return;
 const result=maintenance.status==='fulfilled'?maintenance.value:null;
 operationState.services=operationsMaintenance(result);
 if(diagnostics.status==='fulfilled')operationState.diagnostics=diagnostics.value;
 else operationState.diagnosticsError=diagnostics.reason;
 if(sessions.status==='fulfilled'){
  operationState.online=sessions.value;
  operationState.offset=offset;
  operationState.checkedAt=new Date().toISOString();
 }else operationState.sessionError=sessions.reason;
 operationState.channels=channels.status==='fulfilled'?channels.value.page:null;
 operationState.channelsCheckedAt=channels.status==='fulfilled'?channels.value.checkedAt:null;
 if(channels.status==='rejected')operationState.channelError=channels.reason;
 operationState.serviceList=serviceList.status==='fulfilled'?serviceList.value:null;
 operationState.serviceError=serviceList.status==='rejected'?serviceList.reason:null;
 operationState.loading=false;
 const active=document.activeElement;
 const navigation=active?.closest?.('a[href]');
 const href=navigation?.getAttribute('href');
 const restoreFocus=fromRefresh&&(active===document.body||active?.id==='operations-refresh');
 render();
 if(href){
  const replacement=Array.from(root.querySelectorAll('a[href]')).find(link=>link.getAttribute('href')===href);
  replacement?.focus({preventScroll:true});
 }else if(restoreFocus)focusControl('operations-refresh');
 if(operationState.online&&offset>0&&!operationState.online.items.length)await loadOperations({fromRefresh,offset:0});
}
function renderOperationsShell(openDetails){
 if(typeof document!=='undefined')document.title='Mi MU Studio · '+uiText('Operación','Operations');
 return '<section class="studio-shell operations-shell">'+renderStudioSidebar({active:'operations',hostname:typeof location!=='undefined'?location.hostname:undefined,language:uiText('es','en'),navigation:'items'})+renderOperations(openDetails)+'</section>';
}
const context=()=>({generation:state.selectionGeneration,identity:identity(),action:state.previewAction,...(state.previewAction==='itemBatch'?{catalog:state.gift?.id,level:state.giftLevel,quantity:giftQuantity(),vault:state.giftVault,options:giftOptions(),ancient:state.giftAncient}:state.previewAction==='item'?{catalog:state.gift?.id,options:giftOptions(),ancient:state.giftAncient,vault:state.giftVault,fenrir:state.fenrir}:state.previewAction==='itemRemove'?{selection:state.selected,payload:state.previewPayload}:['equipment','equipmentAncient','equipmentHarmony','equipmentSockets'].includes(state.previewAction)?{selection:state.selected,options:optionDraft(),ancient:ancientDraft(),harmony:harmonyDraft(),sockets:socketDraft(),payload:state.previewPayload}:{selection:state.selected,destination:state.destination,slot:destinationSlot(state.data,state.selected,state.destination,state.slot)})});
function invalidate(){gate.invalidate();state.previewAction=null;state.previewLevel=null;state.previewPayload=null;}
const giftCapabilitiesReady=()=>!state.giftCapabilitiesLoading&&!state.giftCapabilitiesError&&creationCapabilitiesMatch(state.giftCapabilities,state.data,state.gift?.id,giftOptions());
const batchEligible=()=>kundunBatchEligible(state.gift,state.giftLevel);
function giftQuantity(){
 if(!batchEligible())return 1;
 const value=Number(state.giftQuantity);
 return /^[1-9][0-9]?$/.test(state.giftQuantity)&&value<=KUNDUN_BATCH_MAXIMUM?value:null;
}
function batchOptionsAreDefault(){
 const options=giftOptions();
 return !options.skill&&!options.luck&&options.optionLevel===0&&options.excellentOptions===0&&state.giftAncient.setId===null&&state.giftAncient.bonusLevel===0;
}
function batchSpaceFeedback(){
 const quantity=giftQuantity(),destination=state.giftVault?'Vault':'Inventory';
 if(quantity===null)return {state:'warning',message:uiText('Introduce entre 1 y 30 Items.','Enter between 1 and 30 Items.')};
 const space=kundunBatchSpace(state.data,state.giftVault),cell=quantity===1?uiText('casilla','cell'):uiText('casillas','cells');
 if(!space.ready){
  if(space.reason==='online')return {state:'neutral',message:uiText('Cierra la sesión en el juego y actualiza para comprobar el espacio.','Sign out of the game and refresh to check space.')};
  if(space.reason==='missingVault')return {state:'neutral',message:uiText('Abre el Vault Keeper en el juego y actualiza para comprobar el espacio.','Open the Vault Keeper in the game and refresh to check space.')};
  return {state:'neutral',message:uiText('Actualiza el destinatario para comprobar el espacio.','Refresh the recipient to check space.')};
 }
 const usage=uiText(quantity+' '+cell+' · '+space.free+' '+(space.free===1?'libre':'libres')+' en '+destination,quantity+' '+cell+' · '+space.free+' free in '+destination);
 if(quantity>space.free)return {state:'warning',message:usage+'. '+uiText('Libera espacio o reduce la cantidad.','Free up space or reduce the quantity.')};
 if(quantity>1&&!batchOptionsAreDefault())return {state:'warning',message:usage+'. '+uiText('Restablece las Options del Item para preparar un lote.','Reset the Item Options to prepare a batch.')};
 return {state:'ready',message:usage};
}
function giftReviewLabel(quantity=giftQuantity()){
 if(quantity===null)return uiText('Revisar entrega','Review delivery');
 return quantity>1?uiText('Revisar entrega de '+quantity+' Items','Review delivery of '+quantity+' Items'):uiText('Revisar entrega de 1 Item','Review delivery of 1 Item');
}
function giftRequest(){
 if(!state.gift)throw new Error(uiText('Elige un Item.','Choose an Item.'));
 if(!state.catalogOpen)throw new Error(uiText('Abre el catálogo para preparar una entrega.','Open the catalog to prepare a delivery.'));
 if(state.giftVault&&state.data.vault===null)throw new Error(uiText('Abre el Vault Keeper en el juego y actualiza.','Open the Vault Keeper in the game and refresh.'));
 const quantity=giftQuantity();
 if(quantity===null)throw new Error(batchSpaceFeedback().message);
 if(quantity>1){
  if(!batchOptionsAreDefault())throw new Error(batchSpaceFeedback().message);
  return kundunBatchRequest(state.data,state.gift,state.giftLevel,quantity,state.giftVault);
 }
 if(!giftCapabilitiesReady())throw new Error(uiText('Espera a consultar las Options para este personaje.','Wait for this character’s item Options to load.'));
 return itemRequest(state.data,{...state.gift,editCapabilities:state.giftCapabilities.editCapabilities},giftOptions(),state.giftAncient,state.giftVault,state.gift.group===13&&state.gift.number===37?state.fenrir:null);
}
function giftValid(){try{giftRequest();return true;}catch{return false;}}
function updateBatchPlacement(){
 const pending=gate.pending?.body.action==='itemBatch'?gate.pending:null;
 const quantity=giftQuantity();
 const vault=pending?.body.vault??state.giftVault;
 const destination=vault?'vault':'inventory';
 const canPlan=state.catalogOpen&&batchEligible()&&quantity>1&&batchSpaceFeedback().state==='ready';
 const space=canPlan&&!pending?kundunBatchSpace(state.data,vault):null;
 const planned=new Set(pending?.result.after?.itemBatch?.slots??space?.slots?.slice(0,quantity)??[]);
 for(const cell of root.querySelectorAll('.storage-grid [data-drop-slot]')){
  const marked=cell.dataset.dropDestination===destination&&planned.has(Number(cell.dataset.dropSlot));
  cell.classList.toggle('studio-batch-planned',marked);
  cell.classList.toggle('studio-batch-reviewed',marked&&!!pending);
 }
 for(const label of root.querySelectorAll('[data-batch-preview]')){
  label.hidden=label.dataset.batchPreview!==destination||planned.size===0;
  label.textContent=label.hidden?'':uiText(planned.size+' casillas previstas',planned.size+' planned cells');
 }
}
function updateGiftQuantity(value){
 if(!state.catalogOpen||!writable()||gate.pending||!batchEligible())return;
 invalidate();state.giftQuantity=value;
 const feedback=batchSpaceFeedback(),status=root.querySelector('#gift-space-feedback'),access=root.querySelector('#gift-batch-access'),review=root.querySelector('[data-action="prepare-gift"]');
 if(status){status.textContent=feedback.message;status.dataset.status=feedback.state;}
 if(access)access.hidden=!(giftQuantity()>1);
 const input=root.querySelector('#gift-quantity');
 if(input&&input.value!==value)input.value=value;
 for(const shortcut of root.querySelectorAll('[data-action="gift-quantity-shortcut"]')){
  shortcut.setAttribute('aria-pressed',String(shortcut.dataset.quantity===value));
 }
 if(review){review.textContent=giftReviewLabel();review.disabled=!giftValid();}
 updateBatchPlacement();
 persistNavigation();
}
async function loadGiftCapabilities(){
 if(!state.gift||!snapshotReadStatus(state.data).ready)return;
 const request=++state.giftCapabilitiesRequest,generation=state.selectionGeneration,auth=state.authGeneration,recipient=structuredClone(identity()),itemId=state.gift.id,options=giftOptions();
 const current=()=>request===state.giftCapabilitiesRequest&&generation===state.selectionGeneration&&auth===state.authGeneration&&JSON.stringify(identity())===JSON.stringify(recipient)&&state.gift?.id===itemId&&JSON.stringify(giftOptions())===JSON.stringify(options);
 state.giftCapabilitiesLoading=true;state.giftCapabilitiesError=null;render();
 const query='name='+encodeURIComponent(recipient.characterName)+'&itemId='+encodeURIComponent(itemId)+optionKeys.map(key=>'&'+key+'='+encodeURIComponent(options[key])).join('');
 try{
  const result=await api('item-capabilities?'+query);if(!current())return;
  if(!creationCapabilitiesMatch(result,state.data,itemId,options))throw new Error('Las capacidades recibidas no corresponden al destinatario y a todas las Options elegidas.');
  if(state.gift.group===13&&state.gift.number===37&&result.editCapabilities.skill!==options.skill){state.giftOptions.skill=result.editCapabilities.skill;void loadGiftCapabilities();return;}
  state.giftCapabilities=result;
  try{validateAncient(result.editCapabilities,state.giftAncient,{creation:true});}catch{state.giftAncient={setId:null,bonusLevel:0};message('Ancient se descartó del borrador: no está disponible para las Options elegidas.');}
 }catch(error){if(current()){state.giftCapabilitiesError=error.message;message(error.message,true);}}
 finally{if(current()){state.giftCapabilitiesLoading=false;render();}}
}
const catalogOwner=()=>JSON.stringify(state.catalogIdentity??identity());
const inspectorOwner=entry=>JSON.stringify([identity(),entry.storage,entry.item.id]);
const fieldSelector=element=>'[data-field="'+element.dataset.field+'"]'+(element.dataset.field.endsWith('excellent')?'[value="'+element.value+'"]':'');
function captureInspectorPosition(){
 const body=root.querySelector('.item-inspector-body');if(!body||body.dataset.recipient!==catalogOwner())return;
 state.inspectorScroll[body.dataset.owner]=body.scrollTop;
 const active=document.activeElement;
 if(active===body)state.inspectorFocus[body.dataset.owner]='.item-inspector-body';
 else if(active&&root.contains(active)&&active.dataset?.field?.startsWith('edit-'))state.inspectorFocus[body.dataset.owner]=fieldSelector(active);
}
function captureCatalogScroll(){
 captureInspectorPosition();
 const owner=catalogOwner(),storage=root.querySelector('.storage-workspace');if(storage?.dataset.owner===owner&&['character','vault'].includes(storage.dataset.view))state.storageScroll[storage.dataset.view]=storage.scrollTop;
 const panel=root.querySelector('#catalog-panel');if(!panel||panel.dataset.owner!==owner)return;
 state.catalogScroll=root.querySelector('.catalog-results-scroll')?.scrollTop??state.catalogScroll;
 state.deliveryScroll=root.querySelector('.catalog-delivery-body')?.scrollTop??state.deliveryScroll;
}
function focusControl(id,{reveal=false}={}){root.querySelector('#'+id)?.focus({preventScroll:!reveal});}
function focusAfterSelection(id,origin,options){
 const active=document.activeElement;
 if(!active||active===document.body||active===origin)focusControl(id,options);
}
function openItemSection(section){
 const target=root.querySelector('[data-item-section="'+section+'"]');
 if(!target)return;
 if(section==='harmony'){
  state.harmonyOpen=true;
  target.open=true;
 }
 target.scrollIntoView?.({block:'nearest'});
 target.focus?.({preventScroll:true});
}
function cancelPreview(){
 if(gate.applying)return;
 void discardPreparedPreview(gate.pending?.result.id,fetch);
 const focus=state.previewFocus;invalidate();message(uiText('Revisión cancelada. No se guardó ningún cambio.','Review canceled.'));render();if(focus)root.querySelector(focus)?.focus({preventScroll:true});
}
function closeCatalog(){
 if(!state.catalogOpen||gate.applying)return;
 invalidate();captureCatalogScroll();state.catalogOpen=false;message(state.operation||gate.uncertain?'Catálogo cerrado. El resultado anterior sigue pendiente de comprobar: actualiza el destinatario y consulta el Historial.':'Catálogo cerrado. El borrador se conserva para este personaje.',!!state.operation||gate.uncertain);render();
 const trigger=root.querySelector('#'+state.catalogTrigger)??root.querySelector('#catalog-trigger-global');trigger?.focus();
}
function message(value,error=false){state.notice=value;state.error=error;}
function clearCharacter({preserveDraft=false}={}){
 invalidate();state.data=null;state.loadedAt=null;state.drag=null;state.busy=false;
 if(preserveDraft)return;
 ancientOverview=null;
 state.socketOpen=false;state.socketQueries=['','','','',''];state.giftCapabilitiesRequest++;state.giftCapabilities=null;state.giftCapabilitiesLoading=false;state.giftCapabilitiesError=null;state.giftOptions=defaultOptions();state.giftAncient={setId:null,bonusLevel:0};state.selected=null;state.slot=null;state.gift=null;state.giftLevel=0;state.giftQuantity='1';state.giftVault=false;state.fenrir='red';state.destination='vault';state.query='';state.group='';state.limit=30;state.view='character';state.catalogOpen=false;state.catalogSize='comfortable';state.catalogTrigger='catalog-trigger-global';state.catalogScroll=0;state.deliveryScroll=0;state.storageScroll={character:0,vault:0};state.inspectorScroll={};state.inspectorFocus={};state.accountsExpanded=true;state.catalogIdentity=null;state.previewFocus=null;
}
function clearSession(){
 document.getElementById('studio-account-review')?.close();
 const preserved=persistNavigation();navigationReady=false;if(preserved)itemDrafts.clear();
 state.authGeneration++;state.selectionGeneration++;state.accountRequest++;state.characterRequest++;state.accountsRequest++;
 accountsSearchValue=null;
 offlineState.loading=false;offlineState.page=null;offlineState.error=null;
 operationState.loading=false;operationState.services=null;operationState.diagnostics=null;operationState.diagnosticsError=null;operationState.online=null;operationState.offset=0;operationState.sessionError=null;operationState.channels=null;operationState.channelError=null;operationState.serviceList=null;operationState.serviceError=null;operationState.announcedAll=null;operationState.checkedAt=null;operationState.notice=null;
 state.authenticated=false;state.accountName=null;state.characterName=null;state.account=null;state.accounts=[];state.accountsTotal=null;state.accountsLoading=false;state.accountLoading=false;state.characterLoading=false;state.catalog=[];state.catalogError=null;state.reconciling=false;clearCharacter();message(state.operation?'La sesión venció. Inicia sesión y actualiza el destinatario original antes de preparar otro cambio.':'La sesión venció. Inicia sesión para consultar las cuentas.',true);
}
async function api(path,data){
 const auth=state.authGeneration,controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),25000);
 try{
  const response=await fetch('/api/'+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined,credentials:'same-origin',cache:'no-store',signal:controller.signal});
  if(response.status===401&&auth===state.authGeneration){clearSession();render();}
  let result;try{result=await response.json();}catch{throw new Error('El servidor no devolvió una respuesta legible.');}
  if(response.status===428&&result?.code==='openMuReconnect')globalThis.studioOpenMu?.prompt?.(uiText('Studio comprueba tu sesión de OpenMU antes de cada cambio. Conéctala de nuevo para seguir.','Studio checks your OpenMU session before every change. Connect it again to continue.'));
  if(!response.ok)throw Object.assign(new Error(typeof result.error==='string'?result.error:'No se pudo completar la operación.'),{status:response.status,code:typeof result.code==='string'?result.code:null});
  return result;
 }catch(error){if(error.name==='AbortError')throw new Error('La consulta tardó demasiado. Actualiza antes de volver a intentarlo.');throw error;}finally{clearTimeout(timeout);}
}
async function loadAccounts(){
 if(!state.authenticated||selectionLocked())return;
 const request=++state.accountsRequest,auth=state.authGeneration,q=state.accountsQuery,offset=state.accountsOffset,filter=state.accountsFilter;
 const current=()=>auth===state.authGeneration&&request===state.accountsRequest&&q===state.accountsQuery&&offset===state.accountsOffset&&filter===state.accountsFilter;
 state.accounts=[];state.accountsTotal=null;state.accountsLoading=true;state.accountsError=null;render();
 try{
  const result=await api('accounts?q='+encodeURIComponent(q)+'&offset='+offset+(accountFilters.includes(filter)&&filter?'&state='+filter:''));if(!current())return;
  if(!Array.isArray(result.items)||result.items.length>20||!Number.isInteger(result.total)||result.total<0||result.total<result.items.length||result.offset!==offset||result.limit!==20||result.items.some(a=>typeof a?.loginName!=='string'||!a.loginName||typeof a.id!=='string'||!a.id||typeof a.state!=='string')||new Set(result.items.map(a=>a.loginName)).size!==result.items.length||new Set(result.items.map(a=>a.id.toLowerCase())).size!==result.items.length)throw new Error('La lista de cuentas está incompleta o no corresponde a esta página.');
  state.accounts=result.items;state.accountsTotal=result.total;
 }catch(error){if(current()){state.accountsError=error.message;message(error.message,true);}}
 finally{if(current()){state.accountsLoading=false;render();}}
 loadTemporaryBans();
}
/** Active temporary bans (kept by Studio): they are lifted by themselves when they end. */
async function loadTemporaryBans(){
 if(!state.authenticated||state.previewMode||operationSection)return;
 const auth=state.authGeneration;
 try{
  const result=await api('temporary-bans');
  if(auth!==state.authGeneration)return;
  state.temporaryBans=Array.isArray(result?.items)?result.items.filter(row=>typeof row?.loginName==='string'&&typeof row.accountId==='string'&&Number.isFinite(Date.parse(row.until))).slice(0,50):[];state.temporaryBansError=null;
 }catch(error){if(auth!==state.authGeneration)return;state.temporaryBans=null;state.temporaryBansError=error.message;}
 render();
}
async function selectAccount(name,{expectedId=null}={}){
 if(!state.authenticated||selectionLocked())return;
 if(!persistNavigation()&&navigationHasDrafts())throw new Error('El borrador no se pudo conservar; descártalo antes de cambiar de cuenta.');state.selectionGeneration++;const generation=state.selectionGeneration,request=++state.accountRequest,auth=state.authGeneration;++state.characterRequest;
 clearCharacter();state.accountName=name;state.characterName=null;state.account=null;state.accountLoading=true;state.characterLoading=false;
 const current=()=>auth===state.authGeneration&&generation===state.selectionGeneration&&request===state.accountRequest&&state.accountName===name;
 message('Consultando la cuenta '+name+'…');render();
 try{
  const account=await api('account?name='+encodeURIComponent(name));if(!current())return;
  const status=accountStatus(account,name,expectedId);if(!status.ready)throw new Error(status.message);
  state.account=account;message(account.characters.length?'Elige un personaje de '+name+'.':'Esta cuenta no tiene personajes en la lectura guardada.');
 }catch(error){if(current()){state.account=null;message(error.message,true);}}
 finally{if(current()){state.accountLoading=false;render();}}
}
async function selectCharacter(name,{operation=null,expectedIdentity=null,requestedView=null}={}){
 if(!state.authenticated||selectionLocked()&&(!operation||operation!==state.operation))return;
 const target=operation?.target,accountName=target?.accountName??state.accountName,accountId=target?.accountId??state.account?.id;
 const member=target?{name:target.characterName,id:target.characterId}:state.account?.characters.find(c=>c.name===name);
 if(!member||member.name!==name||!accountName||!accountId)throw new Error('El personaje no pertenece a la cuenta elegida. Vuelve a consultar la cuenta.');
 if(!persistNavigation()&&navigationHasDrafts()&&!operation)throw new Error('El borrador no se pudo conservar; descártalo antes de cambiar de personaje.');
 const previousIdentity=state.catalogIdentity??state.data?.identity,targetIdentity={accountName,accountId,characterName:name,characterId:member.id};
 if(expectedIdentity&&!sameNavigationIdentity(expectedIdentity,targetIdentity))throw new Error('La identidad guardada ya no corresponde a este personaje. Vuelve a elegirlo.');
 const preserveDraft=!!previousIdentity&&Object.keys(targetIdentity).every(key=>previousIdentity[key]===targetIdentity[key]);
 captureCatalogScroll();state.selectionGeneration++;const generation=state.selectionGeneration,request=++state.characterRequest,auth=state.authGeneration;++state.accountRequest;
 clearCharacter({preserveDraft});state.accountName=accountName;state.characterName=name;state.characterLoading=true;state.accountLoading=false;
 const current=()=>auth===state.authGeneration&&generation===state.selectionGeneration&&request===state.characterRequest&&state.accountName===accountName&&state.characterName===name;
 message('Consultando '+accountName+' / '+name+'…');render();
 try{
  const account=await api('account?name='+encodeURIComponent(accountName));if(!current())return;
  const status=accountStatus(account,accountName,accountId),freshMember=account?.characters?.find(c=>c.name===name&&c.id===member.id);
  if(!status.ready||!freshMember)throw new Error('La cuenta o la pertenencia del personaje cambió. Vuelve a elegir la cuenta.');
  const result=await api('character?name='+encodeURIComponent(name));if(!current())return;
  if(result?.character?.name!==name||result?.character?.id!==member.id)throw new Error('La consulta devolvió otro personaje. No se cargó su información.');
  const data={...result,identity:{accountName,accountId,characterName:name,characterId:member.id},accountOnline:account.online};
  state.account=account;state.data=data;itemDrafts.reconcile(data);state.giftCapabilitiesLoading=false;state.catalogIdentity=structuredClone(data.identity);state.loadedAt=new Date();if(!preserveDraft)state.accountsExpanded=false;if(state.selected&&!selected())state.selected=null;const restored=restoreItemsContext(navigation,state,itemDrafts);
  if(requestedView==='character'||requestedView==='vault'){
   state.view=requestedView;
   state.accountsExpanded=false;
  }
  if(operation){
   if(!snapshotReadStatus(data).ready)throw new Error('La lectura del destinatario sigue incompleta. La operación permanece bloqueada.');
   const receipt=await recovery.reconcile(operation.id);if(!current()||operation!==state.operation)return;
   if(!receipt||!recoveryResolved(receipt)){message(recovery.error??'El resultado todavía no se puede acreditar. No repitas el cambio.',true);return;}
   if(!sameNavigationIdentity(receipt.identity,operation.target))throw new Error('La comprobación pertenece a otra cuenta o personaje.');
   gate.acknowledgeRead();
   state.operation=null;state.uncertainId=null;message(receipt.resolution==='not_submitted'?'La operación no se envió. Revisa los datos y prepara una nueva revisión.':receipt.resolution==='manual'?'Un Administrator resolvió la operación manualmente. Revisa los valores actuales antes de otro cambio.':'Cambio comprobado y destinatario consultado de nuevo: '+accountName+' / '+name+'.');
  }else message(restored.legacyPreserved?'Borrador anterior conservado, no aplicado. Puedes volver a la versión anterior para revisarlo.':restored.discarded?'El estado guardado cambió; se descartaron borradores anteriores.':statusMessageText(permission().message,uiText('es','en')),!permission().ready);
  if(state.gift)void loadGiftCapabilities();
 }catch(error){if(current()){state.data=null;state.selected=null;state.loadedAt=null;message(error.message,true);}}
 finally{if(current()){state.characterLoading=false;state.reconciling=false;render();}}
}
async function backToAccounts(){
 if(selectionLocked())return;if(!persistNavigation()&&navigationHasDrafts())throw new Error('El borrador no se pudo conservar; descártalo antes de salir de la ficha.');
 state.selectionGeneration++;state.accountRequest++;state.characterRequest++;clearCharacter();state.accountName=null;state.characterName=null;state.account=null;state.accountLoading=false;state.characterLoading=false;
 message('Elige una cuenta y después un personaje.');render();await loadAccounts();
}
async function refresh(){
 if(gate.applying||state.busy||state.reconciling)return;
 if(state.operation){state.reconciling=true;await selectCharacter(state.operation.target.characterName,{operation:state.operation});}
 else if(state.characterName&&state.account)await selectCharacter(state.characterName);
 else if(state.accountName)await selectAccount(state.accountName);
 else await loadAccounts();
}
async function loadCatalog(){
 const auth=state.authGeneration;
 try{const catalog=await api('catalog');if(auth!==state.authGeneration)return;state.catalog=Array.isArray(catalog.items)?catalog.items:[];state.catalogError=Array.isArray(catalog.items)?null:'El catálogo no está disponible.';render();}
 catch(error){if(auth===state.authGeneration){state.catalogError=error.message;render();}}
}
function navigationHasDrafts(){return !!state.gift||itemDrafts.exportRecords().some(record=>sameNavigationIdentity(record.identity,state.data?.identity));}
function persistNavigation(){
 if(!navigationReady||!navigation||!state.authenticated||state.accountLoading||state.characterLoading)return true;
 try{const saved=rememberItemsContext(navigation,state,itemDrafts);navigationFailure=!saved;return saved;}catch(error){navigationFailure=true;message(error.message,true);return false;}
}
async function boot(){
 const auth=state.authGeneration;navigationReady=false;
 try{
  const session=await api('session');if(auth!==state.authGeneration)return;
  state.authenticated=true;state.previewMode=session.preview===true;
  if(operationSection){await loadOperations();return;}
  navigation=createNavigationState({owner:session.ownerId,onError:error=>message(error.message,true)});
  recoveryDispose?.();recovery=createOperationRecovery({api,ownerId:session.ownerId,onChange:()=>{if(auth===state.authGeneration&&state.authenticated)render();}});
  recoveryDispose=bindRecoveryPanel(root,recovery,{onResolved:async receipt=>{if(auth!==state.authGeneration)return;if(state.operation?.id===receipt.id){state.operation=null;state.uncertainId=null;gate.acknowledgeRead();}await refresh();},onError:error=>{message(error.message,true);render();}});
  await recovery.initialize();if(auth!==state.authGeneration)return;
  const saved=savedItemsContext(navigation);state.accountsQuery=typeof saved.browser?.accountsQuery==='string'?saved.browser.accountsQuery.slice(0,60):'';state.accountsOffset=Number.isInteger(saved.browser?.accountsOffset)&&saved.browser.accountsOffset>=0&&saved.browser.accountsOffset<=100000?saved.browser.accountsOffset:0;
  const pending=recovery.current;
  if(pending?.scope==='items'&&pending.identity)state.operation={id:pending.id,target:structuredClone(pending.identity),request:pending.request,result:pending.review,confirmed:false};
  const target=state.operation?{...state.operation.target,expectedIdentity:state.operation.target}:itemsInitialTarget(navigation,typeof location==='undefined'?'':location.search);
  await Promise.all([loadCatalog(),loadAccounts()]);
  if(state.operation)await refresh();
  else if(target){
   await selectAccount(target.accountName,{expectedId:target.expectedIdentity?.accountId??target.expectedAccountId??null});
   if(state.account&&target.characterName)await selectCharacter(target.characterName,{expectedIdentity:target.expectedIdentity??null});
   if(target.view)state.view=target.view;
  }else message('Elige una cuenta y después un personaje.');
  navigationReady=true;render();
 }catch(error){if(auth===state.authGeneration){message(error.message,true);render();}}
}

async function prepare(body,focus=null){
 if(!writable())throw new Error(state.previewMode?'Esta candidata permite consultar. Los cambios están deshabilitados.':gate.uncertain?'Actualiza y revisa el resultado anterior antes de repetir.':permission().message);
 if(body.characterName!==state.data.identity.characterName)throw new Error('El destinatario cambió.');
 if(body.action==='inventoryMove'){state.destination=body.payload.to==='inventory'&&body.payload.slot<state.data.storageRules.equipmentSlots?'equipment':body.payload.to;state.slot=body.payload.slot;}
 state.previewFocus=focus??'[data-action="'+(['item','itemBatch'].includes(body.action)?'prepare-gift':body.action==='equipment'?'prepare-options':body.action==='equipmentAncient'?'prepare-ancient':'prepare-move')+'"]';state.previewAction=body.action;state.previewLevel=body.action==='equipment'?body.payload.level:null;state.previewPayload=body.payload?structuredClone(body.payload):null;
 if(body.action==='equipmentSockets'){state.previewFocus='[data-socket-action="review"]';state.socketOpen=true;}
 if(body.action==='equipmentHarmony'){state.previewFocus='[data-harmony-action="review"]';state.harmonyOpen=true;}
 const key=snapshotKey(state.data),selection=structuredClone(context()),ticket=gate.begin(key,selection),data=state.data,generation=state.selectionGeneration,auth=state.authGeneration;
 const current=()=>auth===state.authGeneration&&generation===state.selectionGeneration;
 state.busy=true;message(uiText('OpenMU está comprobando la operación…','OpenMU is verifying the operation…'));render();
 try{
  const result=await api('preview',body);if(!current())return;
  const fields=previewFields(result,body,data,uiText('es','en'),{mapNames:{0:'Lorencia',...state.moveMapNames}});
  if(!gate.accept(ticket,result,body,snapshotKey(state.data),context(),fields)){message('La selección o el destino cambió durante la consulta. Prepara una nueva revisión.',true);return;}
  message(uiText('Vista previa del servidor preparada. Todavía no se guardó ningún cambio.','Review ready. Confirm to save the change.'));
 }catch(error){if(current()){invalidate();message(error.message,true);}}
 finally{if(current()){state.busy=false;render();}}
}
async function apply(){
 if(state.busy||gate.applying||!writable())return;
 let pending;try{pending=gate.consume(snapshotKey(state.data),context());}catch(error){message(error.message,true);render();return;}
 const operation={id:pending.result.id,target:structuredClone(state.data.identity),request:structuredClone(pending.body),result:pending.result,confirmed:false},auth=state.authGeneration,generation=state.selectionGeneration;state.operation=operation;
 state.busy=true;message('Guardando una sola operación para '+operation.target.accountName+' / '+operation.target.characterName+'…');render();
 try{
  const applied=await recovery.submit(operation.id);
  if(auth!==state.authGeneration||generation!==state.selectionGeneration){gate.finish(true);state.uncertainId=operation.id;return;}
  operation.confirmed=true;gate.finish();if(pending.body.action==='itemBatch')state.giftQuantity='1';
  if(applied?.notSaved)message(uiText('Aplicado en el juego, pero OpenMU aún no pudo guardarlo: se guardará con el próximo guardado del personaje. Comprueba el Zen antes de repetir.','Applied in the game, but OpenMU could not save it yet: the character’s next save stores it. Check the Zen before repeating.'),true);
  else message('Cambio guardado. Consultando el destinatario…');
 }catch(error){gate.finish(true);state.uncertainId=operation.id;if(auth===state.authGeneration)message(error.message+' No repitas la operación: actualiza y consulta el Historial.',true);}
 finally{if(auth===state.authGeneration)state.busy=false;render();}
 if(operation.confirmed)await refresh();
}
function currentPlace(entry){return entry.storage==='vault'?'Vault':entry.item.itemSlot<state.data.storageRules.equipmentSlots?'Equipment · '+(gearNames[entry.item.itemSlot]??entry.item.itemSlot):'Inventory · '+entry.item.itemSlot;}
function selectItem(selection){
 if(state.selected?.id===selection.id&&state.selected.storage===selection.storage)return;
 state.selected=selection;
 state.harmonyQuery='';
 state.socketQueries=['','','','',''];
 state.socketOpen=false;
 state.slot=null;
 state.destination=selection.storage==='inventory'&&validDestinations(state.data,selection,'vault').length?'vault':'inventory';
}
function itemSelectionFocus({id,storage}){
 const key=id.replace(/[\\"]/g,'\\$&');
 return '[data-action="select"][data-storage="'+storage+'"][data-id="'+key+'"]';
}
function loginFormHTML(){
 if(loginSecondFactor)return `<form id="studio-login" data-second-factor><label>${loginSecondFactor.recovery?uiText('Código de recuperación','Recovery code'):uiText('Código de la app de autenticación','Authenticator app code')}<input name="code" autocomplete="one-time-code" ${loginSecondFactor.recovery?'':'inputmode="numeric"'} required maxlength="40" autofocus></label><label class="login-check"><input name="recovery" type="checkbox" ${loginSecondFactor.recovery?'checked':''}> ${uiText('Usar un código de recuperación','Use a recovery code')}</label><button class="button primary" type="submit" ${state.busy?'disabled':''}>${state.busy?uiText('Comprobando…','Checking…'):uiText('Confirmar código','Confirm code')}</button><button class="button" type="submit" name="back" value="1" formnovalidate ${state.busy?'disabled':''}>${uiText('Volver','Back')}</button></form>`;
 return `<form id="studio-login"><label>${uiText('Usuario','Username')}<input name="username" autocomplete="username" required></label><label>${uiText('Contraseña','Password')}<input name="password" type="password" autocomplete="current-password" required></label><button class="button primary" type="submit" ${state.busy?'disabled':''}>${state.busy?uiText('Entrando…','Signing in…'):uiText('Entrar a Studio','Sign in to Studio')}</button></form>`;
}
function loginHTML(){return `<main class="login-wrap"><section class="login-panel"><div class="brand-mark">MU</div><h1>${uiText('Entrar a Studio','Sign in to Studio')}</h1><p>${loginSecondFactor?uiText('Tu usuario de OpenMU tiene doble factor. Escribe el código actual de tu app de autenticación, o un código de recuperación.','Your OpenMU user has two-factor authentication. Enter the current code from your authenticator app, or a recovery code.'):uiText('Entra con tu usuario Administrator de OpenMU: abre Studio y OpenMU a la vez. Si OpenMU está caído, usa el acceso local de emergencia de state/local.json.','Sign in with your OpenMU Administrator user to open Studio and OpenMU together. If OpenMU is down, use the local emergency access from state/local.json.')}</p>${loginFormHTML()}<p class="status ${state.error?'error':''}" role="status">${esc(state.notice)}</p></section><p class="credits">${uiText('Basado en','Built with')} <a href="https://github.com/MUnique/OpenMU" target="_blank" rel="noopener noreferrer">OpenMU ↗</a> · ${uiText('sven-n, MUnique y colaboradores','sven-n, MUnique and contributors')}</p></main>`;}
function equipmentHTML(){
 const rules=state.data?.storageRules;if(!rules)return '';
 return `<section><div class="section-head"><h2>Equipment</h2><span>${state.data.inventory.filter(i=>i.itemSlot<rules.equipmentSlots).length} ${uiText('equipados','equipped')}</span></div><div class="equipment">${Array.from({length:rules.equipmentSlots},(_,slot)=>{
  const item=state.data.inventory.find(i=>i.itemSlot===slot),selection={storage:'inventory',id:item?.id},active=item&&state.selected?.id===item.id;
  return item?`<button type="button" class="equipment-item ${active?'selected':''}" data-action="select" data-storage="inventory" data-id="${esc(item.id)}" aria-pressed="${!!active}" title="${esc(title(item))}" aria-label="${esc(gearNames[slot]??'Slot '+slot)}: ${esc(title(item))}" draggable="${writable()}">${art(item)}<span class="slot-label">${esc(gearNames[slot]??'Slot '+slot)}</span><span class="item-level">+${esc(item.currentOptions?.level??item.level)}</span><small>${esc(text(item.name))}</small></button>`:`<button type="button" class="equipment-item empty" data-drop-slot="${slot}" data-drop-destination="equipment" data-action="move-cell" aria-label="${uiText('Equipar en','Equip in')} ${esc(gearNames[slot]??'Slot '+slot)}" aria-disabled="${!writable()||!validDestinations(state.data,state.selected,'equipment').includes(slot)}"><span class="empty-glyph">+</span><span>${esc(gearNames[slot]??'Slot '+slot)}</span><small>${uiText('Vacío','Empty')}</small></button>`;
 }).join('')}</div><p class="small muted">${uiText('Posiciones y Options guardadas en OpenMU.','Positions and Options saved in OpenMU.')}</p></section>`;
}
function storageLevelBadge(item){
 const variant=variantName(item),level=item.currentOptions?.level??item.level;
 const label=variant?variant.match(/\+\d+$/)?.[0]:level?'+'+level:null;
 return label?'<span class="item-level">'+esc(label)+'</span>':'';
}
function storageHTML(storage){
 const data=state.data,rules=data?.storageRules,name=storage==='vault'?'Vault':'Inventory';
 if(storage==='vault'&&data.vault===null)return `<section class="missing-vault"><h2>Vault · ${esc(state.accountName)}</h2><p>${uiText('Abre el Vault Keeper en el juego, sal de la cuenta y pulsa Actualizar.','Open the Vault Keeper in the game, sign out and select Refresh.')}</p></section>`;
 const segments=storage==='vault'?rules.vaultSegments:rules.inventorySegments,items=data[storage]??[];
 const canEdit=writable(),destinations=new Set(canEdit?validDestinations(data,state.selected,storage):[]);
 return `<section class="storage" data-storage="${storage}" data-catalog-storage="${storage}"><div class="section-head"><h2>${name}${storage==='vault'?' · '+esc(state.accountName):''}</h2><span>${items.filter(i=>storage==='vault'||i.itemSlot>=rules.inventoryStart&&i.itemSlot<rules.inventoryEnd).length} Items</span></div>${segments.map((segment,index)=>{
  const inside=items.filter(i=>i.itemSlot>=segment.start&&i.itemSlot<segment.end);
  return `<div class="segment-head"><span>${index?uiText('Expansión ','Expansion ')+index:storage==='vault'?uiText('Compartido por la cuenta','Shared by the account'):uiText('Bolsa del personaje','Character bag')}</span><span>${segment.end-segment.start} ${uiText('celdas','slots')}</span></div><div class="storage-grid" data-grid-start="${segment.start}" data-grid-end="${segment.end}" data-grid-storage="${storage}">${Array.from({length:segment.end-segment.start},(_,offset)=>{const slot=segment.start+offset,allowed=destinations.has(slot);return `<button type="button" class="cell ${allowed?'valid-cell':''}" data-drop-slot="${slot}" data-drop-destination="${storage}" data-action="move-cell" aria-label="${uiText('Mover a ','Move to ')}${name}, ${uiText('posición','slot')} ${slot}" aria-disabled="${!allowed}"></button>`;}).join('')}${inside.map(item=>`<button type="button" class="inventory-item ${state.selected?.id===item.id&&state.selected?.storage===storage?'selected':''}" data-action="select" data-storage="${storage}" data-id="${esc(item.id)}" data-item-position="${item.itemSlot}" aria-pressed="${state.selected?.id===item.id&&state.selected?.storage===storage}" title="${esc(title(item))}" aria-label="${esc(title(item))} · ${name} ${item.itemSlot}" draggable="${canEdit}">${art(item)}${storageLevelBadge(item)}</button>`).join('')}</div>`;
 }).join('')}<p class="studio-batch-preview-label" data-batch-preview="${storage}" aria-hidden="true" hidden></p><button id="catalog-trigger-${storage}" type="button" class="button full" data-action="catalog" data-target="${storage}" aria-controls="catalog-panel" aria-expanded="${state.catalogOpen}" ${catalogAvailable()?'':'disabled'}>+ ${uiText('Agregar a ','Add to ')}${name}</button></section>`;
}
function optionsMarkup(caps,values,{gift=false,draft=false}={}){
 const metadata=optionCapabilityStatus(caps),prefix=gift?'gift':'edit',disabled=writable()&&!giftCapabilitiesBusy(gift)?'':'disabled';
 if(!gift&&caps?.supported!==true)return '<p class="option-help">'+uiText('Este Item no admite edición de Options.','This Item does not support Option editing.')+'</p>';
 if(!metadata.ready)return `<p class="option-help">${esc(metadata.message)}</p>`;
 const supported=caps.supported===true,choices=caps.optionLevels??[],excellent=caps.excellent??[];
 return `<section class="item-options-editor" aria-label="${gift?uiText('Options del nuevo Item','New Item Options'):uiText('Editar Options','Edit Options')}" ${gift?'':'data-item-section="options" tabindex="-1"'}><div class="option-section-heading"><h4>${gift?'Options':uiText('Editar Options','Edit Options')}</h4>${draft?'<span class="draft-badge">'+uiText('Borrador local','Local draft')+'</span>':''}</div><div class="option-fields"><label>Level<select data-field="${prefix}-level" aria-label="${gift?uiText('Level de entrega','Delivery Level'):uiText('Level del Item','Item Level')}" ${disabled}>${Array.from({length:caps.maximumLevel+1},(_,n)=>`<option value="${n}" ${values.level===n?'selected':''}>${gift&&variantName(state.gift,n)?esc(variantName(state.gift,n)):'+'+n}</option>`).join('')}</select></label>${supported&&choices.some(n=>n>0)?`<label>Option<select data-field="${prefix}-option" aria-label="${gift?uiText('Option de entrega','Delivery Option'):uiText('Option del Item','Item Option')}" ${disabled}>${choices.map(n=>`<option value="${n}" ${values.optionLevel===n?'selected':''}>${n===0?uiText('Sin Option','No Option'):'Option '+n+(!gift&&optionLevelLabel(selected()?.item?.options,n)?' · '+optionLevelLabel(selected()?.item?.options,n):'')}</option>`).join('')}</select></label>`:''}</div>${supported&&(caps.skill||caps.luck)?`<div class="option-checkboxes">${[['skill','Skill'],['luck','Luck']].filter(([key])=>caps[key]).map(([key,label])=>`<label><input type="checkbox" data-field="${prefix}-${key}" ${values[key]?'checked':''} ${disabled}> ${label}</label>`).join('')}</div>`:''}${supported&&excellent.length?`<fieldset class="excellent-options" ${disabled}><legend>Excellent Options</legend>${excellent.map(o=>`<label><input type="checkbox" data-field="${prefix}-excellent" value="${o.mask}" ${(values.excellentOptions&o.mask)!==0?'checked':''}> <span title="${esc(text(o.name))}">${esc(friendlyOption(text(o.name)).label)}</span></label>`).join('')}</fieldset>`:''}${requiresExcellentSkill(caps)&&excellent.length?'<p class="option-help">'+uiText('Estas Excellent Options requieren Skill.','These Excellent Options require Skill.')+'</p>':''}${!caps.skill||!caps.luck||!excellent.length||!supported?`<p class="option-help">${[!caps.skill?uiText('Skill no disponible.','Skill unavailable.'):'',!caps.luck?uiText('Luck no disponible.','Luck unavailable.'):'',!excellent.length?uiText('Este Item no ofrece Excellent Options.','This Item has no Excellent Options.'):'',!supported?uiText('Este Item sólo permite el Level indicado.','This Item supports only the displayed Level.'):''].filter(Boolean).join(' ')}</p>`:''}${!gift?`<button type="button" class="button primary full" data-action="prepare-options" ${writable()&&draft?'':'disabled'}>${uiText('Revisar Options','Review Options')}</button>${draft?'<button type="button" class="button ghost full" data-action="discard-options">'+uiText('Descartar borrador de Options','Discard Options draft')+'</button>':''}`:''}</section>`;
}
function giftCapabilitiesBusy(gift){return gift&&state.giftCapabilitiesLoading;}
function ancientReason(caps){
 if(caps?.ancientClassQualified===false)return uiText('La clase del personaje no puede usar este Item. Puedes quitar el Ancient existente si está permitido.','This class cannot equip the Item. You can clear existing Ancient when the Item allows it.');
 if(/Harmony/i.test(caps?.ancientDisabledReason??''))return uiText('Ancient no está disponible mientras el Item tenga Harmony.','Ancient is unavailable while the Item has Harmony.');
 if(/Socket/i.test(caps?.ancientDisabledReason??''))return uiText('Ancient no está disponible para este Item Socket.','This Socket Item does not support Ancient.');
 return uiText('No hay un set Ancient y Bonus configurados para este Item y su Level actual.','No Ancient set and Bonus are available at this Item Level.');
}
function ancientMarkup(item,{gift=false}={}){
 const caps=item?.editCapabilities,entry=selected(),values=gift?state.giftAncient:ancientDraft(),prefix=gift?'gift':'edit',advanced=item?.advancedOptions;
 const choices=ancientChoices(caps),available=caps?.ancient===true&&caps.ancientClassQualified===true&&caps.ancientDisabledReason===null&&choices.length>0,choice=choices.find(s=>s.setId===values?.setId),draft=!gift&&entry&&itemDrafts.has(identity(),entry,'ancient'),disabled=writable()&&!giftCapabilitiesBusy(gift)?'':'disabled';
 let valid=false;try{validateAncient(caps,values,{creation:gift});valid=true;}catch{}
 return `<section class="item-ancient-editor" aria-label="${gift?uiText('Ancient del nuevo Item','New Item Ancient'):uiText('Editar Ancient','Edit Ancient')}" ${gift?'':'data-item-section="ancient" tabindex="-1"'}><div class="option-section-heading"><h4>Ancient</h4>${draft?'<span class="draft-badge">'+uiText('Borrador local','Local draft')+'</span>':''}</div>${!gift?`<p class="option-help">${uiText('Actual','Current')}: ${esc((advanced?.ancientSets??[]).map(s=>text(s.name)).join(' · ')||uiText('Sin Ancient','No Ancient'))} · Bonus ${esc((advanced?.ancientBonusOptions??[]).map(o=>text(o.name)+' · Level '+o.level).join(' · ')||uiText('Sin Bonus','No Bonus'))}</p>`:''}${available?`<label>Ancient set<select data-field="${prefix}-ancient-set" aria-label="${gift?uiText('Ancient set de entrega','Delivery Ancient set'):uiText('Ancient set del Item','Item Ancient set')}" ${disabled}><option value="" ${values?.setId===null?'selected':''}>${gift?uiText('Sin Ancient','No Ancient'):uiText('Elige un set Ancient','Choose an Ancient set')}</option>${choices.map(set=>`<option value="${esc(set.setId)}" ${values?.setId===set.setId?'selected':''}>${esc(text(set.name))}</option>`).join('')}</select></label>${choice?`<label>Ancient Bonus<select data-field="${prefix}-ancient-bonus" aria-label="Ancient Bonus ${gift?uiText('de entrega','for delivery'):uiText('del Item','for this Item')}" ${disabled}>${choice.bonusLevels.map(level=>`<option value="${level}" ${values.bonusLevel===level?'selected':''}>${level===0?uiText('Sin Bonus adicional','No additional Bonus'):'Level '+level}</option>`).join('')}</select></label>${choice.bonusName?`<p class="option-help">Bonus: ${esc(text(choice.bonusName))}</p>`:''}`:''}${!gift?`<button type="button" class="button full" data-action="prepare-ancient" ${writable()&&draft&&valid&&values?.setId?'':'disabled'}>${uiText('Revisar Ancient','Review Ancient')}</button>`:''}`:`<p class="option-help">${esc(ancientReason(caps))}</p>`}${!gift&&caps?.ancientCanClear?`<button type="button" class="button full" data-action="clear-ancient" ${controlDisabled()}>${uiText('Revisar quitar Ancient','Review Ancient removal')}</button>`:''}${draft?'<button type="button" class="button ghost full" data-action="discard-ancient">'+uiText('Descartar borrador de Ancient','Discard Ancient draft')+'</button>':''}<p class="option-help">${gift?uiText('Ancient se incluye en la misma revisión de entrega.','Ancient is part of the delivery review.'):uiText('Ancient se revisa por separado de las Options normales, usando el Level guardado.','Review Ancient separately using the saved Item Level.')}</p></section>`;
}
function advancedReadonlyHTML(item){return `<details class="advanced-readonly"><summary>${uiText('Sockets · Estado actual','Sockets · Saved state')}</summary><p>${uiText('Consulta los Seeds y el Socket Bonus guardados. El editor amplio revisa los cambios por separado.','View the saved Seeds and Socket Bonus. The full editor reviews changes separately.')}</p><p>${uiText('Guardian 380 y Bonuses de paquete · Sólo consulta.','Guardian 380 and package Bonuses · Read only.')}</p><p>Sockets: ${esc(item?.advancedOptions?.socketCount??item?.socketCount??uiText('Sin datos de cantidad','No count available'))}</p><ul>${['socketOptions','socketBonusOptions'].flatMap(key=>(item?.advancedOptions?.[key]??[]).map(o=>`<li>${esc(text(o.name)||key)}${Number.isInteger(o.level)?' · Level '+o.level:''}</li>`)).join('')||'<li>'+uiText('Sin Seeds ni Socket Bonus en esta lectura.','No Seeds or Socket Bonus in this reading.')+'</li>'}</ul></details>`;}
function socketEditable(){const status=socketStatus(socketContext());return writable()&&status.ready&&(status.canEdit||status.canClear);}
function socketsMarkup(){const current=socketContext();if(!state.socketOpen||!current)return '';const locked=!socketEditable();return `<fieldset class="socket-lock" style="border:0;padding:0;margin:0;min-width:0" ${locked?'disabled':''}>${locked?'<legend><button type="button" class="button" data-socket-action="close">'+uiText('Cerrar editor','Close editor')+'</button></legend>':''}${socketPanel(current,socketDraft(),{queries:state.socketQueries,closable:!locked,readOnly:locked,language:uiText('es','en')})}</fieldset>`;}
function harmonyMarkup(){
 const current=harmonyContext();if(!current)return '';const status=harmonyStatus(current,uiText('es','en'));
 return `<details class="item-harmony" data-harmony-section data-item-section="harmony" tabindex="-1" ${state.harmonyOpen?'open':''}><summary>Harmony <span class="badge">${status.ready&&status.canAdd?uiText('Editar','Edit'):status.ready&&status.canClear?uiText('Quitar','Remove'):uiText('Sólo consulta','Read only')}</span></summary><fieldset class="harmony-lock" aria-label="${uiText('Editar Harmony','Edit Harmony')}" ${writable()?'':'disabled'}>${harmonyPanel(current,harmonyDraft(),{query:state.harmonyQuery,language:uiText('es','en')})}</fieldset></details>`;
}
function inspectorHTML(){
 const entry=selected();
 if(!entry)return `<aside class="inspector item-inspector"><div class="inspector-head">${uiText('Detalle del Item','Item details')}</div><div class="inspector-body"><h3>${uiText('Selecciona un Item','Select an Item')}</h3><p class="small muted">${uiText('Elige un Item de Equipment, Inventory o Vault para ver sus acciones.','Choose an Item from Equipment, Inventory or Vault to see what you can do with it.')}</p></div></aside>`;
 const {item,storage}=entry,caps=item.editCapabilities;
 const destinations={
  equipment:validDestinations(state.data,state.selected,'equipment'),
  inventory:validDestinations(state.data,state.selected,'inventory'),
  vault:validDestinations(state.data,state.selected,'vault'),
 };
 const equipped=storage==='inventory'&&item.itemSlot<state.data.storageRules.equipmentSlots;
 const quickActions=[
  ...(!equipped&&destinations.equipment.length?[['equipment',uiText('Equipar','Equip')]]:[]),
  ...(equipped||storage==='vault'?[['inventory',equipped?uiText('Desequipar','Unequip'):uiText('Llevar a Inventory','Move to Inventory')]]:[]),
  ...(storage==='inventory'&&state.data.vault!==null?[['vault',uiText('Guardar en Vault','Store in Vault')]]:[]),
 ];
 const slots=destinations[state.destination]??[],chosenSlot=slots.includes(state.slot)?state.slot:slots[0];
 const options=[...(item.currentOptions?.skill||item.hasSkill?[{label:uiText('Skill del Item','Item Skill'),kind:'skill',raw:'Skill'}]:[]),...(item.options??[]).filter(o=>text(o.name)).map(o=>friendlyOption(text(o.name),o.level))].sort((a,b)=>optionOrder.indexOf(a.kind)-optionOrder.indexOf(b.kind));
 const socketCount=item.advancedOptions?.socketCount??item.socketCount??0;
 const editableSockets=socketEditable();
 const storedSets=storedAncientGroups(state.data,item);
 return `<aside class="inspector item-inspector">
  <div class="inspector-head">${uiText('Detalle del Item','Item details')}<span>${storage==='vault'?'Vault':equipped?'Equipment':'Inventory'}</span></div>
  <div class="inspector-body item-inspector-body" data-owner="${esc(inspectorOwner(entry))}" data-recipient="${esc(catalogOwner())}" role="region" aria-label="${uiText('Detalles y edición de','Details and editing for')} ${esc(title(item))}" tabindex="0">
   <div class="item-summary">
    <div class="large-art">${art(item)}</div>
    <div><h3>${esc(title(item))}</h3><p class="item-location">${esc(currentPlace(entry))}</p><p class="item-facts">Durability ${esc(item.durability??'—')} · ${esc(item.width)} × ${esc(item.height)}</p></div>
   </div>
   <div class="item-action-bar" role="group" aria-label="${uiText('Acciones del Item','Item actions')}">
    ${quickActions.map(([destination,label])=>`<button type="button" class="button" data-action="quick-move" data-destination="${destination}" ${writable()&&destinations[destination].length?'':'disabled'}>${label}</button>`).join('')}
    ${itemControls.filter(([id])=>id!=='options'||caps?.supported===true&&optionCapabilityStatus(caps).ready).map(([id,label])=>`<button type="button" class="button" data-action="item-section" data-section="${id}">${label}</button>`).join('')}
    <button type="button" class="button" data-socket-action="open" aria-expanded="${state.socketOpen}">${editableSockets?uiText('Editar Sockets','Edit Sockets'):uiText('Consultar Sockets','View Sockets')} · ${esc(socketCount)}</button>
   </div>
   <details class="item-removal">
    <summary>${uiText('Retirar Item','Remove item')}</summary>
    <p class="small muted">${uiText('El Item se elimina de forma permanente. Debes tener una sesión Administrator en OpenMU.','This permanently deletes the item. You need an Administrator session in OpenMU.')}</p>
    <div><button type="button" class="button item-removal-button" data-action="prepare-removal" ${controlDisabled()}>${uiText('Revisar retirada','Review removal')}</button> <a class="plain-link" href="${originalAdmin}/login" target="_blank" rel="noopener">${uiText('Acceso OpenMU','OpenMU sign-in')} ↗</a></div>
   </details>
   ${options.length?`<details class="options" open><summary>${uiText('Options guardadas','Saved Options')} · ${options.length}</summary><ul class="mu-options">${options.map(o=>`<li class="mu-option mu-option-${o.kind}" title="${esc(o.raw)}">${esc(o.label)}</li>`).join('')}</ul></details>`:''}
   <div class="move-controls">
    <h4>${uiText('Mover a una casilla','Move to a slot')}</h4>
    <div class="move-fields"><label>${uiText('Destino','Destination')}<select data-field="destination" aria-label="${uiText('Destino del movimiento','Move destination')}" ${controlDisabled()}>${[['inventory','Inventory'],['equipment','Equipment'],['vault','Vault']].map(([value,label])=>`<option value="${value}" ${state.destination===value?'selected':''} ${destinations[value].length||state.destination===value?'':'disabled'}>${label}</option>`).join('')}</select></label>
    <label>${uiText('Casilla','Slot')}<select data-field="slot" aria-label="${uiText('Casilla de destino','Destination slot')}" ${writable()&&slots.length?'':'disabled'}>${slots.length?slots.map(slot=>`<option value="${slot}" ${chosenSlot===slot?'selected':''}>${state.destination==='equipment'?(gearNames[slot]??'Slot '+slot):slot}</option>`).join(''):'<option value="">'+uiText('Ninguna','None')+'</option>'}</select></label></div>
    <button type="button" class="button full" data-action="prepare-move" ${!writable()||!slots.length?'disabled':''}>${uiText('Revisar movimiento','Review move')}</button>
    <p class="small muted">${uiText('También puedes arrastrar el Item a una casilla libre y revisar el destino.','You can also drag the Item to a free slot and review the destination.')}</p>
   </div>
   ${optionsMarkup(caps,optionDraft(),{draft:itemDrafts.has(identity(),entry)})}${ancientMarkup(item)}
   ${storedSets.map(set=>`<button class="button full" type="button" data-action="open-ancient-overview" data-set-id="${esc(set.id)}">${uiText('Ver piezas','View pieces')} · ${esc(set.name||set.id)}</button>`).join('')}
   ${harmonyMarkup()}${advancedReadonlyHTML(item)}
  </div></aside>`;
}
function ancientOverviewHTML(){return ancientOverview ? ancientSetOverviewMarkup(state.data,ancientOverview.setId,uiText('es','en')) : '';}
function characterHTML(){return `<div class="work-layout"><div class="character-storages">${equipmentHTML()}${storageHTML('inventory')}</div>${inspectorHTML()}</div>${ancientOverviewHTML()}${socketsMarkup()}`;}
function vaultHTML(){return `<div class="vault-heading"><div><h2>Inventory ↔ Vault</h2><p class="small muted">Vault · ${esc(state.accountName)} (${uiText('compartido por la cuenta','shared by the account')}). Inventory · ${esc(state.characterName)}.</p></div></div><div class="work-layout"><div class="bank-storages">${storageHTML('inventory')}${storageHTML('vault')}</div>${inspectorHTML()}</div>${ancientOverviewHTML()}${socketsMarkup()}`;}
function deliveryEntries(){
 return catalogEntries(state.catalog.map(item=>({...item,name:text(item.name)})));
}
function catalogResults(){
 const matches=filterCatalogEntries(deliveryEntries(),state.query,state.group),visible=Math.min(matches.length,state.limit);
 const count=matches.length===1?uiText("1 resultado","1 result"):uiText(matches.length+" resultados",matches.length+" results");
 return `<div class="catalog-count" aria-live="polite">${count}${visible<matches.length?" · "+visible+" "+uiText("visibles","shown"):""}</div><div class="catalog-items">${matches.slice(0,state.limit).map(item=>{
  const active=state.gift?.id===item.id&&(item.key===item.id||state.giftLevel===item.defaultLevel);
  const label=esc(item.displayName);
  return `<button type="button" class="catalog-item ${active?'selected':''}" data-action="gift-select" data-id="${esc(item.key)}" title="${label}" aria-label="${uiText('Elegir','Choose')} ${label}" aria-pressed="${active}">${art(item)}<strong>${label}</strong><span>${item.width}×${item.height}</span></button>`;
 }).join('')||'<p class="empty-state">'+uiText('Sin resultados.','No results.')+'</p>'}</div>${matches.length>state.limit?'<button class="button full" type="button" data-action="catalog-more">'+uiText('Mostrar más','Show more')+'</button>':''}`;
}
function giftBatchMarkup(){
 if(!batchEligible())return '';
 const feedback=batchSpaceFeedback();
 const variants=[8,9,10,11,12].filter(level=>kundunBatchEligible(state.gift,level));
 const quantityButtons=[1,10,30].map(quantity=>'<button type="button" class="button" data-action="gift-quantity-shortcut" data-quantity="'+quantity+'" aria-pressed="'+(giftQuantity()===quantity)+'" '+controlDisabled()+'>'+quantity+'</button>').join('');
 const tileButtons=variants.map(level=>`<button class="button" type="button" data-action="gift-select" data-variant-shortcut
  data-id="${esc(state.gift.id+'@'+level)}" aria-label="${uiText('Variante','Variant')} ${esc(variantName(state.gift,level))}"
  aria-pressed="${level===state.giftLevel}" ${writable()?'':'disabled'}>${art({...state.gift,level})}<span>+${level-7}</span></button>`).join('');
 return `${variants.length?`<div class="studio-batch-variants"><p>${uiText('Variante','Variant')}</p><div class="studio-batch-variant-list" role="group" aria-label="${uiText('Variantes de Box of Kundun','Box of Kundun variants')}">${tileButtons}</div></div>`:''}
 <div class="gift-batch-fields"><div class="gift-batch-main"><label for="gift-quantity">${uiText('Cantidad','Quantity')}<input id="gift-quantity" type="number" inputmode="numeric" min="1" max="${KUNDUN_BATCH_MAXIMUM}" step="1" data-field="gift-quantity" value="${esc(state.giftQuantity)}" aria-describedby="gift-space-feedback" ${writable()?'':'disabled'}></label><p id="gift-space-feedback" class="gift-space-feedback" role="status" aria-atomic="true" data-status="${feedback.state}">${esc(feedback.message)}</p></div><div class="studio-quantity-shortcuts" role="group" aria-label="${uiText('Cantidad rápida','Quick quantity')}">${quantityButtons}</div><p id="gift-batch-access" class="small muted" ${giftQuantity()>1?'':'hidden'}>${uiText('El lote requiere la sesión Administrator.','Batches require an Administrator session.')} <a href="${originalAdmin}/login" target="_blank" rel="noopener">${uiText('Abrir OpenMU','Open OpenMU')} ↗</a></p></div>`;
}
function catalogHTML(){
 const item=state.gift,fenrir=item?.group===13&&item?.number===37,missingVault=state.giftVault&&state.data.vault===null,destination=state.giftVault?'Vault · '+state.accountName:'Inventory · '+state.characterName;
 return `<section id="catalog-panel" class="catalog-panel" role="region" aria-labelledby="catalog-heading" data-owner="${esc(catalogOwner())}"><div class="catalog-heading"><div><h2 id="catalog-heading">${uiText('Agregar Item','Add Item')}</h2><p>${uiText('Para','For')} ${esc(state.characterName)} · ${esc(destination)}${!writable()?' · '+uiText('Solo lectura','Read only'):''}</p></div><div class="catalog-panel-actions" role="group" aria-label="${uiText('Altura del catálogo','Catalog height')}">${[['compact',uiText('Reducir','Compact')],['comfortable',uiText('Altura media','Medium')],['expanded',uiText('Ampliar','Expand')]].map(([size,label])=>`<button class="button ghost" type="button" data-action="catalog-size" data-size="${size}" aria-pressed="${state.catalogSize===size}" aria-label="${uiText('Altura del catálogo','Catalog height')} · ${label}">${label}</button>`).join('')}<button class="button" type="button" data-action="catalog-close" aria-label="${uiText('Cerrar catálogo','Close catalog')}">${uiText('Cerrar','Close')} ×</button></div></div><div class="catalog-layout"><section class="catalog-browser" aria-label="${uiText('Buscar y elegir Item','Find and choose an Item')}"><div class="catalog-tools"><input type="search" placeholder="${uiText('Buscar por nombre…','Search by name…')}" aria-label="${uiText('Buscar Item','Search Items')}" data-field="query" value="${esc(state.query)}"><select data-field="group" aria-label="${uiText('Filtrar categoría','Filter category')}">${catalogFilterOptions(state.catalog,state.group,studioLanguage(document))}</select></div><div class="catalog-results-scroll" tabindex="0" role="region" aria-label="${uiText('Resultados del catálogo','Catalog results')}"><div id="catalog-results">${catalogResults()}</div></div></section><aside class="inspector catalog-delivery" aria-label="${uiText('Preparar entrega','Prepare delivery')}"><div class="inspector-head">${uiText('Preparar entrega','Prepare delivery')}</div><div class="inspector-body catalog-delivery-body" tabindex="0" role="region" aria-label="${uiText('Detalles y destino de entrega','Delivery details and destination')}"><label>${uiText('Destino de entrega','Delivery destination')}<select data-field="gift-vault" aria-label="${uiText('Destino de entrega','Delivery destination')}" ${controlDisabled()}><option value="inventory" ${!state.giftVault?'selected':''}>Inventory · ${esc(state.characterName)}</option><option value="vault" ${state.giftVault?'selected':''} ${state.data.vault===null?'disabled':''}>Vault · ${esc(state.accountName)}${state.data.vault===null?' · '+uiText('Sin crear','Unavailable'):''}</option></select></label>${missingVault?`<p class="destination-warning" role="status">${uiText('Abre el Vault Keeper dentro del juego, sal de la cuenta y actualiza para habilitar este destino.','Open the Vault Keeper in the game, sign out and refresh to enable this destination.')}</p>`:''}${item?`<div class="gift-summary"><div class="gift-art">${art(item)}</div><div><h3>${esc(variantName(item,state.giftLevel)??text(item.name))}</h3><p class="small muted">${item.width} × ${item.height} · ${uiText("Nuevo Item","New Item")}</p></div></div>${giftBatchMarkup()}${fenrir?`<p class="option-help">${uiText('Fenrir Variant conserva el Skill configurado para Fenrir.','Fenrir Variant keeps the configured Fenrir Skill.')}</p><label>Fenrir Variant<select data-field="fenrir" aria-label="Fenrir Variant" ${controlDisabled()}>${['red','black','blue','gold'].map(v=>`<option ${v===state.fenrir?'selected':''}>${v}</option>`).join('')}</select></label>`:''}${state.giftCapabilities?optionsMarkup(state.giftCapabilities.editCapabilities,giftOptions(),{gift:true}):`<label>Item Level<select data-field="gift-level" aria-label="${uiText('Level de entrega','Delivery Level')}" ${controlDisabled()}>${Array.from({length:Math.min(255,Math.max(0,item.maxLevel))+1},(_,n)=>`<option value="${n}" ${n===state.giftLevel?'selected':''}>${esc(variantName(item,n)??'+'+n)}</option>`).join('')}</select></label>`}${state.giftCapabilitiesLoading?`<p class="option-help" role="status">${uiText('Consultando Options y Ancient para este personaje…','Loading Options and Ancient for this character…')}</p>`:state.giftCapabilitiesError?`<p class="destination-warning" role="status">${esc(state.giftCapabilitiesError)}</p><button type="button" class="button" data-action="retry-gift-capabilities">${uiText('Volver a consultar Options','Reload Options')}</button>`:''}${giftCapabilitiesReady()?ancientMarkup({editCapabilities:state.giftCapabilities.editCapabilities,advancedOptions:state.giftCapabilities.advancedOptions},{gift:true}):''}${!batchEligible()?`<p class="option-help">${uiText("Puedes configurar Harmony y Sockets desde el Item guardado, si es compatible.","You can configure Harmony and Sockets on the saved Item, when supported.")}</p>`: ''}`:'<p class="empty-state">'+esc(state.catalogError??uiText('Elige un Item del catálogo.','Choose an Item from the catalog.'))+'</p>'}</div>${item?`<footer class="catalog-delivery-actions"><button class="button primary full" type="button" data-action="prepare-gift" ${writable()&&!missingVault&&giftValid()?'':'disabled'}>${giftReviewLabel()}</button><button type="button" class="button ghost full" data-action="discard-gift">${uiText('Descartar borrador de entrega','Discard delivery draft')}</button><p class="small muted">${uiText("La entrega se guarda al confirmar.","The delivery is saved when you confirm.")}</p></footer>`:''}</aside></div></section>`;
}
const reviewLabels={Cuenta:'Account',Personaje:'Character',Ubicación:'Location',Antes:'Before',Después:'After',Desde:'From',Hacia:'To',Destino:'Destination',Operación:'Operation',Actual:'Current',Propuesta:'Proposed',Cantidad:'Quantity','Espacio libre':'Free cells',Casillas:'Cells',Confirmación:'Confirmation',Objeto:'Item',Origen:'Source','Operación del servidor':'Server operation','Requirements comprobados':'Verified requirements','Se conserva':'Preserved','Harmony actual':'Current Harmony','Harmony propuesta':'Proposed Harmony','Efecto propuesto':'Proposed effect','Count actual':'Current Count','Count propuesto':'Proposed Count','Sockets actuales':'Current Sockets','Sockets propuestos':'Proposed Sockets','Socket Bonus actual':'Current Socket Bonus','Socket Bonus propuesto':'Proposed Socket Bonus'};
const reviewFieldLabel=key=>uiText(key,reviewLabels[key]??key);
function reviewHTML(){const pending=gate.pending,removal=pending?.body.action==="itemRemove";if(!pending)return '';const batch=pending.body.action==='itemBatch',quantity=pending.body.quantity;return `<dialog id="studio-review" aria-labelledby="review-heading" data-operation="${esc(pending.body.action)}"><div class="review-heading"><div><p class="eyebrow">${uiText('VISTA PREVIA DE OPENMU','OPENMU REVIEW')}</p><h2 id="review-heading">${removal?uiText("Revisar retirada permanente","Review permanent removal"):batch?giftReviewLabel(quantity):uiText("Revisar antes de guardar","Review before saving")}</h2></div><button class="button ghost" type="button" data-action="cancel-preview" aria-label="${uiText('Cancelar revisión','Cancel review')}">×</button></div><p class="review-title">${esc(batch?pending.fields.Item:pending.result.title)}</p><dl class="review-diff">${Object.entries(pending.fields).map(([key,value])=>`<div><dt>${esc(reviewFieldLabel(key))}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl><p class="small muted">${uiText('Cuenta','Account')}: ${esc(pending.fields.Cuenta)} · ${uiText('Personaje','Character')}: ${esc(pending.fields.Personaje)}. ${uiText('Esta confirmación es de un solo uso y vence en unos minutos.','Confirm once. This review expires in a few minutes.')}</p>${removal?'<p class="removal-warning">'+uiText("El Item completo y sus Options guardadas se eliminarán.","This deletes the entire item and its saved options.")+'</p>':''}<div class="review-actions"><button class="button" type="button" data-action="cancel-preview">${uiText('Cancelar','Cancel')}</button><button class="button primary${removal?" item-removal-button":""}" type="button" data-action="apply" ${controlDisabled()}>${removal?uiText("Retirar definitivamente","Remove permanently"):batch?uiText("Confirmar entrega de "+quantity+" Items","Confirm delivery of "+quantity+" Items"):uiText("Confirmar cambio real","Confirm change")}</button></div></dialog>`;}
function positionGrids(){
 const byId=new Map(allItems(state.data).map(entry=>[entry.item.id,entry]));
 for(const grid of root.querySelectorAll('.storage-grid')){const start=Number(grid.dataset.gridStart),end=Number(grid.dataset.gridEnd),columns=state.data.storageRules.rowSize;grid.style.setProperty('--columns',columns);grid.style.setProperty('--rows',(end-start)/columns);for(const cell of grid.querySelectorAll('[data-drop-slot]')){const offset=Number(cell.dataset.dropSlot)-start;cell.style.gridColumn=String(offset%columns+1);cell.style.gridRow=String(Math.floor(offset/columns)+1);}for(const el of grid.querySelectorAll('[data-item-position]')){const entry=byId.get(el.dataset.id);if(entry?.storage!==grid.dataset.gridStorage)continue;const visual=inventoryItemPresentation(entry.item,state.catalog),offset=entry.item.itemSlot-start;el.style.gridColumn=`${offset%columns+1} / span ${visual.width}`;el.style.gridRow=`${Math.floor(offset/columns)+1} / span ${visual.height}`;}}
}
function accountDetailsHTML(account,locked){
 const canManage=!state.previewMode&&!account.online&&/^[A-Za-z0-9]{3,10}$/.test(account.loginName);
 const targetState=moderationTarget(account.state);
 const connected=account.online
  ?Number.isSafeInteger(account.serverId)&&account.serverId>=0
   ?uiText('Sesión registrada · Server ','Registered session · Server ')+account.serverId
   :uiText('Sesión registrada','Registered session')
  :uiText('Sin sesión registrada','No registered session');
 return `<div class="account-details">
  <div class="account-detail-title">
   <h3 id="selected-account-name" tabindex="-1">${esc(account.loginName)}</h3>
   ${accountStateMarkup(account.state)}
  </div>
  ${account.banReason?.reason?'<p class="small account-ban-reason">'+uiText('Motivo del bloqueo: ','Ban reason: ')+'<strong>'+esc(account.banReason.reason)+'</strong></p>':''}
  ${account.state==='TemporarilyBanned'?'<p class="small account-ban-expiry">'+(account.temporaryBan
   ?uiText('El bloqueo vence el ','The ban ends on ')+'<strong>'+esc(dateLabel(account.temporaryBan.until))+'</strong>'+(dateLabel(account.temporaryBan.until).endsWith('.')?' ':'. ')+uiText('Studio reactivará la cuenta solo.','Studio will unban the account by itself.')
    +(account.temporaryBan.lastError?' '+uiText('El último intento falló; Studio lo reintentará cada minuto.','The last attempt failed; Studio retries every minute.'):'')
   :uiText('Este bloqueo no tiene fecha de vencimiento en Studio. Reactívala a mano cuando corresponda.','This ban has no end date in Studio. Unban the account by hand when appropriate.'))+'</p>':''}
  <dl class="account-detail-grid">
   <div><dt>${uiText('Sesión de juego','Game session')}</dt><dd>${esc(connected)}</dd></div>
   <div><dt>${uiText('Fecha de registro','Registered')}</dt><dd>${esc(dateLabel(account.registrationDate))}</dd></div>
  </dl>
  <h4 class="account-character-heading">${uiText('Personajes','Characters')} <span>${account.characters.length===100?'100+':account.characters.length}</span></h4>
  <div id="character-list" class="account-character-list">${account.characters.map(character=>{
   const name=esc(character.name),className=esc(text(character.characterClass)||uiText('Clase sin datos','Class unavailable'));
   const level=Array.isArray(character.attributes)?character.attributes.find(attribute=>text(attribute?.name)==='Level')?.value:null;
   return `<article class="account-character">
    <div><strong>${name}</strong><small>${className}${Number.isSafeInteger(level)&&level>0?' · Level '+level:''}</small></div>
    <div class="account-character-actions" role="group" aria-label="${uiText('Acciones de','Actions for')} ${name}">
     <button type="button" class="button primary" data-action="select-character" data-character="${name}" data-view="character" aria-label="Equipment &amp; Inventory · ${name}" ${locked?'disabled':''}>Equipment &amp; Inventory</button>
     <button type="button" class="button" data-action="select-character" data-character="${name}" data-view="vault" aria-label="Vault · ${name}" ${locked?'disabled':''}>Vault</button>
     <a class="button plain-link" data-studio-navigation href="${esc('/studio/character/?'+new URLSearchParams({account:account.loginName,name:character.name}))}" aria-disabled="${locked}" aria-label="${uiText('Ficha','Profile')} · ${name}">${uiText('Ficha','Profile')}</a>
    </div></article>`;
  }).join('')||'<p class="empty-state">'+uiText('Esta cuenta no tiene personajes en la lectura guardada.','This account has no saved characters.')+'</p>'}</div>
  ${account.characters.length===100?'<p class="small muted">'+uiText('Se muestran hasta 100 personajes.','Showing up to 100 characters.')+'</p>':''}
  <div class="account-management">
   <h4>${uiText('Administrar cuenta','Manage account')}</h4>
   ${targetState&&/^[A-Za-z0-9]{3,10}$/.test(account.loginName)?'<div class="account-detail-links"><button type="button" class="button" data-action="account-admin" '+(locked?'disabled':'')+'>'+uiText('Correo, Vault y personajes','E-mail, Vault and characters')+'</button></div>':''}
   ${!targetState?'<p class="small muted account-restricted-note" role="note">'+uiText('Studio no gestiona cuentas Game Master ni Espectador: OpenMU rechaza bloquearlas o cambiar su contraseña desde aquí. Hazlo en la página de cuentas de OpenMU.','Studio does not manage Game Master or Spectator accounts: OpenMU refuses to ban them or change their password from here. Use the OpenMU account page.')+' <a class="plain-link" href="'+esc(originalAdmin)+'/accounts" target="_blank" rel="noopener">'+uiText('Abrir Accounts en OpenMU','Open Accounts in OpenMU')+' ↗</a></p>':''}
   ${canManage&&targetState?'<div class="account-detail-links"><button type="button" class="button" data-action="account-password" '+(locked?'disabled':'')+'>'+uiText('Restablecer contraseña','Reset password')+'</button>'+(targetState==='Banned'?'<button type="button" class="button" data-action="account-temporary-ban" '+(locked?'disabled':'')+'>'+uiText('Bloqueo temporal','Temporary ban')+'</button>':'')+'<button type="button" class="button" data-action="account-state" '+(locked?'disabled':'')+'>'+(targetState==='Banned'?uiText('Bloquear sin fecha','Ban indefinitely'):uiText('Reactivar cuenta','Unban account'))+'</button></div>':''}
   ${account.online?'<p class="small muted">'+uiText('Para bloquear la cuenta o cambiar su contraseña, primero cierra su conexión de juego.','To ban the account or change its password, first close its game connection.')+'</p>'+(state.previewMode?'':'<div class="account-detail-links"><button type="button" class="button" data-action="account-disconnect-here" '+(locked?'disabled':'')+'>'+uiText('Cerrar conexión','Disconnect client')+'</button>'+(account.state==='Normal'&&/^[A-Za-z0-9]{3,10}$/.test(account.loginName)?'<button type="button" class="button" data-action="account-disconnect-ban" '+(locked?'disabled':'')+'>'+uiText('Desconectar y bloquear','Disconnect and ban')+'</button><button type="button" class="button" data-action="account-disconnect-temp-ban" '+(locked?'disabled':'')+'>'+uiText('Desconectar y bloqueo temporal','Disconnect and temporary ban')+'</button>':'')+'</div>'):''}
   <div class="account-detail-links"><a class="plain-link" data-studio-navigation href="${esc('/studio/activity/?'+new URLSearchParams({account:account.loginName}))}">${uiText('Ver actividad','View activity')} →</a><a class="plain-link" href="/studio/?section=operations#ops-online-heading">${uiText('Ver sesiones en Studio','View sessions in Studio')} →</a>${account.id?`<a class="plain-link" data-studio-navigation href="${esc('/studio/cash-shop/?'+new URLSearchParams({view:'balances',account:account.loginName,accountId:account.id}))}">${uiText('Ver monedas de Cash Shop','View Cash Shop currencies')} →</a>`:''}<a class="plain-link" href="${originalAdmin}/accounts" target="_blank" rel="noopener">${uiText('Abrir Accounts en OpenMU','Open Accounts in OpenMU')} ↗</a></div>
  </div>
 </div>`;
}
function accountStateMarkup(value){
 const restricted=value==='Banned'||value==='TemporarilyBanned';
 return `<span class="account-state-badge${restricted?' restricted':''}">${esc(accountStateLabel(value))}</span>`;
}
function accountRowHTML(row,account,locked){
 const selected=state.accountName===row.loginName;
 const known=selected&&account?.id===row.id&&account.loginName===row.loginName;
 const count=known?account.characters.length:null;
 const countLabel=count===1?uiText('1 personaje','1 character'):
  `${count===100?'100+':count} ${uiText('personajes','characters')}`;
 return `<button type="button" class="account-row${selected?' selected':''}" data-action="select-account" data-account="${esc(row.loginName)}" data-account-id="${esc(row.id)}" aria-pressed="${selected}" ${locked?'disabled':''}>
  <span class="account-row-name"><strong>${esc(row.loginName)}</strong>${!state.previewMode&&typeof (row.eMail??row.email)==='string'&&(row.eMail??row.email)?'<small class="account-row-mail">'+esc(row.eMail??row.email)+'</small>':''}${known?'<small>'+esc(countLabel)+'</small>':''}</span>
  ${accountStateMarkup(row.state)}<span class="account-row-arrow" aria-hidden="true">›</span>
 </button>`;
}
function temporaryBansHTML(locked){
 if(state.previewMode)return '';
 if(state.temporaryBansError)return '<p class="small muted account-temp-bans">'+uiText('No se pudo leer la lista de bloqueos temporales: ','Could not read the temporary bans: ')+esc(state.temporaryBansError)+'</p>';
 const rows=state.temporaryBans;
 if(!rows)return '';
 return `<details class="account-temp-bans" ${rows.length?'open':''}><summary>${uiText('Bloqueos temporales activos','Active temporary bans')} · ${rows.filter(row=>row.confirmed!==false).length}${rows.some(row=>row.confirmed===false)?' + '+rows.filter(row=>row.confirmed===false).length+' '+uiText('pendiente de comprobar','pending check'):''}</summary>${rows.length?'<ul class="ops-list">'+rows.map(row=>`<li><button type="button" class="button ghost" data-action="select-account" data-account="${esc(row.loginName)}" data-account-id="${esc(row.accountId)}" ${locked?'disabled':''}>${esc(row.loginName)}</button><span>${uiText('Hasta el ','Until ')}${esc(dateLabel(row.until))}${row.confirmed===false?' · '+uiText('pendiente de comprobar','pending check'):''}${row.lastError?' · '+uiText('último intento fallido','last attempt failed'):''}</span></li>`).join('')+'</ul>':'<p class="small muted">'+uiText('No hay bloqueos temporales activos.','There are no active temporary bans.')+'</p>'}</details>`;
}
function accountsHTML(){
 const locked=selectionLocked(),account=state.account;
 const paged=state.accountsOffset>0||state.accountsTotal>20;
 const range=state.accountsLoading?'':state.accountsTotal===null?uiText('Cuentas no disponibles','Accounts unavailable'):
  paged&&state.accounts.length?`${state.accountsOffset+1}–${state.accountsOffset+state.accounts.length} ${uiText('de','of')} ${state.accountsTotal}`:
  state.accounts.length===1?uiText('1 cuenta','1 account'):`${state.accounts.length} ${uiText('cuentas','accounts')}`;
 const empty=state.accountsQuery?uiText('Ninguna cuenta coincide. Prueba otro nombre, correo o personaje.','No matching accounts. Try another name, email or character.'):
  uiText('No hay cuentas en esta página.','No accounts on this page.');
 return `<section id="account-picker-details" class="account-picker" aria-label="${uiText('Cuenta y personaje','Account and character')}" ${state.data&&!state.accountsExpanded?'hidden':''}>
  <div class="account-directory" lang="${uiText('es','en')}">
   <div class="account-panel-heading">
    <h2>${uiText('Directorio de cuentas','Account directory')}</h2>
    <button id="account-list-refresh" type="button" class="button ghost" data-action="refresh-accounts" ${locked?'disabled':''}>${uiText('Actualizar','Refresh')}</button>
   </div>
   <form id="account-search-form" class="account-search" role="search"><input id="account-search" name="query" type="search" maxlength="60" placeholder="${uiText('Cuenta, correo o personaje…','Account, email or character…')}" aria-label="${uiText('Buscar cuenta','Find an account')}" aria-describedby="account-result-summary" value="${esc(accountsSearchValue??state.accountsQuery)}" ${locked?'disabled':''}><button id="account-search-submit" type="submit" class="button" ${locked?'disabled':''}>${uiText('Buscar','Search')}</button>${state.accountsQuery?`<button id="account-search-clear" type="button" class="button ghost" data-action="all-accounts" ${locked?'disabled':''}>${uiText('Quitar búsqueda','Clear search')}</button>`:''}</form>
   <label class="account-filter">${uiText('Estado','State')}<select id="account-state-filter" data-account-filter aria-label="${uiText('Filtrar por estado','Filter by state')}" ${locked?'disabled':''}>${accountFilters.map(value=>`<option value="${value}" ${value===state.accountsFilter?'selected':''}>${value?accountStateLabel(value):uiText('Todas','All')}</option>`).join('')}</select></label>
   <div id="account-list" class="account-list" role="region" aria-label="${uiText('Resultados de cuentas','Account results')}" aria-describedby="account-result-summary" aria-busy="${state.accountsLoading}" data-page-read="${state.accountsRequest}" tabindex="-1">${state.accountsLoading?'<p class="empty-state">'+uiText('Buscando cuentas…','Loading accounts…')+'</p>':state.accountsError?'<p class="empty-state error">'+esc(state.accountsError)+'</p>':state.accounts.map(row=>accountRowHTML(row,account,locked)).join('')||'<p class="empty-state">'+empty+'</p>'}</div>
   <div class="account-pagination"><span id="account-result-summary" role="status">${esc(range)}${state.accountsQuery?' · «'+esc(state.accountsQuery)+'»':''}</span>${paged?`<button id="account-prev" class="button" type="button" data-action="accounts-prev" ${locked||state.accountsLoading||state.accountsOffset===0?'disabled':''}>← ${uiText('Anterior','Previous')}</button><button id="account-next" class="button" type="button" data-action="accounts-next" ${locked||state.accountsLoading||state.accountsTotal===null||state.accountsOffset+20>=state.accountsTotal?'disabled':''}>${uiText('Siguiente','Next')} →</button>`:''}</div>
   ${temporaryBansHTML(locked)}
  </div>
  <section class="character-directory" lang="${uiText('es','en')}" aria-labelledby="account-detail-heading">
   <div class="account-panel-heading"><h2 id="account-detail-heading">${uiText('Ficha de cuenta','Account profile')}</h2>${state.accountName?`<button id="selection-back" type="button" class="button ghost" data-action="back-accounts" ${locked?'disabled':''}>${uiText('Volver a cuentas','Back to accounts')}</button>`:''}</div>
   ${state.accountLoading?'<p class="empty-state" role="status">'+uiText('Consultando la cuenta…','Loading account…')+'</p>':account?accountDetailsHTML(account,locked):'<p class="empty-state">'+uiText('Elige una cuenta para consultar su estado y sus personajes.','Choose an account to view its status and characters.')+'</p>'}
  </section>
 </section>`;
}
function selectionHeadingHTML(locked){
 const data=state.data;
 if(!state.characterName)return `<div class="selection-heading studio-cover"><h1>${uiText('Cuentas y personajes','Accounts and characters')}</h1>
  ${state.previewMode?'':`<button id="account-create" type="button" class="button primary" data-action="account-create" ${locked?'disabled':''}>+ ${uiText('Crear cuenta','Create account')}</button>`}</div>`;
 const disabled=state.busy||gate.applying||state.reconciling;
 const wizard=/\b(dark wizard|soul master|grand master)\b/i.test(text(data?.character?.characterClass));
 return `<section class="profile studio-cover${wizard?' studio-cover-wizard':''}" aria-labelledby="selected-character-name">
  <div class="character-context">
   <p class="character-account">${uiText('Cuenta','Account')} <strong>${esc(state.accountName)}</strong></p>
   <h1 id="selected-character-name" tabindex="-1">${esc(state.characterName)}</h1>
   <p class="muted">${data?esc(text(data.character.characterClass))+' · Level '+esc(data.progression?.level??'—')+' · Master '+esc(data.progression?.masterLevel??'—'):uiText('Sin lectura actual del personaje','Character data unavailable')}</p>
  </div>
  <div class="profile-actions">
   ${data?`<button id="account-toggle" type="button" class="button ghost" data-action="account-toggle" aria-controls="account-picker-details" aria-expanded="${state.accountsExpanded}" ${locked?'disabled':''}>${state.accountsExpanded?uiText('Ocultar selector','Hide picker'):uiText('Cambiar cuenta o personaje','Change account or character')}</button>`:''}
   <button id="refresh-selection" type="button" class="button" data-action="refresh" ${disabled?'disabled':''}>${uiText('Actualizar','Refresh')}</button>
   ${data&&!state.previewMode?`<button type="button" class="button" data-action="rescue" title="${uiText('Mueve al personaje a Lorencia (134, 134), por ejemplo si quedó atascado.','Moves the character to Lorencia (134, 134), e.g. when stuck.')}" ${disabled||!writable()?'disabled':''}>${uiText('Rescatar a Lorencia','Rescue to Lorencia')}</button><button type="button" class="button" data-action="move" title="${uiText('Elige cualquier mapa y casilla en su terreno guardado.','Pick any map and tile on its saved terrain.')}" ${disabled||!writable()?'disabled':''}>${uiText('Mover…','Move…')}</button>`:''}
   <a class="button" data-studio-navigation href="${esc('/studio/character/?'+new URLSearchParams({account:state.accountName,name:state.characterName,view:state.view}))}" aria-disabled="${locked||state.busy}">${uiText('Ficha del personaje','Character profile')} ↗</a>
   <button id="catalog-trigger-global" class="button primary" type="button" data-action="catalog" aria-controls="catalog-panel" aria-expanded="${state.catalogOpen}" ${catalogAvailable()?'':'disabled'}>+ ${uiText('Agregar Item','Add Item')}</button>
  </div>
 </section>`;
}
function storageTabsHTML(data){
 const vaultCount=data?.vault===null?uiText('Sin crear','Not created'):Array.isArray(data?.vault)?data.vault.length:uiText('Sin datos','Unavailable');
 return `<nav class="tabs" aria-label="${uiText('Áreas de','Areas for')} ${esc(state.characterName)}">
  <button type="button" data-action="character" ${state.view==='character'?'aria-current="page"':''} ${state.busy?'disabled':''}>Equipment &amp; Inventory ${Array.isArray(data?.inventory)?'<span>'+data.inventory.length+'</span>':''}</button>
  <button type="button" data-action="vault" ${state.view==='vault'?'aria-current="page"':''} ${state.busy?'disabled':''}>Vault · ${esc(state.accountName)} ${data?'<span>'+vaultCount+'</span>':''}</button>
  <button id="ancient-overview-trigger" type="button" data-action="open-ancient-overview" ${ancientOverview?'aria-controls="ancient-set-overview"':''} aria-expanded="${!!ancientOverview}" ${snapshotReadStatus(data).ready?'':'disabled'}>Ancient Sets</button>
 </nav>`;
}
function legacyItemsMarkup(){if(!navigation||!legacyItemsContext(navigation))return '';return '<section class="availability warning" aria-label="Borrador de Items anterior"><p>Borrador anterior conservado, no aplicado. Sigue disponible en la versión anterior de Items y cuenta en el espacio de esta pestaña.</p>'+(state.legacyDiscardReview?'<p>¿Descartar sólo el contexto anterior de Items? No cambia el juego ni los borradores actuales.</p><button class="button" type="button" data-action="legacy-items-confirm">Sí, descartar contexto anterior</button><button class="button" type="button" data-action="legacy-items-cancel">Conservarlo</button>':'<button class="button" type="button" data-action="legacy-items-review">Revisar descarte del contexto anterior</button>')+'</section>';}
function render(){
 originalAdmin=openMuAdmin();
 const active=document.activeElement,focused=active&&root.contains(active)?active.dataset:null,previousInspector=root.querySelector('.item-inspector-body'),currentOwner=selected()?inspectorOwner(selected()):null,editFocus=focused?.field?.startsWith('edit-');
 const accountList=operationSection?null:root.querySelector('#account-list');
 const accountScroll=accountList?.dataset.pageRead===String(state.accountsRequest)?accountList.scrollTop:0;
 const searchCaret=active?.id==='account-search'&&typeof active.selectionStart==='number'?[active.selectionStart,active.selectionEnd,active.selectionDirection]:null;
 const focusSelector=focused?.studioLanguage?'[data-studio-language="'+focused.studioLanguage+'"]':focused?.field&&(!editFocus||previousInspector?.dataset.owner===currentOwner)?fieldSelector(active):focused?.action==='gift-select'?'[data-action="gift-select"][data-id="'+focused.id+'"]':focused?.action==='select'?'[data-action="select"][data-storage="'+focused.storage+'"][data-id="'+focused.id+'"]':active?.id&&focused?'#'+active.id:null;
 const preserveInspectorFocus=!focused||editFocus||active===previousInspector;
 captureCatalogScroll();persistNavigation();
 if(!state.authenticated){root.innerHTML=loginHTML();return;}
 if(operationSection){
  const open=Object.fromEntries(['updates','backups'].map(id=>[id,root.querySelector('[data-maintenance-detail="'+id+'"]')?.open===true]));
  if(root.querySelector('.channel-list'))operationState.openChannels=Array.from(root.querySelectorAll('[data-channel-maintenance][open]'),node=>node.dataset.channelMaintenance);
  const maintenanceFocus=active?.closest?.('[data-channel-maintenance]')?.dataset.channelMaintenance;
  root.innerHTML=renderOperationsShell(open);
  if(focused?.maintenanceSummary)root.querySelector('[data-maintenance-summary="'+focused.maintenanceSummary+'"]')?.focus({preventScroll:true});
  if(maintenanceFocus&&active?.tagName==='SUMMARY')root.querySelector('[data-channel-maintenance="'+maintenanceFocus+'"] > summary')?.focus({preventScroll:true});
  return;
 }
 const data=state.data,status=data?permission():{ready:false,message:state.characterLoading?uiText('Consultando el personaje y sus objetos…','Loading the character and their Items…'):uiText('Sin lectura del personaje.','Character data unavailable.')},renderable=snapshotReadStatus(data).ready,locked=selectionLocked();
 root.innerHTML=`<section class="studio-shell">${renderStudioSidebar({active:'accounts',hostname:typeof location!=='undefined'?location.hostname:undefined,language:uiText('es','en'),navigation:'items'})}<main class="main"><header class="topbar"><span>${uiText('Cuentas','Accounts')}${state.accountName?' / '+esc(state.accountName):''}${state.characterName?' / <strong>'+esc(state.characterName)+'</strong>':''}</span><span>${state.previewMode?uiText('Candidata · sólo consulta','Candidate · read only'):data?uiText('Conectado a OpenMU · local','Connected to OpenMU · local'):uiText('Selección de destinatario','Recipient selection')}</span></header><div class="workspace ${state.data&&state.accountsExpanded?'selection-expanded':''}">${recoveryMarkup(recovery)}${legacyItemsMarkup()}${navigationFailure?'<p class="availability warning" role="status">No se pudo conservar el borrador de esta pestaña. Mantén la página abierta o descarta la edición antes de salir.</p>':''}${selectionHeadingHTML(locked)}${accountsHTML()}${state.characterName?storageTabsHTML(data):''}${state.characterName||mutationLocked()?`<p class="availability ${status.ready?'':'warning'}">${state.characterName?esc(statusMessageText(status.message,uiText('es','en'))):''}${state.previewMode?uiText(' Esta candidata tiene escrituras deshabilitadas.',' This preview has writes disabled.'):''}${mutationLocked()?uiText(' Los cambios están bloqueados hasta comprobar la operación; puedes consultar otras cuentas.',' Changes are blocked until the operation is verified. You can view other accounts.'):''}</p>`:''}${renderable?`<div class="item-workspace ${state.catalogOpen?'catalog-open catalog-size-'+state.catalogSize:''}"><section class="storage-workspace" data-owner="${esc(catalogOwner())}" data-view="${state.view}" aria-label="Equipment, Inventory y Vault" tabindex="0">${state.view==='vault'?vaultHTML():characterHTML()}</section>${state.catalogOpen?catalogHTML():''}</div>`:state.characterName?'<div class="empty-state">No hay una lectura completa del personaje. Actualiza para volver a consultar.</div>':''}<p class="status ${state.error?'error':''}" role="status" aria-live="polite">${esc(state.notice)}</p></div><footer class="footer"><span>${gate.pending?uiText('Una operación preparada','One operation prepared'):mutationLocked()?uiText('Resultado pendiente de comprobar','Result still to be checked'):uiText('Sin cambios pendientes','No pending changes')}<small>${state.loadedAt?uiText('Consulta: ','Read at: ')+state.loadedAt.toLocaleTimeString(uiText('es-PE','en-US')):uiText('Sin lectura actual','No current read')}</small></span><p class="studio-dedication">Para quienes mantienen vivo un mundo de MU y merecen herramientas para administrarlo.</p></footer></main></section>${reviewHTML()}`;
 if(renderable){positionGrids();updateBatchPlacement();const storage=root.querySelector('.storage-workspace');if(storage)storage.scrollTop=state.storageScroll[state.view]??0;const results=root.querySelector('.catalog-results-scroll'),delivery=root.querySelector('.catalog-delivery-body');if(results)results.scrollTop=state.catalogScroll;if(delivery)delivery.scrollTop=state.deliveryScroll;const inspector=root.querySelector('.item-inspector-body');if(inspector)inspector.scrollTop=state.inspectorScroll[inspector.dataset.owner]??0;}
 if(accountScroll>0)root.querySelector('#account-list').scrollTop=accountScroll;
 const dialog=root.querySelector('#studio-review');if(dialog){dialog.addEventListener('cancel',event=>{event.preventDefault();cancelPreview();});dialog.showModal();}else if(focusSelector){const restoredFocus=root.querySelector(focusSelector);if(restoredFocus&&!restoredFocus.disabled)restoredFocus.focus({preventScroll:true});}else if(preserveInspectorFocus&&currentOwner&&state.inspectorFocus[currentOwner])root.querySelector(state.inspectorFocus[currentOwner])?.focus({preventScroll:true});
 if(searchCaret&&document.activeElement?.id==='account-search')document.activeElement.setSelectionRange(...searchCaret);
}
async function action(fn){try{await fn();}catch(error){message(error.message,true);render();}}
/** The sign-in answers that need a clear message in both languages; others keep OpenMU's or Studio's text. */
function loginStatusText(code){
 return ({
  twoFactorCode:uiText('Escribe el código de tu app de autenticación (o un código de recuperación).','Enter the code from your authenticator app (or a recovery code).'),
  twoFactorInvalid:uiText('OpenMU no aceptó ese código. Escribe el código actual de tu app de autenticación.','OpenMU did not accept that code. Enter the current code from your authenticator app.'),
  twoFactorSetup:uiText('OpenMU exige doble factor y tu usuario todavía no lo tiene: configúralo desde la página de OpenMU.','OpenMU requires two-factor authentication and your user has not set it up yet: set it up on the OpenMU page.'),
  staleLocalPassword:uiText('Studio entró con el acceso local, pero OpenMU no acepta la contraseña de AdminPassword guardada en state/local.json. Si cambiaste tu contraseña de OpenMU, actualiza ese archivo y reinicia Studio. Hasta entonces Studio no vuelve a probarla, para no bloquear tu usuario.','Studio signed in with the local access, but OpenMU does not accept the AdminPassword saved in state/local.json. If you changed your OpenMU password, update that file and restart Studio. Until then Studio does not try it again, so your user is not locked out.'),
  lockedOut:uiText('Studio entró con el acceso local, pero OpenMU bloqueó temporalmente ese usuario por intentos fallidos. Revisa AdminPassword en state/local.json y espera unos minutos.','Studio signed in with the local access, but OpenMU temporarily locked that user after failed attempts. Check AdminPassword in state/local.json and wait a few minutes.'),
  unavailable:uiText('Studio entró con el acceso local. OpenMU no responde: inícialo desde Operación y conecta OpenMU después.','Studio signed in with the local access. OpenMU is not answering: start it from Operations and connect OpenMU afterwards.'),
  unsupported:uiText('Studio entró con el acceso local. Esta versión de OpenMU no permite el acceso único: conecta OpenMU desde su página.','Studio signed in with the local access. This OpenMU version does not support single sign-on: connect OpenMU from its page.'),
  twoFactor:uiText('Studio entró con el acceso local. Tu usuario de OpenMU necesita doble factor: conecta OpenMU desde su página.','Studio signed in with the local access. Your OpenMU user needs two-factor authentication: connect OpenMU from its page.'),
  notAdministrator:uiText('Studio entró con el acceso local, pero ese usuario de OpenMU no es Administrator.','Studio signed in with the local access, but that OpenMU user is not an Administrator.'),
  mismatch:uiText('Studio entró con el acceso local, pero OpenMU no aceptó la contraseña guardada.','Studio signed in with the local access, but OpenMU did not accept the saved password.'),
  openMuOutdated:uiText('Esta versión de OpenMU no permite comprobar la sesión de Studio. Actualiza OpenMU con el parche de Studio o usa el acceso local.','This OpenMU version cannot check the Studio session. Update OpenMU with the Studio patch or use the local access.'),
 })[code]??null;
}
/** A local sign-in without OpenMU says why on the next page (the OpenMU card shows it once). */
function rememberLoginNotice(result){
 try{
  if(result?.via!=='local'||!result.openMu||result.openMu==='connected')return;
  const text=loginStatusText(result.openMu);if(text)sessionStorage.setItem('studioOpenMuNotice',text);
  message(text??'',!!text);
 }catch{}
}
root.addEventListener('submit',event=>{
 if(event.target.id==='account-search-form'){event.preventDefault();if(selectionLocked())return;const form=new FormData(event.target);accountsSearchValue=String(form.get('query')??'').slice(0,60);state.accountsQuery=accountsSearchValue.trim();state.accountsOffset=0;action(loadAccounts);return;}
 if(event.target.id!=='studio-login')return;event.preventDefault();if(state.busy)return;
 if(loginSecondFactor&&event.submitter?.name==='back'){loginSecondFactor=null;message('');render();return;}
 const form=new FormData(event.target),pending=loginSecondFactor;
 const body=pending?{username:pending.username,password:pending.password,code:String(form.get('code')??'').trim(),recovery:form.get('recovery')==='on'}:{username:String(form.get('username')??''),password:String(form.get('password')??'')};
 if(pending)pending.recovery=body.recovery;
 const auth=state.authGeneration;state.busy=true;render();
 action(async()=>{try{
  let result;
  try{result=await api('login',body);}
  catch(error){
   // OpenMU asks for the second factor: keep the typed user and password in memory and ask for the code.
   if(['twoFactorCode','twoFactorInvalid'].includes(error.code)){loginSecondFactor={username:body.username,password:body.password,recovery:body.recovery===true};}
   else loginSecondFactor=null;
   const known=['twoFactorCode','twoFactorInvalid','twoFactorSetup','openMuOutdated'].includes(error.code)?loginStatusText(error.code):null;
   throw known?Object.assign(new Error(known),{status:error.status}):error;
  }
  loginSecondFactor=null;
  rememberLoginNotice(result);
  if(auth!==state.authGeneration)return;if(typeof location!=='undefined'&&location.pathname==='/studio/'&&!location.search){location.assign('/studio/home/');return;}state.busy=false;await boot();}finally{if(auth===state.authGeneration){state.busy=false;render();}}});
});
root.addEventListener('click',event=>{const button=event.target.closest('[data-action]');if(!button||button.disabled||gate.applying)return;originalAdmin=openMuAdmin();action(async()=>{
 const name=button.dataset.action;if(['legacy-items-review','legacy-items-cancel','legacy-items-confirm'].includes(name)){if(selectionLocked())return;if(name==='legacy-items-confirm'){if(!state.legacyDiscardReview||!discardLegacyItemsContext(navigation))throw Error('No se pudo descartar el contexto anterior. Sigue conservado.');state.legacyDiscardReview=false;message('Contexto anterior de Items descartado. Los borradores actuales y el juego se conservan.');}else state.legacyDiscardReview=name==='legacy-items-review';render();return;}if(name==='apply'){await apply();return;}if(name==='cancel-preview'){cancelPreview();return;}
 if(name==='account-admin'){
  const account=state.account;
  if(selectionLocked()||!account||!moderationTarget(account.state))return;
  // Reads and changes go through OpenMU's Administrator session: ask for it before the dialog.
  if(!state.previewMode&&globalThis.studioOpenMu?.connected===false){globalThis.studioOpenMu.prompt(uiText('Conecta OpenMU para administrar la cuenta. Después vuelve a pulsar el botón.','Connect OpenMU to manage the account. Then select the button again.'));return;}
  const auth=state.authGeneration;
  openAccountAdmin({loginName:account.loginName,api,esc,t:uiText,originalAdmin,readOnly:state.previewMode,onChanged:async()=>{
   if(auth===state.authGeneration&&state.account?.id===account.id&&!selectionLocked())await selectAccount(account.loginName,{expectedId:account.id});
  }});return;
 }
 if(['account-create','account-password','account-disconnect','account-state','account-temporary-ban','account-disconnect-here','account-disconnect-ban','account-disconnect-temp-ban'].includes(name)){
  if(state.previewMode||selectionLocked())return;
  // These changes go through OpenMU's Administrator session: ask for it before the form, not after.
  if(globalThis.studioOpenMu?.connected===false){globalThis.studioOpenMu.prompt(uiText('Conecta OpenMU para gestionar cuentas. Después vuelve a pulsar el botón.','Connect OpenMU to manage accounts. Then select the button again.'));return;}
  const composite=name==='account-disconnect-ban'||name==='account-disconnect-temp-ban',temporaryBan=name==='account-temporary-ban'||name==='account-disconnect-temp-ban',here=name==='account-disconnect-here'||composite;
  const type=composite?'disconnectBan':temporaryBan?'state':here?'disconnect':name.slice('account-'.length),auth=state.authGeneration;
  const offlineAction=type==='password'||type==='state';
  let account=offlineAction?state.account:null,connection=null;
  if(type==='disconnect'||type==='disconnectBan'){
   connection=here?await findConnection(state.account?.loginName):operationState.online?.items.find(row=>row.generation===button.dataset.generation);
   if(auth!==state.authGeneration)return;
   if(here&&connection&&connection.accountId?.toLowerCase()!==state.account?.id?.toLowerCase())connection=null;
   if(!connection?.accountId||!connection.generation||connection.kind==='unavailable')throw Error(uiText('La sesión cambió. Actualiza la lista.','The session changed. Refresh the list.'));
   account={id:connection.accountId,loginName:connection.account};
   if(type==='disconnectBan'&&state.account?.state!=='Normal')return;
  }
  if(auth!==state.authGeneration||offlineAction&&(!account||account.online||!moderationTarget(account.state)))return;
  if(temporaryBan&&account.state!=='Normal')return;
  const targetState=type==='state'?temporaryBan?'TemporarilyBanned':moderationTarget(account.state):type==='disconnectBan'?temporaryBan?'TemporarilyBanned':'Banned':null;
  openAccountAction({action:type,loginName:account?.loginName,accountId:account?.id,serverId:connection?.serverId,generation:connection?.generation,characterName:connection?.character,expectedState:type==='disconnectBan'?state.account?.state:account?.state,targetState,stateLabel:accountStateLabel,api,esc,t:uiText,originalAdmin,onSaved:async result=>{
   if(auth!==state.authGeneration)return;
   if(type==='disconnect'){
    if(here){message(uiText('Conexión cerrada. Ya puedes bloquear la cuenta o cambiar su contraseña.','Connection closed. You can now ban the account or change its password.'));if(state.account)await selectAccount(state.account.loginName,{expectedId:state.account.id});return;}
    operationState.notice=uiText('Conexión cerrada.','Connection closed.');await loadOperations();return;
   }
   if(type==='state'||type==='disconnectBan'){
    try{
     const fresh=await api('account?name='+encodeURIComponent(result.loginName));
     if(auth!==state.authGeneration)return;
     if(!accountStatus(fresh,result.loginName,result.accountId).ready||fresh.state!==result.afterState)throw Error();
     if(state.account?.id===fresh.id)state.account=fresh;
     state.accounts=state.accounts.map(row=>row.id===fresh.id?{...row,state:fresh.state}:row);
     message(fresh.state==='Banned'?uiText('Cuenta bloqueada sin fecha.','Account banned indefinitely.')
      :fresh.state==='TemporarilyBanned'?uiText('Cuenta bloqueada hasta el ','Account banned until ')+dateLabel(fresh.temporaryBan?.until??result.until).replace(/\.?$/,'.')
      :uiText('Cuenta reactivada.','Account unbanned.'));
    }catch{
     if(auth===state.authGeneration)message(uiText('OpenMU confirmó el cambio. Actualiza la cuenta para ver su estado actual.','OpenMU confirmed the change. Refresh the account to see its current status.'),true);
    }
    if(auth===state.authGeneration)render();
    return;
   }
   if(type==='create'){accountsSearchValue=null;state.accountsQuery=result.loginName;state.accountsOffset=0;await loadAccounts();}
   message(type==='create'?uiText('Cuenta creada.','Account created.'):uiText('Contraseña restablecida.','Password reset.'));
   render();
  }});return;
 }
 if(name==='offline-refresh'||name==='offline-prev'||name==='offline-next'){
  const offset=name==='offline-refresh'?0:Math.max(0,(offlineState.page?.offset??0)+(name==='offline-next'?25:-25));
  await loadOffline(offset);return;
 }
 if(name==='account-stopOffline'){
  if(state.previewMode||selectionLocked()||offlineState.loading)return;
  const row=offlineState.page?.items.find(value=>value.generation===button.dataset.generation);
  if(!row)return;
  openAccountAction({action:'stopOffline',loginName:row.loginName,accountId:row.accountId,serverId:row.serverId,generation:row.generation,characterName:row.characterName,api,esc,t:uiText,originalAdmin,onSaved:async()=>{
   operationState.notice=uiText('Offline Helper detenido.','Offline Helper stopped.');await loadOperations({fromRefresh:true});
  }});return;
 }

 if(['channel-restart','channel-reload','channel-reload-configuration','channel-start','channel-stop'].includes(name)&&operationSection){
  if(state.previewMode||operationState.loading)return;
  const action=name.slice('channel-'.length);
  const capability={reload:'canReload','reload-configuration':'canReloadConfiguration',restart:'canRestart',start:'canStart',stop:'canStop'}[action];
  const revision=action==='start'||action==='stop'?'powerRevision':'instanceId';
  const channel=operationState.channels?.items.find(value=>value.id===Number(button.dataset.id)&&value[revision]===button.dataset.instance);
  if(!channel?.[capability])return;
  const auth=state.authGeneration;
  openChannelRestart({action,channel,api,t:uiText,esc,originalAdmin,onSaved:async()=>{
   if(auth!==state.authGeneration)return;
   operationState.notice={
    'reload-configuration':uiText('El canal cargó la configuración guardada.','The channel loaded the saved configuration.'),
    reload:uiText('El canal cargó las condiciones guardadas de Drops.','The channel loaded the saved Drop conditions.'),
    restart:uiText('Conexiones del canal reiniciadas.','Channel connections restarted.'),
    start:uiText('Los puertos del canal están abiertos.','The channel ports are open.'),
    stop:uiText('Los puertos del canal están cerrados.','The channel ports are closed.')
   }[action];
   await loadOperations({fromRefresh:true});
  }});
  return;
 }
 if(['service-start','service-stop','service-restart'].includes(name)&&operationSection){
  if(state.previewMode||operationState.loading)return;
  const action=name.slice('service-'.length);
  const service=operationState.serviceList?.items.find(row=>row.type===button.dataset.type&&row.id===Number(button.dataset.id)&&row.configurationId===button.dataset.configuration);
  if(!service?.['can'+action[0].toUpperCase()+action.slice(1)])return;
  const auth=state.authGeneration;
  openServicePower({service,action,api,t:uiText,esc,originalAdmin,onSaved:async()=>{
   if(auth!==state.authGeneration)return;
   operationState.notice={start:uiText('Servicio iniciado.','Service started.'),stop:uiText('Servicio detenido.','Service stopped.'),restart:uiText('Servicio reiniciado.','Service restarted.')}[action];
   await loadOperations({fromRefresh:true});
  }});
  return;
 }
 if(name==='channels-announce-all'&&operationSection){
  if(state.previewMode||operationState.loading)return;
  const auth=state.authGeneration;
  openAnnounceAll({api,t:uiText,esc,originalAdmin,onSaved:result=>{
   if(auth!==state.authGeneration)return;
   const time=new Date().toLocaleTimeString(uiText('es-PE','en-US'),{hour:'2-digit',minute:'2-digit'});
   const missed=result?.notSentTo?.length?uiText(' · no lo recibieron: Server ',' · not received by: Server ')+result.notSentTo.join(', '):'';
   operationState.announcedAll='✓ '+(result?.sentTo?uiText('Anuncio enviado a ','Announcement sent to ')+result.sentTo.length+uiText(' canales a las ',' channels at '):uiText('Anuncio registrado a las ','Announcement recorded at '))+time+missed;
   render();
  }});
  return;
 }
 if(name==='channel-announce'&&operationSection){
  if(state.previewMode||operationState.loading)return;
  const channel=operationState.channels?.items.find(value=>value.id===Number(button.dataset.id)&&value.instanceId===button.dataset.instance);
  if(!channel?.canAnnounce)return;
  const auth=state.authGeneration;
  openChannelAnnouncement({channel,api,t:uiText,esc,originalAdmin,onSaved:()=>{
   if(auth===state.authGeneration){operationState.notice=uiText('OpenMU envió el anuncio al canal.','OpenMU sent the announcement to the channel.');operationState.announced={...(operationState.announced??{}),[channel.id]:new Date().toLocaleTimeString(uiText('es-PE','en-US'),{hour:'2-digit',minute:'2-digit'})};render();}
  }});
  return;
 }
 if(name==='session-prev'||name==='session-next'){
  const offset=Math.max(0,Math.min(100000,operationState.offset+(name==='session-next'?25:-25)));
  await loadOperations({offset,fromRefresh:true});return;
 }
 if(name==='operations-refresh'&&operationSection){await loadOperations({fromRefresh:true});return;}
 if(name==='backup-export'&&operationSection){
  const kind=exportKind(button.dataset.kind);if(!kind||operationState.exportState?.busy)return;
  const auth=state.authGeneration;
  operationState.exportState={busy:true,message:uiText('Preparando la descarga…','Preparing the download…')};render();
  try{
   const response=await fetch('/api/backup-export/start',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:kind.id}),credentials:'same-origin',cache:'no-store'});
   const body=await response.json().catch(()=>null);
   if(auth!==state.authGeneration)return;
   if(response.status===401){clearSession();render();return;}
   if(!response.ok||typeof body?.url!=='string'||!body.url.startsWith('/api/backup-export/download?token='))throw new Error(exportFailure(response.status,body,uiText('es','en')));
   operationState.exportState={busy:false,message:uiText('La descarga empezó. Guarda el archivo en un lugar seguro.','The download started. Keep the file somewhere safe.')};render();
   location.assign(body.url);
  }catch(error){if(auth===state.authGeneration){operationState.exportState={busy:false,message:error instanceof Error&&error.message?error.message:uiText('No se pudo iniciar la exportación.','The export could not start.')};render();}}
  return;
 }
 if(name==='select-account'){
  await selectAccount(button.dataset.account,{expectedId:button.dataset.accountId??null});
  if(state.account?.id===button.dataset.accountId)focusAfterSelection('selected-account-name',button,{reveal:true});
  return;
 }
 if(name==='select-character'){
  await selectCharacter(button.dataset.character,{requestedView:button.dataset.view});
  if(state.data?.identity.characterName===button.dataset.character)focusAfterSelection('selected-character-name',button,{reveal:true});
  return;
 }
 if(name==='back-accounts'){await backToAccounts();focusAfterSelection('account-search',button);return;}
 if(name==='account-toggle'){if(selectionLocked())return;state.accountsExpanded=!state.accountsExpanded;render();focusControl(state.accountsExpanded?'account-search':'account-toggle');return;}
 if(name==='refresh-accounts'){await loadAccounts();return;}
 if(name==='all-accounts'){if(selectionLocked())return;accountsSearchValue=null;state.accountsQuery='';state.accountsFilter='';state.accountsOffset=0;await loadAccounts();focusAfterSelection('account-search',button);return;}
 if(name==='accounts-prev'||name==='accounts-next'){if(selectionLocked())return;state.accountsOffset=Math.max(0,Math.min(100000,state.accountsOffset+(name==='accounts-next'?20:-20)));const reading=loadAccounts(),pageRead=state.accountsRequest;await reading;if(pageRead===state.accountsRequest)focusAfterSelection('account-list',button,{reveal:true});return;}
 if(name==='catalog-close'){closeCatalog();return;}
 if(name==='catalog-size'){if(!['compact','comfortable','expanded'].includes(button.dataset.size))return;state.catalogSize=button.dataset.size;render();root.querySelector('[data-action="catalog-size"][data-size="'+state.catalogSize+'"]')?.focus({preventScroll:true});return;}
 if(name==='catalog'){if(!catalogAvailable())return;invalidate();state.catalogOpen=true;state.catalogTrigger=button.id||'catalog-trigger-global';if(button.dataset.target)state.giftVault=button.dataset.target==='vault';render();root.querySelector('[data-field="query"]')?.focus();return;}
 if(state.busy)return;
 if(name==='open-ancient-overview'){
  if(!snapshotReadStatus(state.data).ready)return;
  ancientOverview={setId:button.dataset.setId??ancientOverview?.setId??null};
  render();root.querySelector('#ancient-set-overview')?.scrollIntoView?.({block:'start'});focusControl('ancient-overview-heading');return;
 }
 if(name==='close-ancient-overview'){
  ancientOverview=null;render();focusControl('ancient-overview-trigger',{reveal:true});return;
 }
 if(name==='refresh'){await refresh();return;}
 if(['character','vault'].includes(name)){invalidate();state.view=name;render();return;}
 if(name==='select'){invalidate();selectItem({storage:button.dataset.storage,id:button.dataset.id});render();return;}
 if(name==='item-section'){openItemSection(button.dataset.section);return;}
 if(name==='gift-select'){
  const choice=deliveryEntries().find(item=>item.key===button.dataset.id);
  if(!choice)return;
  invalidate();state.giftCapabilitiesRequest++;
  const nextGift=state.catalog.find(item=>item.id===choice.id)??null;
  const shortcut=button.hasAttribute('data-variant-shortcut')&&state.gift?.id===nextGift?.id;
  if(!shortcut&&(state.gift?.id!==nextGift?.id||state.giftLevel!==choice.defaultLevel))state.giftQuantity='1';
  state.gift=nextGift;
  state.giftLevel=choice.defaultLevel;state.giftOptions=defaultOptions();state.giftAncient={setId:null,bonusLevel:0};state.giftCapabilities=null;state.fenrir='red';
  void loadGiftCapabilities();render();
  const targets=shortcut?'[data-variant-shortcut]':'.catalog-item';
  for(const item of root.querySelectorAll(targets))if(item.dataset.id===choice.key){item.focus({preventScroll:true});break;}
  return;
 }
 if(name==='catalog-more'){state.limit+=30;render();return;}
 if(name==='move-cell'){if(button.getAttribute('aria-disabled')==='true')return;await prepare(moveRequest(state.data,state.selected,button.dataset.dropDestination,Number(button.dataset.dropSlot)));return;}
 if(name==='quick-move'){const destination=button.dataset.destination,slots=validDestinations(state.data,state.selected,destination);await prepare(moveRequest(state.data,state.selected,destination,slots[0]),'[data-action="quick-move"][data-destination="'+destination+'"]');return;}
 if(name==='prepare-removal'){await prepare(removeItemRequest(state.data,state.selected),itemSelectionFocus(state.selected));return;}
 if(name==='prepare-move'){const slot=destinationSlot(state.data,state.selected,state.destination,state.slot);await prepare(moveRequest(state.data,state.selected,state.destination,slot));return;}
 if(name==='rescue'){await prepare({action:'teleport',characterName:state.characterName,mapNumber:0,x:134,y:134},'[data-action="rescue"]');return;}
 if(name==='move'){
  const data=state.data,characterName=state.characterName,live=data?.live,saved=data?.character;
  const current=live&&Number.isInteger(live.mapId)?{map:live.mapId,x:live.x,y:live.y}:{map:saved?.map,x:saved?.positionX,y:saved?.positionY};
  openMoveCharacter({document,api,language:uiText('es','en'),opener:button,current,online:!!data?.online,characterName,onChoose:destination=>{
   if(state.characterName!==characterName||state.data!==data){message(uiText('El personaje cambió. Vuelve a elegir el destino.','The character changed. Pick the destination again.'),true);render();return;}
   state.moveMapNames={[destination.mapNumber]:destination.mapName};
   action(()=>prepare({action:'teleport',characterName,mapNumber:destination.mapNumber,x:destination.x,y:destination.y},'[data-action="move"]'));
  }});
  return;
 }
 if(name==='prepare-options'){await prepare(optionsRequest(state.data,state.selected,optionDraft()));return;}
 if(name==='prepare-ancient'||name==='clear-ancient'){await prepare(ancientRequest(state.data,state.selected,name==='clear-ancient'?{setId:null,bonusLevel:0}:ancientDraft()));return;}
 if(name==='discard-options'||name==='discard-ancient'){const entry=selected();if(entry){invalidate();itemDrafts.discard(identity(),entry,name==='discard-options'?'options':'ancient');message('Borrador descartado. No se guardó ningún cambio.');render();root.querySelector('.item-inspector-body')?.focus({preventScroll:true});}return;}
 if(name==='gift-quantity-shortcut'){
  const value=button.dataset.quantity;
  if(['1','10','30'].includes(value)&&value!==state.giftQuantity)updateGiftQuantity(value);
  return;
 }
 if(name==='retry-gift-capabilities'){await loadGiftCapabilities();return;}
 if(name==='discard-gift'){invalidate();state.gift=null;state.giftLevel=0;state.giftQuantity='1';state.giftOptions=defaultOptions();state.giftAncient={setId:null,bonusLevel:0};state.giftCapabilities=null;state.giftCapabilitiesRequest++;state.giftCapabilitiesLoading=false;state.giftCapabilitiesError=null;message('Borrador de entrega descartado.');render();return;}
 if(name==='prepare-gift'){await prepare(giftRequest());return;}
 });});
function updateSessionFilter(field,value){
 if(!operationSection||!operationState.online?.items.length)return;
 operationState[field]=value;
 const results=root.querySelector('#studio-session-results');
 if(results)results.innerHTML=filteredSessionResults(operationState.online);
}
root.addEventListener('input',event=>{if(event.target.id==='account-search'){accountsSearchValue=event.target.value.slice(0,60);return;}if(event.target.dataset.sessionFilter==='query'){updateSessionFilter('query',event.target.value.slice(0,60));return;}if(event.target.dataset.field==='gift-quantity'){updateGiftQuantity(event.target.value);return;}if(event.target.dataset.field!=='query')return;state.query=event.target.value;state.limit=30;root.querySelector('#catalog-results').innerHTML=catalogResults();persistNavigation();});
root.addEventListener('change',event=>{
 if(event.target.dataset.accountFilter!==undefined){if(selectionLocked()||!accountFilters.includes(event.target.value))return;state.accountsFilter=event.target.value;state.accountsOffset=0;action(loadAccounts);return;}
 const field=event.target.dataset.field,value=event.target.value;
 if(field==='ancient-overview-set'&&ancientOverview){
  ancientOverview.setId=value;
  render();
  root.querySelector('#ancient-set-overview')?.scrollIntoView?.({block:'start'});
  focusControl('ancient-overview-set');
  return;
 }
 if(event.target.dataset.sessionFilter==='filter'&&['all','playing','selecting','unavailable'].includes(value)){updateSessionFilter('filter',value);return;}if(field==='gift-quantity'){if(value!==state.giftQuantity)updateGiftQuantity(value);return;}if(!field||field==='query'||selectionLocked())return;if(field!=='group')invalidate();
 if(field.startsWith('edit-')||field.startsWith('gift-')&&['level','option','skill','luck','excellent','ancient-set','ancient-bonus'].includes(field.slice(5))){
  if(!writable())return;const gift=field.startsWith('gift-'),key=field.slice(5),entry=selected(),caps=gift?state.giftCapabilities?.editCapabilities:entry?.item.editCapabilities;
  if(key.startsWith('ancient-')){
   const values=gift?structuredClone(state.giftAncient):ancientDraft();if(!values)return;
   if(key==='ancient-set'){values.setId=value||null;values.bonusLevel=caps?.ancientSets?.find(s=>s.setId===values.setId)?.bonusLevels?.[0]??0;}else values.bonusLevel=Number(value);
   if(gift)state.giftAncient=values;else if(entry)itemDrafts.set(identity(),entry,values,'ancient');
  }else{
   const values=gift?giftOptions():optionDraft();if(!values)return;
   if(key==='skill'||key==='luck')values[key]=event.target.checked===true;
   else if(key==='excellent'){const mask=Number(value);values.excellentOptions=event.target.checked===true?values.excellentOptions|mask:values.excellentOptions&~mask;if(values.excellentOptions&&requiresExcellentSkill(caps)&&caps.skill)values.skill=true;}
   else values[key==='option'?'optionLevel':'level']=Number(value);
   if(gift){state.giftOptions=values;state.giftLevel=values.level;if(!batchEligible())state.giftQuantity='1';void loadGiftCapabilities();}else if(entry)itemDrafts.set(identity(),entry,values);
  }
 }else if(field==='destination'){state.destination=value;state.slot=null;}else if(field==='slot'){state.slot=value===''?null:Number(value);return;}else if(field==='group'){state.group=value;state.limit=30;const results=root.querySelector('.catalog-results-scroll');if(results)results.scrollTop=0;}else if(field==='gift-vault'){
  state.giftVault=value==='vault';
  if(state.giftVault&&batchEligible()&&state.data?.vault!==null)state.view='vault';
 }else if(field==='fenrir')state.fenrir=value;
 render();root.querySelector('[data-field="'+field+'"]'+(field.endsWith('excellent')?'[value="'+value+'"]':''))?.focus({preventScroll:true});
});
root.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||event.defaultPrevented||gate.pending||root.querySelector('#studio-review')||event.target.closest('dialog'))return;
 if(state.catalogOpen&&!gate.applying){event.preventDefault();closeCatalog();}
});
root.addEventListener('dragstart',event=>{const el=event.target.closest('[draggable="true"][data-id]');if(!el||!writable()){event.preventDefault();return;}invalidate();state.drag={selection:{storage:el.dataset.storage,id:el.dataset.id},key:snapshotKey(state.data),generation:state.selectionGeneration};event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-openmu-studio-item',el.dataset.id);root.classList.add('dragging');for(const cell of root.querySelectorAll('[data-drop-slot]'))cell.classList.toggle('valid-drop',validDestinations(state.data,state.drag.selection,cell.dataset.dropDestination).includes(Number(cell.dataset.dropSlot)));});
root.addEventListener('dragover',event=>{const cell=event.target.closest('[data-drop-slot]');if(!state.drag||!cell||!writable()||state.drag.key!==snapshotKey(state.data))return;if(!validDestinations(state.data,state.drag.selection,cell.dataset.dropDestination).includes(Number(cell.dataset.dropSlot)))return;event.preventDefault();event.dataTransfer.dropEffect='move';root.querySelectorAll('.drop-hover').forEach(x=>x.classList.remove('drop-hover'));cell.classList.add('drop-hover');});
root.addEventListener('drop',event=>{const cell=event.target.closest('[data-drop-slot]'),drag=state.drag;state.drag=null;root.classList.remove('dragging');root.querySelectorAll('.valid-drop,.drop-hover').forEach(x=>x.classList.remove('valid-drop','drop-hover'));if(!cell||!drag)return;event.preventDefault();action(async()=>{if(drag.generation!==state.selectionGeneration||drag.key!==snapshotKey(state.data))throw new Error('Los datos cambiaron durante el arrastre. Actualiza y vuelve a seleccionar el Item.');const request=moveRequest(state.data,drag.selection,cell.dataset.dropDestination,Number(cell.dataset.dropSlot));selectItem(drag.selection);await prepare(request,itemSelectionFocus(drag.selection));});});
root.addEventListener('dragend',()=>{state.drag=null;root.classList.remove('dragging');root.querySelectorAll('.valid-drop,.drop-hover').forEach(x=>x.classList.remove('valid-drop','drop-hover'));});

root.addEventListener('click',event=>{const anchor=event.target.closest('a[href]');if(!anchor||!String(anchor.getAttribute('href')??'').startsWith('/'))return;if(gate.applying||state.busy||gate.pending||!persistNavigation()&&navigationHasDrafts()){event.preventDefault();message('Cancela la revisión y comprueba que el borrador se conservó antes de abrir otra área.',true);render();}});
if(typeof window!=='undefined')window.addEventListener('beforeunload',event=>{const saved=persistNavigation();if(gate.applying||state.busy||gate.pending||!saved&&navigationHasDrafts()){event.preventDefault();event.returnValue='';}});
root.addEventListener('input',event=>{
 const input=event.target;if(input.dataset?.harmonyField!=='query'||selectionLocked()||!writable())return;
 const current=harmonyContext(),list=root.querySelector('[data-harmony-field="option"]');if(!current||!list)return;
 const status=harmonyStatus(current);if(!status.ready||!status.canAdd)return;
 state.harmonyQuery=String(input.value).slice(0,60);list.innerHTML=harmonyOptionMarkup(status,harmonyDraft(),state.harmonyQuery,uiText('es','en'));persistNavigation();
});
root.addEventListener('toggle',event=>{if(event.target?.hasAttribute?.('data-harmony-section')){state.harmonyOpen=event.target.open===true;persistNavigation();}},true);
root.addEventListener('change',event=>{
 const field=event.target.dataset?.harmonyField;if(!['option','level'].includes(field)||selectionLocked()||!writable())return;
 action(async()=>{const entry=selected(),current=harmonyContext();if(!entry||!current)return;
  const values=harmonyDraft(),status=harmonyStatus(current);if(!status.ready)throw Error(status.reason);invalidate();
  if(field==='option'){if(event.target.value===''){values.optionId=null;values.level=0;}else{const option=status.choices.find(row=>row.optionId===event.target.value);if(!option)throw Error('Elige una Option Harmony ofrecida para este Item.');values.optionId=option.optionId;values.level=option.levels[0].level;}}
  else if(field==='level')values.level=Number(event.target.value);else return;
  itemDrafts.set(identity(),entry,values,'harmony');state.harmonyOpen=true;render();root.querySelector('[data-harmony-field="'+field+'"]')?.focus({preventScroll:true});
 });
});
root.addEventListener('click',event=>{
 const button=event.target.closest?.('[data-harmony-action]'),name=button?.dataset?.harmonyAction;if(!name||button.disabled||selectionLocked())return;
 action(async()=>{if(!writable())throw Error(uiText('Actualiza la cuenta y comprueba la operación pendiente antes de editar Harmony.','Refresh the account and check the pending operation before editing Harmony.'));const entry=selected(),current=harmonyContext();if(!entry||!current)return;
  if(name==='discard'){invalidate();itemDrafts.discard(identity(),entry,'harmony');message(uiText('Borrador Harmony descartado. No se guardó ningún cambio.','Harmony draft discarded.'));render();root.querySelector('[data-harmony-field="option"]')?.focus({preventScroll:true});return;}
  let values=harmonyDraft();if(name==='maximum'){invalidate();values={...values,level:highestHarmonyLevel(current,values.optionId)};itemDrafts.set(identity(),entry,values,'harmony');state.harmonyOpen=true;render();root.querySelector('[data-harmony-field="level"]')?.focus({preventScroll:true});return;}
  if(name==='clear'){values={optionId:null,level:0};harmonyProposal(current,values);itemDrafts.set(identity(),entry,values,'harmony');}
  if(name==='review'||name==='clear')await prepare(harmonyProposal(current,values).body);
 });
});

root.addEventListener('input',event=>{const input=event.target;if(input.dataset?.socketField!=='query'||selectionLocked()||!writable())return;const index=Number(input.dataset.socketIndex),current=socketContext(),values=socketDraft();if(!Number.isInteger(index)||index<0||index>=values?.socketCount||!current)return;const status=socketStatus(current),list=root.querySelector('[data-socket-field="option"][data-socket-index="'+index+'"]');if(!status.ready||!status.canEdit||!list)return;state.socketQueries[index]=String(input.value).slice(0,60);list.innerHTML=socketOptionMarkup(status,values.slots.find(row=>row.index===index),state.socketQueries[index],uiText('es','en'));persistNavigation();});
root.addEventListener('change',event=>{const field=event.target.dataset?.socketField;if(!['count','option','level','bonus'].includes(field)||selectionLocked()||!writable())return;action(async()=>{const entry=selected(),current=socketContext();if(!entry||!current)return;const status=socketStatus(current);if(!status.ready)throw Error(status.reason);let values=socketDraft();const index=Number(event.target.dataset.socketIndex);invalidate();
 if(field==='count'){const count=Number(event.target.value);if(!status.canEdit||!Number.isInteger(count)||count<0||count>status.caps.maximumCount)throw Error(uiText('Elige un Count configurado.','Choose an available Count.'));values.socketCount=count;values.slots=Array.from({length:count},(_,index)=>values.slots.find(row=>row.index===index)??{index,optionId:null,level:0});}
 else if(field==='bonus'){if(!['preserve','clear'].includes(event.target.value)||!status.current.bonus)throw Error('Elige conservar o quitar el Bonus actual.');values.bonusMode=event.target.value;}
 else{if(!status.canEdit||!Number.isInteger(index)||index<0||index>=values.socketCount)throw Error(uiText('Elige un Socket habilitado.','Choose an enabled Socket.'));const row=values.slots.find(row=>row.index===index);if(field==='option'){const choice=status.choices.find(choice=>choice.optionId===event.target.value);if(event.target.value===''){row.optionId=null;row.level=0;}else{if(!choice)throw Error(uiText('Elige un Seed del catálogo.','Choose a Seed from the catalog.'));row.optionId=choice.optionId;row.level=choice.levels[0].level;}}else{const choice=status.choices.find(choice=>choice.optionId===row.optionId),level=Number(event.target.value);if(!choice?.levels.some(value=>value.level===level))throw Error(uiText('Elige un Sphere Level activo.','Choose an available Sphere Level.'));row.level=level;}}
 itemDrafts.set(identity(),entry,values,'sockets');state.socketOpen=true;render();root.querySelector('[data-socket-field="'+field+'"]'+(['option','level'].includes(field)?'[data-socket-index="'+index+'"]':''))?.focus({preventScroll:true});});});
root.addEventListener('click',event=>{const button=event.target.closest?.('[data-socket-action]'),name=button?.dataset?.socketAction;if(!name||button.disabled||selectionLocked())return;action(async()=>{const entry=selected(),current=socketContext();if(!entry||!current)return;if(name==='close'){state.socketOpen=false;render();root.querySelector('[data-socket-action="open"]')?.focus({preventScroll:true});return;}if(name==='open'){state.socketOpen=true;render();const count=root.querySelector('[data-socket-field="count"]');const focus=count&&!count.matches?.(':disabled')?count:root.querySelector('[data-socket-action="close"]');focus?.scrollIntoView?.({block:'nearest'});focus?.focus({preventScroll:true});return;}if(!writable())throw Error(uiText('Actualiza la cuenta y comprueba la operación pendiente antes de editar Sockets.','Refresh the account and check the pending operation before editing Sockets.'));if(name==='discard'){invalidate();itemDrafts.discard(identity(),entry,'sockets');message(uiText('Borrador Sockets descartado. No se guardó ningún cambio.','Sockets draft discarded.'));render();root.querySelector('[data-socket-field="count"]')?.focus({preventScroll:true});return;}let values=socketDraft();if(name==='maximum'){const index=Number(button.dataset.socketIndex),row=values.slots.find(row=>row.index===index);if(!row)throw Error(uiText('Elige un Socket habilitado.','Choose an enabled Socket.'));invalidate();row.level=highestSocketLevel(current,row.optionId);itemDrafts.set(identity(),entry,values,'sockets');render();root.querySelector('[data-socket-field="level"][data-socket-index="'+index+'"]')?.focus({preventScroll:true});return;}if(name==='clear'){values={socketCount:0,slots:[],bonusMode:'clear'};socketProposal(current,values);itemDrafts.set(identity(),entry,values,'sockets');}if(name==='review'||name==='clear')await prepare(socketProposal(current,values).body);});});

if(typeof window!=='undefined'){
 bindStudioLanguage(document);
 document.addEventListener(STUDIO_LANGUAGE_EVENT,event=>{
  if(gate.pending||state.busy||gate.applying)return;
  const language=event.detail?.language;if(language!=='es'&&language!=='en')return;
  const focusWasLanguage=document.activeElement?.dataset.studioLanguage===language;
  render();
  renderStudioLanguage(document);
  if(focusWasLanguage)root.querySelector('[data-studio-language="'+language+'"]')?.focus({preventScroll:true});
 });
}
render();boot();
