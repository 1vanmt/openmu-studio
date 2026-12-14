import {studioCashShopRead} from './studio-cash-shop';
import {studioCommunityLeadership,studioCommunityMembership,studioCommunityNotice,studioCommunityRank,studioCommunityRead} from './studio-community';
import {guildNoticeCommand} from './public/studio/guild-notice-model.js';
import {guildRankCommand} from './public/studio/guild-rank-model.js';
import {guildLeadershipCommand} from './public/studio/guild-leadership-model.js';
import {guildMembershipCommand} from './public/studio/guild-membership-model.js';
import {readDefinitions,editRecipeSettings} from './studio-definitions';
import {recipeSettingsCommand} from './public/studio/recipe-settings-model.js';
import {cashShopEditCommand,studioCashShopEdit} from './studio-cash-shop-edit';
import {cashShopCoinCommand,studioCashShopCoins} from './studio-cash-shop-coins';
import {cashShopProductCommand} from './public/studio/cash-shop-product-model.js';
import {studioCashShopProduct} from './studio-cash-shop-product';
import {accountChange,accountDispatch,studioAccountChange,studioAccountRead,studioAuditDetail,channelAnnouncement,studioChannelAnnouncement,channelRestart,studioChannelRestart,studioChannelReload,studioChannelReloadConfiguration,studioChannelStart,studioChannelStop} from './studio-accounts';
import {administratorKind,handleJournalMaintenance,type MaintenanceReviews} from './operation-maintenance';
import {boundedSaved,handleManualResolution,type ManualReviews} from './operation-manual';
import {handleDispatchMarker,studioClosePending,type MarkerReviews} from './studio-pending-audit';
import {handleStudioLogs} from './studio-logs';
import {handleStudioAdmins} from './studio-admins';
import {handleStudioPlugins} from './studio-plugins';
import {handleStudioAccountAdmin} from './studio-account-admin';
import {handleStudioServices} from './studio-services';
import {createCompensationLedger,handleCompensationLedger} from './compensation-ledger';
import {createOpenMuLauncher} from './openmu-launcher';
import {createBackupExporter} from './studio-backup-export';
import {createRecoveryService} from './studio-recovery';
import {createOperationJournal,operationId,type JournalTransaction,type OperationReceipt} from './operation-journal';
import {captureCharacterOperation,captureItemFactoryProof,prepareItemRemoval,makeOperationReceipt,publicOperation,verifyOperationSaved,verifyPreparedOperationSource,verifySuccessfulCharacterReceipt} from './operation-reconciliation';
import {readCharacterManagement,prepareCharacterManagement,prepareAdvancedCharacter,advancedCharacterAction} from './character-management';
import {verifyCharacterPreview} from './public/studio/character-model.js';
import {readWorld,prepareWorld,worldPreview as validateWorldPreview,verifyWorldApplied,worldActions,worldMapActions,worldMapPreview} from './world-management';
import {gameDataAction,gameDataWarnings} from './public/studio/game-data-model.js';
import {createWorldBridge,WorldAccessError} from './world-bridge';
import {eventScheduleRequest,readEventScheduleRequest,verifyEventSchedule,verifyEventScheduleChange} from './public/studio/world-event-schedule.js';
import {prepareShop,readShop,shopHistoryBinding,verifyShopApplied,shopPreviewCapabilities} from './shop-management';
import {verifyShopChange} from './public/studio/shop-review.js';
import {layoutStatus as shopLayoutStatus} from './public/studio/shop-model.js';
import {mutationPolicy,previewBlockedWrites} from './request-policy';
import {clearAdminCookies,hasAdminCookie,openMuPasswordSignIn,openMuSignInMessage,secondFactorFrom,staleChunkCookies,type OpenMuSignIn} from './openmu-sign-in';
import {checkOpenMuSession,cookieHeaderFrom,createLocalSignIn,principalMatches,sameLogin,verifyStudioSession,type SessionDecision} from './studio-session-check';
import {readFile,appendFile,mkdir} from 'node:fs/promises';
import {randomBytes,timingSafeEqual,createHash} from 'node:crypto';
import {createSessionStore,SESSION_HOURS,type StudioPrincipal,type StudioSession} from './session-store';
import {createBanReasons,noteForAccount} from './ban-reasons';
import {call,callWithStatus} from './mcp';
import {catalog,text} from './catalog';
import {globalSearch} from './global-search';
import {createOnlineHistory} from './online-history';
import {spawnTerrainFlags,verifySpawnTerrain} from './public/studio/world-spawn-terrain.js';
import {createTemporaryBans,liftWithApiKey,publicBan,type TemporaryBan} from './temporary-bans';
import {runCensus,itemHolders,recheckSameId,economySample,createEconomyHistory,loadCensus,saveCensus,createCensusScheduler,type Census} from './item-census';
import {readSystemActivity} from './system-activity';
import {fileURLToPath} from 'node:url';
import {creationOptions,itemCapabilityRequest,prepareItemCreation} from './item-creation';
import {prepareKundunBatch,validateKundunBatchRequest,verifyKundunBatchPreview} from './kundun-batch';
import {worldProfile} from './world-profile';
import {maintenance} from './maintenance';
import {studioMaintenance} from './studio-maintenance';
import {readCharacterReset} from './character-reset';
import {openMuPort} from './openmu-endpoint';
import {prepareProgression} from './progression';
import {atlas} from './atlas';
import {prepareEquipment,prepareInventoryMove,prepareAncient} from './equipment';
import {prepareHarmony} from './equipment-harmony';
import {prepareSockets} from './equipment-sockets';
import {socketPreviewFields} from './public/studio/socket-preview.js';
import {readPlayerGuide} from './player-guide';
import {itemIconResponse} from './item-icons';
const channelActions = ['announce','restart','reload','reload-configuration','start','stop'];

const config=JSON.parse(await readFile(new URL('../state/local.json',import.meta.url),'utf8'));
const previewMode=process.env.MU_CONSOLE_PREVIEW==='1';
const temporaryBans=createTemporaryBans(new URL('../state/temporary-bans.json',import.meta.url));
const banReasons=createBanReasons(previewMode?null:new URL('../state/ban-reasons.json',import.meta.url));
const onlineHistory=createOnlineHistory(new URL('../state/online-history.json',import.meta.url));
const economyHistory=createEconomyHistory(fileURLToPath(new URL('../state/economy-history.json',import.meta.url)));
// The latest read-only census of saved characters; one run at a time, at most one per minute on request.
const censusFile=fileURLToPath(new URL('../state/census-latest.json',import.meta.url));
let census:Census|null=await loadCensus(censusFile),censusRun:Promise<Census>|null=null,censusError='';
let censusSchedule:ReturnType<typeof createCensusScheduler>|null=null;
const holderChecks=new Map<string,Promise<any>>();
function refreshCensus(){
 if(censusRun)return censusRun;
 censusRun=runCensus(call).then(async result=>{census=result;censusError='';try{await economyHistory.append(economySample(result));}catch{}try{await saveCensus(censusFile,result);}catch{}censusSchedule?.after(true);return result;})
  .catch(error=>{censusError=cleanError(error);censusSchedule?.after(false);throw error;}).finally(()=>{censusRun=null;});
 return censusRun;
}
const censusStatus=()=>({at:census?.at??null,durationMs:census?.durationMs??null,accounts:census?.accounts??null,characters:census?.characters??null,
 items:census?.holdings.length??null,partial:census?.partial.slice(0,20)??[],partialCount:census?.partial.length??0,running:censusRun!==null,error:censusError||null});
const reviewedBanHours=new Map<string,{hours:number,until:string}>();
const banLog=async(entry:Record<string,unknown>)=>{await mkdir(new URL('../logs/',import.meta.url),{recursive:true});await appendFile(logFile,JSON.stringify({time:new Date().toISOString(),...entry})+'\n');};
let adminBanSweepAt=0;
/** Without the API key permission, the next Administrator session lifts expired bans through the same reviewed change as the button. */
function sweepBansWithAdministrator(request:Request){
 if(previewMode||Date.now()-adminBanSweepAt<60_000||!hasAdminCookie(request.headers.get('cookie')))return;
 adminBanSweepAt=Date.now();
 const lift=async(ban:TemporaryBan)=>operationJournal.transaction(async tx=>{
  tx.assertClear();
  if((await accountDispatches.status(request)).pending)throw new Error('Hay una acción de cuenta pendiente.');
  const base={action:'state',loginName:ban.loginName,accountId:ban.accountId,serverId:null,operationId:crypto.randomUUID(),expectedState:'TemporarilyBanned',targetState:'Normal'};
  const review:any=await studioAccountChange(request,{...base,apply:false});
  await accountDispatches.run(base.operationId,()=>studioAccountChange(request,{...base,apply:true,confirmationToken:review.confirmationToken}));
 });
 temporaryBans.expired().then(async rows=>{if(rows.length&&(await temporaryBans.sweep(call,lift,banLog)).skipped)adminBanSweepAt=0;})
  .catch(error=>console.warn('Bloqueos temporales: '+cleanError(error)));
}
const port=previewMode?8093:8091;
const origin=`http://127.0.0.1:${port}`;
const alternateOrigin=`http://localhost:${port}`;
const allowedHosts=[`127.0.0.1:${port}`,`localhost:${port}`];
const cookieName=previewMode?'mu_console_preview':'mu_console';
// The local access tries the OpenMU password saved in state/local.json; it stops after OpenMU refuses it.
const localSignIn=createLocalSignIn(openMuPasswordSignIn);
const cookiePattern=new RegExp('(?:^|;\\s*)'+cookieName+'=([a-f0-9]{64})');
// Shown in the navigation and the tab title; each admin can name their own server.
const serverName=typeof config.ServerName==='string'&&config.ServerName.trim()?config.ServerName.trim().slice(0,32):'OpenMU';
const ownerId=createHash('sha256').update('openmu-studio-owner-v1\0'+config.AdminUser).digest('hex');
const operationJournal=createOperationJournal(new URL(previewMode?'../state/console-operations-preview/':'../state/console-operations/',import.meta.url));
const accountDispatches=accountDispatch(new URL('../state/studio-account-dispatch.id',import.meta.url));
const compensationLedger=createCompensationLedger(previewMode?null:new URL('../state/studio-compensation-ledger.json',import.meta.url));
const backupExporter=createBackupExporter({port:openMuPort,log:entry=>banLog(entry),readAccess:request=>createWorldBridge(request).invoke('world_access')});
const openMuLauncher=createOpenMuLauncher({config,port:openMuPort,log:entry=>banLog(entry),
 assertIdle:()=>operationJournal.transaction(async tx=>{tx.assertClear();await accountDispatches.assertClear();})});
// Preview keeps its sessions in memory; the real Studio keeps them across restarts.
// Changing the local access in state/local.json ends every saved session; deleting the file does the same.
const sessions=createSessionStore(previewMode?null:new URL('../state/studio-sessions.json',import.meta.url),{generation:createHash('sha256').update('studio-sessions-v1\0'+config.AdminUser+'\0'+config.AdminPassword).digest('hex')});
const pending=new Map<string,any>();
const previewLifetimeMs=240_000;
const maintenanceReviews:MaintenanceReviews=new Map();
const manualReviews:ManualReviews=new Map();
const markerReviews:MarkerReviews=new Map();
const handleRecovery=createRecoveryService({powerShell:config.PowerShell});
const failures=new Map<string,{count:number,until:number}>();
// Reads share one check per session; writes always ask OpenMU themselves.
const sessionReadChecks=new Map<string,Promise<SessionDecision>>();
async function studioSessionDecision(session:string,current:StudioSession,request:Request,url:URL):Promise<SessionDecision>{
 const write=request.method!=='GET'&&request.method!=='HEAD';
 const run=()=>verifyStudioSession(current,{write,emergencyWrite:url.pathname.startsWith('/api/openmu-launcher/'),cookieHeader:request.headers.get('cookie'),now:Date.now(),check:cookie=>checkOpenMuSession(cookie)});
 let decision:SessionDecision;
 if(write)decision=await run();
 else{
  let shared=sessionReadChecks.get(session);
  if(!shared){shared=run().finally(()=>sessionReadChecks.delete(session));sessionReadChecks.set(session,shared);}
  decision=await shared;
 }
 if(decision.ok&&decision.principal)sessions.confirm(session,decision.principal);
 if(!decision.ok&&decision.revoke)sessions.delete(session);
 return decision;
}
const endedSessionHeaders=(request:Request)=>{
 const ended=new Headers(headers);ended.append('Set-Cookie',cookieName+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');
 for(const cookie of previewMode?[]:clearAdminCookies(request.headers.get('cookie')))ended.append('Set-Cookie',cookie);
 return ended;
};
let busy=false;
const equal=(a:string,b:string)=>timingSafeEqual(createHash('sha256').update(a).digest(),createHash('sha256').update(b).digest());
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'"};
const json=(value:any,status=200,extra={})=>Response.json(value,{status,headers:{...headers,...extra}});
const safeName=(value:any)=>{if(typeof value!=='string'|| !/^[a-zA-Z0-9]{3,10}$/.test(value))throw new Error('Elige un personaje valido.');return value;};
const integer=(v:any,min:number,max:number)=>{if(!Number.isInteger(v)||v<min||v>max)throw new Error(`Introduce un numero entre ${min} y ${max}.`);return v;};
const logFile=new URL('../logs/console-actions.jsonl',import.meta.url);
const cleanError=(error:any)=>{
 const message=String(error?.message??error);
 // OpenMU's HTTP status comes first, so a rejected key never reads as an Item or account problem.
 const dictionary:[RegExp,string][]=[[/^OpenMU 401\b/,'OpenMU rechazó la clave API de Studio. Revisa ConsoleApiKey en state/local.json o crea una clave Operator nueva en API Keys de OpenMU.'],[/^OpenMU 403\b/,'La clave API de Studio no tiene permiso para esta herramienta. Añádela a los grupos de la clave en API Keys de OpenMU.'],[/^OpenMU 429\b/,'OpenMU está limitando las consultas de Studio. Espera un minuto y vuelve a intentarlo.'],[/^OpenMU 5\d\d\b/,'OpenMU tuvo un error interno. Revisa sus Log Files desde Operación y vuelve a intentarlo.'],[/online, reserved|Disconnect it first|account is online/i,'El personaje tiene una sesión activa o usa Offline Helper. Detén el Helper o sal de la cuenta, actualiza y vuelve a intentarlo.'],[/confirmation.*invalid|state changed|expired/i,'La vista previa vencio o el personaje cambio. Revisa de nuevo antes de aplicar.'],[/space|fit|full/i,'No hay espacio suficiente en el Inventory o Vault.'],[/unknown or blocked/i,'Ese destino esta bloqueado. Elige otro punto en el mapa.'],[/privileged|Administrator|Forbidden|403/i,'Esta cuenta tiene privilegios. Usa el panel avanzado para administrarla.'],[/outcome is unknown|uncertain/i,'El resultado no se pudo confirmar. Revisa el Inventory antes de repetir para evitar duplicados.'],[/ECONNREFUSED|fetch failed|Unable to connect|ConnectionRefused|ConnectionClosed/i,`OpenMU no responde en 127.0.0.1:${openMuPort}. Inícialo y pulsa Actualizar.`],[/TimeoutError|timed out|The operation timed out/i,'OpenMU tardó demasiado en responder. Comprueba que el servidor está iniciado y vuelve a intentarlo.']];
 return dictionary.find(([r])=>r.test(message))?.[1]??message.slice(0,700);
};
/** Reads the saved terrain of the one map with this number and refuses blocked tiles. */
let homeMaps:Promise<Set<string>>|undefined;
// Event maps whose default safe zone may still be the map itself: Kalima 1-7, Land of Trials, Kanturu event, Silent Map,
// Balgass Refuge and Illusion Temple 1-6. The SafezoneMap check covers Blood Castle, Chaos Castle, Devil Square and others.
const EVENT_MAP_NUMBERS=new Set([24,25,26,27,28,29,36,31,39,40,42,45,46,47,48,49,50]);
const loadHomeMaps=()=>(homeMaps??=call('config_query',{type:'GameMapDefinition',fields:'Number,SafezoneMap',limit:100}).then(page=>new Set<string>(page.items.filter((m:any)=>m.SafezoneMap?.$ref===m.id).map((m:any)=>m.id)))).catch(error=>{homeMaps=undefined;throw error;});
async function requireWalkableTile(request:Request,mapNumber:number,x:number,y:number){
 const maps=(await catalog()).maps.filter((m:any)=>m.number===mapNumber);
 if(maps.length!==1)throw new Error('Ese mapa tiene variantes. Sin conexión elige otro mapa o espera a que el jugador entre.');
 // Offline, only ordinary town or field maps: their safe zone is the map itself. Event maps (Blood Castle, Devil
 // Square, Kalima, Doppelganger…) send players elsewhere and would be entered without their event. Illusion Temple
 // keeps its own safe zone, so it and other event maps are excluded by number.
 const homes=await loadHomeMaps();
 if(!homes.has(maps[0].id)||EVENT_MAP_NUMBERS.has(mapNumber))throw new Error('Sin conexión solo puedes moverlo a un mapa normal (no de evento). Para este mapa, espera a que el jugador entre.');
 const bridge=createWorldBridge(request),access=await bridge.invoke('world_access',{});
 const scope={configurationId:access?.configurationId,mapDefinitionId:maps[0].id};
 const terrain=verifySpawnTerrain(await readWorld('spawns/terrain',new URLSearchParams(scope),bridge.invoke),scope);
 if(terrain.mapNumber!==mapNumber||terrain.mapDefinitionId!==maps[0].id)throw new Error('El terreno no corresponde al mapa elegido. Actualiza y vuelve a intentarlo.');
 if(terrain.availability!=='static')throw new Error('Este mapa cambia de terreno según el estado del juego. Sin conexión elige otro mapa.');
 if(typeof terrain.grid!=='string')throw new Error('OpenMU no tiene el terreno de ese mapa. Sin conexión solo puedes devolverlo a Lorencia (134, 134).');
 const bytes=Uint8Array.from(atob(terrain.grid),character=>character.charCodeAt(0));
 if(!(spawnTerrainFlags(bytes,x,y)&1))throw new Error('Esa casilla no es transitable. Elige otra en el mapa.');
}
async function character(name:string){
 const saved=await call('characters_get',{characterName:name});
 let live=null;
 if(saved.online){try{live=(await call('players_get',{characterName:name})).player;}catch{}}
 return {...saved,live,canUseLive:!!live};
}
async function closeExpiredPreviews(tx:JournalTransaction,now=Date.now()){
 // A dispatch is journaled before the game request. Only prepared intents can expire here.
 const candidates=new Set(tx.preparedBefore(ownerId,now-previewLifetimeMs));
 for(const [id,preview] of pending)if(preview.expires<=now)candidates.add(id);
 for(const id of candidates){
  const preview=pending.get(id);if(preview&&preview.expires>now)continue;
  const receipt=tx.get(id,ownerId);
  if(receipt?.status==='prepared'&&!receipt.resolution)await tx.transition(id,'prepared','not_submitted');
  pending.delete(id);
 }
}
async function rememberPreview(prepared:any,result:any,session:string,details:any={}){
 if(!result?.confirmationToken)throw new Error('OpenMU no devolvió una vista previa válida.');
 const id=randomBytes(24).toString('hex');
 const localExpiry=Date.now()+previewLifetimeMs;
 const expires=details.requestBody?.action==='itemBatch'?Math.min(localExpiry,Date.parse(result.expiresAt)):localExpiry;
 const expiresAt=details.shopBinding||details.requestBody?.action==='itemBatch'?new Date(Math.min(expires,Date.parse(result.expiresAt))).toISOString():result.expiresAt;
 const publicReview={id,title:prepared.title,before:result.change?.before,after:result.change?.after,expiresAt,scope:details.scope??'items',...(details.scope==='world'?{configurationId:result.configurationId,action:result.action,targetId:result.targetId,...worldMapPreview(result),restartRequired:result.restartRequired,...(result.action==='worldSharedDropConditions'?{channelReloadRequired:result.channelReloadRequired}:{}),loadedValuesVerified:result.loadedValuesVerified}:{}),...(details.publicExtensions??{})};
 const receipt=makeOperationReceipt(ownerId,details.requestBody,publicReview,details);
 await operationJournal.transaction(async tx=>{
  await closeExpiredPreviews(tx);
  tx.assertClear();
  if(pending.size>=100)throw new Error('Hay muchas operaciones pendientes. Espera unos minutos.');
  await tx.create(receipt);
  pending.set(id,{tool:prepared.tool,args:prepared.args,result,title:prepared.title,session,expires,...details,receiptId:id});
 });
 return publicReview;
}
function worldAccess(access:any){
 if(!access||access.role!=='Administrator'||typeof access.principalId!=='string'||!access.principalId||typeof access.configurationId!=='string'||!access.configurationId)throw new WorldAccessError('No se pudo verificar el permiso administrativo de OpenMU.',428);
 return access;
}
async function authorizeOperation(receipt:any,request:Request){
 if(receipt.scope!=='world'&&!['itemRemove','itemBatch'].includes(receipt.request.action)&&!advancedCharacterAction(receipt.request.action))return undefined;
 const bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
 if(access.principalId!==receipt.principalId||access.configurationId!==receipt.configurationId)throw new WorldAccessError('Renueva el acceso del mismo Administrator y la configuración original para comprobar esta operación.',409);
 return bridge.invoke;
}
/** What the manual resolution review shows next to the receipt: the current saved state and nearby OpenMU audit entries. */
async function manualContext(receipt:OperationReceipt,request:Request){
 let saved:unknown=null,savedCheck:'matches'|'not_confirmed'|'not_applicable'='not_applicable',audit:unknown[]|null=null,pendingAudit:number|null=null;
 if(receipt.identity){try{saved=boundedSaved(await call('characters_get',{characterName:receipt.identity.characterName}));}catch{}}
 if(receipt.status==='applied'){savedCheck='not_confirmed';try{await verifyOperationSaved(receipt,call,createWorldBridge(request).invoke);savedCheck='matches';}catch{}}
 try{
  const from=new Date(Date.parse(receipt.createdAt)-60_000).toISOString(),until=new Date(Date.parse(receipt.updatedAt)+15*60_000).toISOString();
  audit=(await studioAccountRead(request,'audit',new URLSearchParams({startedFrom:from,startedBefore:until}))).items.slice(0,10);
  // Counted separately so a busy hour cannot hide a Pending attempt beyond the first page.
  pendingAudit=(await studioAccountRead(request,'audit',new URLSearchParams({outcome:'Pending',startedFrom:from,startedBefore:until}))).total;
 }catch{}
 return {saved,savedCheck,audit,pendingAudit};
}
async function appendHistory(p:any,id:string,status:string,error?:string){
 await appendFile(logFile,JSON.stringify({time:new Date().toISOString(),id,title:p.title,character:p.name,scope:p.scope??'items',target:p.target??null,configurationId:p.configurationId??null,...(p.identity??{}),...(p.shopBinding??{}),...(p.worldBinding??{}),status,...(error?{error}:{})})+'\n');
}
async function preview(body:any,session:string,request:Request){
 await accountDispatches.assertClear();
 await operationJournal.transaction(tx=>tx.assertClear());
 if(body?.action==='worldShopAssortment'){
  const prepared=prepareShop(body),bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
  if(access.configurationId!==prepared.args.configurationId)throw new WorldAccessError('La configuración activa cambió. Vuelve a consultar la tienda.',409);
  const before=await bridge.invoke('shops_layout',{configurationId:prepared.args.configurationId,merchantId:prepared.args.merchantId});
  if(!shopLayoutStatus(before).editable)throw new Error('Hace falta una tienda completa y editable para preparar el cambio.');
  const sourceCapabilities=await shopPreviewCapabilities(body,before,bridge.invoke);
  const result=await bridge.invoke(prepared.tool,{...prepared.args,apply:false});
  if(typeof result?.confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt))||Date.parse(result.expiresAt)<=Date.now())throw new Error('OpenMU no devolvió una revisión de tienda vigente.');
  verifyShopChange(result,body,before,null,sourceCapabilities);
  const shopBinding=shopHistoryBinding(body,result),title=`Surtido de ${String(before.npcName??'NPC').slice(0,100)} · ${prepared.args.operations.length} cambios`;
  return rememberPreview({...prepared,title},result,session,{scope:'world',name:null,target:prepared.target,configurationId:access.configurationId,principalId:access.principalId,cookieKey:bridge.cookieKey,shopBinding,requestBody:body,merchantId:prepared.args.merchantId,storageId:prepared.args.storageId,publicExtensions:{merchantId:prepared.args.merchantId,storageId:prepared.args.storageId,layoutReview:result.layoutReview,allocations:result.allocations,change:result.change}});
 }
 if(worldActions.has(body?.action)){
  const prepared=prepareWorld(body),bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
  if(access.configurationId!==prepared.args.configurationId)throw new WorldAccessError('La configuración activa cambió. Vuelve a consultar el mundo.',409);
  const result=await bridge.invoke(prepared.tool,{...prepared.args,apply:false});
  validateWorldPreview(result,body);
  if(result.configurationId!==access.configurationId||result.action!==body.action||result.targetId!==prepared.target)throw new Error('La revisión de OpenMU no corresponde al destino solicitado.');
  return rememberPreview(prepared,result,session,{scope:'world',name:null,target:prepared.target,configurationId:access.configurationId,principalId:access.principalId,cookieKey:bridge.cookieKey,requestBody:body,...(worldMapActions.has(body.action)?{mapDefinitionId:prepared.args.mapDefinitionId,worldBinding:{mapDefinitionId:prepared.args.mapDefinitionId}}:{}),
   ...(gameDataAction(body.action)&&result.change?.warnings?{publicExtensions:{warnings:gameDataWarnings(result.change.warnings)}}:{})});
 }
 if(body?.action==='itemRemove'){
  const name=safeName(body.characterName),bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
  const captured=await captureCharacterOperation(name,call,undefined,undefined,undefined,true);
  const state={...captured.data,online:captured.management.online,accountOnline:captured.management.accountOnline};
  const prepared=prepareItemRemoval(body,state,captured.identity,access.configurationId);
  const result=await bridge.invoke(prepared.tool,{...prepared.args,apply:false});
  const before=result.change?.before,after=result.change?.after,row=before?.itemRemove,removed=after?.itemRemove,source=(prepared.args.storage==='vault'?state.vault:state.inventory).find((item:any)=>item.id===prepared.target);
  const itemKeys=['definitionId','itemId','slot','storage'];
  if(result.configurationId!==access.configurationId||result.action!=='itemRemove'||result.targetId!==prepared.target||result.restartRequired!==false
   ||![before,after].every(change=>change?.id===captured.identity.characterId&&Object.entries(captured.identity).every(([key,value])=>change.identity?.[key]===value))
   ||!itemKeys.every(key=>row?.[key]===prepared.args[key]&&removed?.[key]===row?.[key])||row.level!==source.level||row.durability!==source.durability
   ||JSON.stringify(row.name)!==JSON.stringify(source.name)||typeof row.storageId!=='string'||!row.storageId||removed.removed!==true||!Object.keys(row).every(key=>JSON.stringify(row[key])===JSON.stringify(removed[key]))||Object.keys(removed).length!==Object.keys(row).length+1)throw new Error('OpenMU no confirmó el Item, su posición y su retirada exacta.');
  return rememberPreview(prepared,result,session,{scope:'items',name,target:prepared.target,requestBody:body,identity:captured.identity,proof:captured.proof,
   configurationId:access.configurationId,principalId:access.principalId,cookieKey:bridge.cookieKey,publicExtensions:{configurationId:access.configurationId}});
 }
 if(body?.action==='itemBatch'){
  validateKundunBatchRequest(body);
  const bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
  const captured=await captureCharacterOperation(body.characterName,call,undefined,undefined,undefined,false,true);
  const state={...captured.data,online:captured.management.online,accountOnline:captured.management.accountOnline};
  const definition=(await catalog()).items.find((item:any)=>item.id===body.itemId);
  const prepared=prepareKundunBatch(body,state,captured.identity,access.configurationId,definition);
  const result=await bridge.invoke(prepared.tool,{...prepared.args,apply:false});
  verifyKundunBatchPreview(result,body,prepared);
  return rememberPreview(prepared,result,session,{scope:'items',name:body.characterName,target:prepared.target,requestBody:body,identity:captured.identity,proof:captured.proof,
   configurationId:access.configurationId,principalId:access.principalId,cookieKey:bridge.cookieKey,publicExtensions:{configurationId:access.configurationId,action:result.action,targetId:result.targetId,restartRequired:false}});
 }
 if(['characterStats','characterStatsReset','characterProgression','characterSkill'].includes(body?.action)||advancedCharacterAction(body?.action)){
  const name=safeName(body.characterName),offset=(v:any)=>integer(v??0,0,100000);
  const state=await readCharacterManagement(name,call,{skillOffset:offset(body.skillOffset),questOffset:offset(body.questOffset)});
  const proof=await captureCharacterOperation(name,call);if(JSON.stringify(proof.identity)!==JSON.stringify(state.identity)||JSON.stringify(proof.management.snapshot)!==JSON.stringify(state.snapshot))throw new Error('La ficha cambió durante la revisión. Actualiza.');
  if(advancedCharacterAction(body.action)){
   const bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
   const prepared=prepareAdvancedCharacter(body,state,access.configurationId);
   const result=await bridge.invoke(prepared.tool,{...prepared.args,apply:false});
   if(result.configurationId!==access.configurationId||result.action!==prepared.args.action||result.targetId!==prepared.target||result.restartRequired!==false)throw new Error('OpenMU no devolvió el cambio de progreso exacto.');
   verifyCharacterPreview({id:'0'.repeat(48),title:prepared.title,before:result.change?.before,after:result.change?.after},body,state);
   return rememberPreview(prepared,result,session,{scope:'characterManagement',name,target:prepared.target,requestBody:body,identity:proof.identity,proof:proof.proof,
    configurationId:access.configurationId,principalId:access.principalId,cookieKey:bridge.cookieKey,publicExtensions:{configurationId:access.configurationId,action:result.action,targetId:result.targetId}});
  }
  const prepared=prepareCharacterManagement(body,state),result=await call(prepared.tool,{...prepared.args,apply:false});
  return rememberPreview(prepared,result,session,{scope:'characterManagement',name,requestBody:body,identity:proof.identity,proof:proof.proof});
 }
 const name=safeName(body.characterName), state=await character(name), live=state.canUseLive;
 if(state.online&&!live)throw new Error('La cuenta esta en seleccion de personaje. Entra al mapa o cierra la sesion y actualiza.');
 let tool:string,args:any,title:string,itemProof:any=null;
 if(body.action==='progression'){
  const prepared=prepareProgression(body,state);tool=prepared.tool;args=prepared.args;title=prepared.title;
 }else if(body.action==='equipmentSockets'){
  itemProof=await captureCharacterOperation(name,call,state,undefined,body.payload);
  const prepared=prepareSockets(body,{...state,identity:itemProof.identity,accountOnline:itemProof.management.accountOnline});tool=prepared.tool;args=prepared.args;title=prepared.title;
 }else if(body.action==='equipmentHarmony'){
  itemProof=await captureCharacterOperation(name,call,state,body.payload);
  const prepared=prepareHarmony(body,{...state,identity:itemProof.identity,accountOnline:itemProof.management.accountOnline});tool=prepared.tool;args=prepared.args;title=prepared.title;
 }else if(body.action==='equipment'||body.action==='inventoryMove'||body.action==='equipmentAncient'){
  const prepared=body.action==='equipment'?prepareEquipment(body,state):body.action==='equipmentAncient'?prepareAncient(body,state):prepareInventoryMove(body,state);tool=prepared.tool;args=prepared.args;title=prepared.title;
 }else if(body.action==='item'){
  const item=(await catalog()).items.find((i:any)=>i.id===body.itemId);if(!item)throw new Error('Selecciona un objeto del catálogo.');
  const extended=['skill','luck','optionLevel','excellentOptions','ancientSetId','ancientBonusLevel'].some(key=>Object.hasOwn(body,key));
  if(extended&&state.online!==false)throw new Error('Para crear un Item con Options, primero sal de la cuenta.');
  const options=creationOptions(body);
  const capabilities=extended?await call('characters_get',{characterName:name,itemId:item.id,level:body.level??0,skill:options.skill,luck:options.luck,optionLevel:options.optionLevel,excellentOptions:options.excellentOptions}):undefined;
  const prepared=prepareItemCreation(body,state,item,capabilities);tool=prepared.tool;args=prepared.args;title=prepared.title;
 }else if(body.action==='teleport'){
  const mapNumber=integer(body.mapNumber,0,65535),x=integer(body.x,0,255),y=integer(body.y,0,255);
  if(!(await catalog()).maps.some((m:any)=>m.number===mapNumber))throw new Error('Mapa no disponible.');
  // Offline destinations must be the proven Lorencia spot or a walkable tile of the saved terrain.
  if(!live&&(mapNumber!==0||x!==134||y!==134))await requireWalkableTile(request,mapNumber,x,y);
  tool=live?'players_teleport':'characters_update';args=live?{characterName:name,mapNumber,x,y}:{characterName:name,patch:JSON.stringify({mapNumber,x,y})};
  title=`Mover a ${name} a ${(await catalog()).maps.find((m:any)=>m.number===mapNumber).name} (${x}, ${y})`;
 }else if(body.action==='stats'){
  const changes:any={};for(const [k,v]of Object.entries(body.changes??{})){if(!['strength','agility','vitality','energy','leadership','money'].includes(k))throw new Error('Campo no permitido.');changes[k]=integer(v,0,k==='money'?2000000000:65535);}
  if(!Object.keys(changes).length)throw new Error('Indica un valor para cambiar.');
  if(state.online)throw new Error('Para editar Zen o Stats, primero sal de la cuenta.');
  tool='characters_update';args={characterName:name,patch:JSON.stringify(changes)};title=`Ajustar ${name}: `+Object.entries(changes).map(([k,v])=>`${({money:'zen',strength:'Strength',agility:'Agility',vitality:'Vitality',energy:'Energy',leadership:'Leadership'} as any)[k]} = ${v}`).join(', ');
 }else if(body.action==='zen'){
  // Online characters: OpenMU changes the live Zen through the game's own path and binds the review to that balance.
  if(!live)throw new Error('Este ajuste es para personajes dentro del juego. Sin conexión, el Zen se ajusta con el valor guardado.');
  const amount=integer(body.amount,1,2000000000);
  tool='players_add_money';args={characterName:name,amount};title=`Dar ${amount.toLocaleString('es')} Zen a ${name} (en el juego)`;
 }else if(body.action==='level'){
  if(!live)throw new Error('Para cambiar Level de forma coherente con la experiencia, el personaje debe estar dentro del juego.');
  const level=integer(body.level,1,400);tool='players_set_level';args={characterName:name,level,master:false};title=`Cambiar el Level de ${name} a ${level}`;
 }else throw new Error('Accion no disponible.');
 const proof=itemProof??await captureCharacterOperation(name,call,state);
 const result=await call(tool,{...args,apply:false});
 if(body.action==='equipmentSockets')socketPreviewFields(result.change,body,{...state,identity:proof.identity,accountOnline:proof.management.accountOnline});
 const factoryProof=proof.management.online?{}:await captureItemFactoryProof(body.action,result,call);
 return rememberPreview({tool,args,title},result,session,{scope:'items',name,requestBody:body,identity:proof.identity,proof:{...proof.proof,...factoryProof,legacyLive:['players_give_item','players_teleport','players_set_level','players_add_money'].includes(tool)}});
}
await mkdir(new URL('../logs',import.meta.url),{recursive:true});
const server=Bun.serve({hostname:'127.0.0.1',port,idleTimeout:60,maxRequestBodySize:20000,async fetch(request){
 try{
  const url=new URL(request.url);
  if(!allowedHosts.includes(request.headers.get('host')??''))return json({error:'Host no permitido.'},403);
  if(url.pathname==='/api/guide'&&request.method==='GET'){
   try{return json(await readPlayerGuide());}
   catch{return json({error:'La guía no está disponible por el momento. Vuelve a consultar más tarde.'},503);}
  }
  if(url.pathname.startsWith('/api/')){
   const policy=mutationPolicy(request,{previewMode,port});if(!policy.allowed)return json({error:policy.error},policy.status);
   if(url.pathname==='/api/login'&&request.method==='POST'){
    const ip=server.requestIP(request)?.address??'local',attempt=failures.get(ip);if(attempt&&attempt.until>Date.now()&&attempt.count>=8)return json({error:'Espera un minuto antes de volver a intentar.'},429);
    // Count the attempt before any wait for OpenMU, so parallel guesses cannot share one slot; success clears it.
    failures.set(ip,{count:attempt&&attempt.until>Date.now()?attempt.count+1:1,until:Date.now()+60000});
    const body=(await request.json().catch(()=>null) as any)??{},username=String(body.username??''),password=String(body.password??'');
    const refuse=(error:string,status=401,code?:string)=>json({error,...(code?{code}:{})},status);
    const secondFactor=secondFactorFrom(body);
    if(!secondFactor&&body.code!==undefined&&body.code!==null&&body.code!=='')return refuse(openMuSignInMessage.twoFactorInvalid,401,'twoFactorInvalid');
    const browserCookies=request.headers.get('cookie');
    // Two ways in. The local key in state/local.json is the emergency access that works with OpenMU down.
    // Otherwise an OpenMU Administrator signs in with their own OpenMU user and password (and second factor),
    // and Studio opens both sessions at once. Studio does not store that password. Either way the Studio
    // session is bound to the OpenMU user OpenMU confirms, and ends when OpenMU stops accepting that user.
    const local=equal(username,config.AdminUser)&&equal(password,config.AdminPassword);
    let openMu:OpenMuSignIn,principal:StudioPrincipal|null=null,clearStale=false;
    if(local){
     if(previewMode)openMu={status:'unsupported',cookies:[]};
     else{
      // Keep an OpenMU session the browser already has only when OpenMU confirms it belongs to the configured
      // Administrator; a cookie OpenMU no longer accepts (e.g. after a restart) is replaced, not trusted.
      const existing=await checkOpenMuSession(browserCookies);
      if(existing.kind==='valid'&&sameLogin(existing.principal.loginName,config.AdminUser)){openMu={status:'connected',cookies:[]};principal=existing.principal;}
      else if(existing.kind==='unavailable'||existing.kind==='unsupported')openMu={status:existing.kind,cookies:[]};
      else{
       openMu=await localSignIn.signIn(username,password,secondFactor);
       if(openMu.status==='twoFactorCode'||openMu.status==='twoFactorInvalid')return refuse(openMuSignInMessage[openMu.status],401,openMu.status);
       if(openMu.status==='connected'){
        const checked=await checkOpenMuSession(cookieHeaderFrom(openMu.cookies));
        if(checked.kind==='valid'&&sameLogin(checked.principal.loginName,config.AdminUser))principal=checked.principal;
        else openMu={status:checked.kind==='unsupported'?'unsupported':'unavailable',cookies:[]};
       }
       clearStale=!principal&&hasAdminCookie(browserCookies);
      }
     }
    }else{
     if(previewMode||!username||!password)return refuse('Usuario o contraseña incorrectos.');
     openMu=await openMuPasswordSignIn(username,password,{secondFactor});
     if(openMu.status==='unavailable')return refuse(`OpenMU no responde en 127.0.0.1:${openMuPort}, así que no puede comprobar tu usuario. Entra con el acceso local de emergencia (state/local.json) para revisarlo desde Operación.`,503);
     if(openMu.status==='unsupported')return refuse('Usuario o contraseña incorrectos. Esta versión de OpenMU no permite entrar con su usuario Administrator: usa el acceso local de Studio.');
     if(openMu.status==='twoFactorCode'||openMu.status==='twoFactorInvalid')return refuse(openMuSignInMessage[openMu.status],401,openMu.status);
     if(openMu.status!=='connected')return refuse(openMu.status==='mismatch'?'Usuario o contraseña incorrectos. Usa tu usuario Administrator de OpenMU.':openMuSignInMessage[openMu.status],openMu.status==='mismatch'?401:403,openMu.status==='twoFactorSetup'?'twoFactorSetup':undefined);
     const checked=await checkOpenMuSession(cookieHeaderFrom(openMu.cookies));
     if(checked.kind!=='valid'||!sameLogin(checked.principal.loginName,username))
      return refuse(checked.kind==='unsupported'?'Esta versión de OpenMU no permite comprobar la sesión de Studio. Actualiza OpenMU con el parche de Studio o usa el acceso local.':'OpenMU no confirmó tu sesión. Vuelve a intentarlo.',503,checked.kind==='unsupported'?'openMuOutdated':'openMuUnavailable');
     principal=checked.principal;
    }
    failures.delete(ip);const id=sessions.create(local?config.AdminUser:principal!.loginName,{via:local?'local':'openmu',principal});
    const loginHeaders=new Headers(headers);loginHeaders.append('Set-Cookie',`${cookieName}=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS*3600}`);
    if(openMu.cookies.length)for(const cookie of [...openMu.cookies,...staleChunkCookies(browserCookies,openMu.cookies)])loginHeaders.append('Set-Cookie',cookie);
    else if(clearStale)for(const cookie of clearAdminCookies(browserCookies))loginHeaders.append('Set-Cookie',cookie);
    return Response.json({ok:true,openMu:openMu.status,via:local?'local':'openmu'},{status:200,headers:loginHeaders});
   }
   const session=request.headers.get('cookie')?.match(cookiePattern)?.[1]??'',current=sessions.get(session);
   if(!current)return json({error:'Inicia sesion para administrar tu MU.'},401);
   // OpenMU confirms the Administrator behind this session before every write and at least once a minute for reads.
   if(!previewMode&&!['/api/logout','/api/openmu-sign-in','/api/session','/api/openmu-status'].includes(url.pathname)){
    const decision=await studioSessionDecision(session,current,request,url);
    if(!decision.ok)return Response.json({error:decision.error,code:decision.code},{status:decision.status,headers:decision.revoke?endedSessionHeaders(request):headers});
   }
   if(previewMode&&request.method!=='GET'&&previewBlockedWrites.includes(url.pathname))return json({error:'Esta versión de prueba permite consultar. Los cambios se hacen en el panel principal.'},403);
   {const exported=await backupExporter.handle(request,url,{session,user:current.user,preview:previewMode});if(exported)return exported;}
   {const launched=await openMuLauncher.handle(request,url,{session,user:current.user,preview:previewMode});if(launched)return launched;}
   if(url.pathname==='/api/logout'&&request.method==='POST'){sessions.delete(session);const logoutHeaders=new Headers(headers);logoutHeaders.append('Set-Cookie',cookieName+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0');for(const cookie of previewMode?[]:clearAdminCookies(request.headers.get('cookie')))logoutHeaders.append('Set-Cookie',cookie);return Response.json({ok:true},{status:200,headers:logoutHeaders});}
   if(url.pathname==='/api/openmu-sign-in'&&request.method==='POST'){
    const ip=server.requestIP(request)?.address??'local',attempt=failures.get(ip);if(attempt&&attempt.until>Date.now()&&attempt.count>=8)return json({error:'Espera un minuto antes de volver a intentar.'},429);
    const count=()=>failures.set(ip,{count:attempt&&attempt.until>Date.now()?attempt.count+1:1,until:Date.now()+60000});
    const body=(await request.json().catch(()=>null) as any)??{},secondFactor=secondFactorFrom(body);
    if(!secondFactor&&body.code!==undefined&&body.code!==null&&body.code!==''){count();return json({error:openMuSignInMessage.twoFactorInvalid,status:'twoFactorInvalid'},401);}
    const result=await openMuPasswordSignIn(String(body.username??''),String(body.password??''),{secondFactor});
    if(result.status==='mismatch'||result.status==='twoFactorInvalid')count();
    if(result.status!=='connected')return json({error:openMuSignInMessage[result.status],status:result.status},['mismatch','twoFactorCode','twoFactorInvalid'].includes(result.status)?401:result.status==='unavailable'?503:409);
    // The new OpenMU session must belong to the Administrator of this Studio session, with the same security stamp.
    const checked=previewMode?null:await checkOpenMuSession(cookieHeaderFrom(result.cookies));
    if(checked&&checked.kind!=='valid')return json({error:checked.kind==='unsupported'?'Esta versión de OpenMU no permite comprobar la sesión de Studio. Actualiza OpenMU con el parche de Studio.':'OpenMU no confirmó la sesión. Vuelve a intentarlo.',status:'unavailable'},503);
    if(checked?.kind==='valid'&&!principalMatches(current,checked.principal)){
     if(current.principal?.userId===checked.principal.userId){
      // Same user, new security stamp: OpenMU changed its password, role or second factor, so this Studio session ends.
      sessions.delete(session);
      return Response.json({error:'Tu usuario de OpenMU cambió (contraseña, rol o doble factor). Vuelve a entrar en Studio.',code:'sessionEnded'},{status:401,headers:endedSessionHeaders(request)});
     }
     return json({error:'Ese usuario de OpenMU no es el de esta sesión de Studio. Conecta '+(current.principal?.loginName??current.user)+' o cierra la sesión de Studio.',status:'otherUser'},409);
    }
    if(checked?.kind==='valid')sessions.confirm(session,checked.principal);
    const signInHeaders=new Headers(headers);for(const cookie of [...result.cookies,...staleChunkCookies(request.headers.get('cookie'),result.cookies)])signInHeaders.append('Set-Cookie',cookie);return Response.json({ok:true,openMu:'connected'},{status:200,headers:signInHeaders});
   }
   sweepBansWithAdministrator(request);
   // One cheap read tells every page whether the OpenMU Administrator session is open, so Studio can ask once.
   if(url.pathname==='/api/openmu-status'&&request.method==='GET'){
    if(previewMode)return json({connected:null});
    if(!hasAdminCookie(request.headers.get('cookie')))return json({connected:false});
    try{await studioAccountRead(request,'channels',new URLSearchParams());return json({connected:true});}
    catch(error){return json({connected:error instanceof WorldAccessError&&error.status===428?false:null});}
   }
   if(url.pathname==='/api/session')return json({user:current.user,expiresAt:current.expires,ownerId,preview:previewMode,serverName,openMuPort});
   {const adminsResponse=await handleStudioAdmins(request,url,{json,onApplied:(path,result)=>{
    // OpenMU ended that user's sessions; end the Studio ones at once instead of at the next check.
    if(path==='users/change'&&['create','unlock','enable'].includes(result.action))return null;
    const localPasswordStale=(path==='me/password'||result.action==='password')&&sameLogin(String(result.loginName??''),config.AdminUser);
    if(localPasswordStale)localSignIn.markStale();
    const ended=sessions.revokeUser({userId:result.userId,loginName:result.loginName});
    return {studioSessionsEnded:ended,...(localPasswordStale?{localPasswordStale:true}:{})};
   }});if(adminsResponse)return adminsResponse;}
   {const ledgerResponse=await handleCompensationLedger(request,url,{ledger:compensationLedger,json,previewMode,requireAdmin:async()=>{worldAccess(await createWorldBridge(request).invoke('world_access'));}});if(ledgerResponse)return ledgerResponse;}
   {const pluginsResponse=await handleStudioPlugins(request,url,{json,previewMode,assertClear:async()=>{await operationJournal.transaction(async tx=>tx.assertClear());await accountDispatches.assertClear();},serialize:run=>operationJournal.transaction(async tx=>{tx.assertClear();await accountDispatches.assertClear();return run();}),record:entry=>banLog(entry)});if(pluginsResponse)return pluginsResponse;}
   {const adminResponse=await handleStudioAccountAdmin(request,url,{json,previewMode,serialize:(command,dispatch)=>operationJournal.transaction(async tx=>{tx.assertClear();await accountDispatches.assertClear();return command.apply?accountDispatches.run(command.operationId,dispatch):dispatch();})});if(adminResponse)return adminResponse;}
   {const servicesResponse=await handleStudioServices(request,url,{json,previewMode,serialize:(command,dispatch)=>operationJournal.transaction(async tx=>{tx.assertClear();await accountDispatches.assertClear();return command.apply?accountDispatches.run(command.operationId,dispatch):dispatch();})});if(servicesResponse)return servicesResponse;}
   if(url.pathname.startsWith('/api/operations/')){
    const operationPath=url.pathname.slice('/api/operations/'.length);
    if(operationPath==='recovery'||operationPath.startsWith('recovery/'))return await handleRecovery(request,{session,ownerId,readOnly:previewMode,json,readAccess:async()=>{
     const bridge=createWorldBridge(request),access=worldAccess(await bridge.invoke('world_access'));
     return {...access,cookieKey:bridge.cookieKey};
    }});
    if(operationPath.startsWith('manual/'))return await handleManualResolution(request,{journal:operationJournal,reviews:manualReviews,session,ownerId,json,readOnly:previewMode,readContext:receipt=>manualContext(receipt,request),readAccess:async()=>{const bridge=createWorldBridge(request),access=await bridge.invoke('world_access');return {...access,cookieKey:bridge.cookieKey} as any;}});
    if(operationPath==='history'||operationPath==='maintenance'||operationPath.startsWith('maintenance/'))return await handleJournalMaintenance(request,{journal:operationJournal,reviews:maintenanceReviews,session,ownerId,json,closeExpiredPreviews,readAccess:async()=>{const bridge=createWorldBridge(request),access=await bridge.invoke('world_access');return {...access,cookieKey:bridge.cookieKey} as any;}});
    if(request.method==='GET'&&operationPath==='pending'){
     if(url.search)throw new Error('La consulta de operaciones no admite filtros.');
     return await operationJournal.transaction(async tx=>{const result=tx.pending(ownerId);for(const receipt of result.items)await authorizeOperation(receipt,request);return json({schemaVersion:1,ownerId,items:result.items.map(publicOperation),blockedByOtherOwner:result.blockedByOtherOwner});});
    }
    if(request.method==='GET'&&operationPath==='status'){
     const id=url.searchParams.get('id');if(url.searchParams.size!==1||!operationId(id))throw new Error('Selecciona la operación exacta.');
     return await operationJournal.transaction(async tx=>{const receipt=tx.get(id,ownerId);if(!receipt)return json({error:'No se encontró un registro verificable para esta operación. No repitas el cambio.'},404);await authorizeOperation(receipt,request);return json({schemaVersion:1,ownerId,operation:publicOperation(receipt)});});
    }
    if(request.method==='POST'&&operationPath==='cancel-preview'){
     const body=await request.json() as any;
     if(url.search||!body||Object.keys(body).length!==1||!operationId(body.id))throw new Error('Selecciona solamente la revisión exacta.');
     return await operationJournal.transaction(async tx=>{
      const preview=pending.get(body.id);
      if(preview?.session===session){
       const receipt=tx.get(body.id,ownerId);
       if(receipt?.status==='prepared'&&!receipt.resolution)await tx.transition(body.id,'prepared','not_submitted');
       pending.delete(body.id);
      }
      return json({ok:true});
     });
    }
    if(request.method==='POST'&&operationPath==='reconcile'){
     const body=await request.json() as any;if(!body||Object.keys(body).length!==1||!operationId(body.id))throw new Error('Selecciona solamente la operación exacta.');
     return await operationJournal.transaction(async tx=>{
      let receipt=tx.get(body.id,ownerId);if(!receipt)return json({error:'Falta el registro durable original. No se declara que el cambio no se envió.'},404);
      const invoke=await authorizeOperation(receipt,request);
      if(receipt.status==='prepared'&&!receipt.resolution){
       const active=pending.get(receipt.id);
       if(active&&active.session!==session&&active.expires>Date.now())throw new WorldAccessError('Esta revisión sigue abierta en otra sesión de Studio.',409);
       receipt=await tx.transition(receipt.id,'prepared','not_submitted');
       pending.delete(receipt.id);
      }
      else if(receipt.status==='applied'){const resolution=await verifyOperationSaved(receipt,call,invoke);receipt=await tx.transition(receipt.id,'resolved',resolution);}
      const value=publicOperation(receipt);if(['dispatched','uncertain'].includes(receipt.status))value.guidance='No hay un recibo de éxito durable. Aunque los valores coincidan, hace falta revisión manual antes de repetir.';
      return json({schemaVersion:1,ownerId,operation:value});
     });
    }
    return json({error:'Ruta de recuperación no disponible.'},404);
   }
   if(url.pathname==='/api/studio-accounts/status'&&request.method==='POST'){
    return await operationJournal.transaction(async()=>{
     const status=await accountDispatches.status(request,fetch,true);
     // A change whose answer was lost: once Audit History settles that exact operation, finish what the answer would have done.
     if(!status.pending&&status.operationId){
      if(status.outcome==='Succeeded'){banReasons.commit(status.operationId);await temporaryBans.confirm(status.operationId);}
      else{banReasons.discard(status.operationId);await temporaryBans.drop({operationId:status.operationId});}
     }
     return json(status);
    });
   }
   if((url.pathname==='/api/studio-accounts/dispatch/preview'||url.pathname==='/api/studio-accounts/dispatch/clear')&&request.method==='POST'){
    if(url.search)throw new WorldAccessError('El marcador no admite parámetros.',400);
    return await operationJournal.transaction(()=>handleDispatchMarker(request,{marker:accountDispatches,reviews:markerReviews,session,json,readAccess:async()=>{const bridge=createWorldBridge(request),access=await bridge.invoke('world_access');administratorKind({...access,cookieKey:bridge.cookieKey} as any);return {principalId:String(access.principalId),cookieKey:bridge.cookieKey};}}));
   }
   if(url.pathname==='/api/studio-accounts/close-pending'&&request.method==='POST'){
    if(url.search)throw new WorldAccessError('El cierre no admite parámetros.',400);
    // No game data changes here: OpenMU only records the Administrator's decision on its own stale audit entry.
    const body=await request.json();
    return await operationJournal.transaction(async()=>json(await studioClosePending(request,body)));
   }
   const channelAction=url.pathname.startsWith('/api/studio-accounts/')?url.pathname.slice('/api/studio-accounts/'.length):'';
   if(request.method==='POST'&&channelActions.includes(channelAction)){
    const body=await request.json();
    const command=channelAction==='announce'?channelAnnouncement(body):channelRestart(body);
    const dispatch=channelAction==='announce'?studioChannelAnnouncement
     :channelAction==='restart'?studioChannelRestart
     :channelAction==='reload'?studioChannelReload
     :channelAction==='reload-configuration'?studioChannelReloadConfiguration
     :channelAction==='start'?studioChannelStart:studioChannelStop;
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     if(command.apply)return json(await accountDispatches.run(command.operationId,()=>dispatch(request,command)));
     return json(await dispatch(request,command));
    });
   }
   if(url.pathname==='/api/studio-accounts/change'&&request.method==='POST'){
    const command=accountChange(await request.json());
    const temporary=command.action==='state'&&command.targetState==='TemporarilyBanned';
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     if(command.apply){
      const reviewed=reviewedBanHours.get(command.operationId);
      if(temporary&&reviewed?.hours!==command.banHours)throw new WorldAccessError('La duración no coincide con la revisión. Cierra y vuelve a revisar el bloqueo.',409);
      // The end time is stored before OpenMU applies the ban, so Studio can always lift it later.
      if(temporary)await temporaryBans.reserve({loginName:command.loginName,accountId:command.accountId!,operationId:command.operationId,hours:command.banHours!,until:reviewed?.until});
      let result:any;
      // The note waits next to the dispatch marker: if OpenMU's answer is lost, "Comprobar resultado" still saves it.
      if(command.action==='state')banReasons.stage(command.operationId,command.accountId!,command.targetState==='Normal'?null:command.reason??null,current.user,command.targetState!);
      try{result=await accountDispatches.run(command.operationId,()=>studioAccountChange(request,command));}
      catch(error){
       if(error instanceof WorldAccessError&&[400,409,428].includes(error.status)){banReasons.discard(command.operationId);if(temporary)await temporaryBans.drop({operationId:command.operationId});}
       throw error;
      }
      reviewedBanHours.delete(command.operationId);
      if(temporary){await temporaryBans.confirm(command.operationId);result={...result,until:(await temporaryBans.forAccount(command.accountId))?.until??null};}
      else if(command.action==='state'&&command.targetState==='Normal')await temporaryBans.drop({accountId:command.accountId!});
      if(command.action==='state')banReasons.commit(command.operationId);
      return json(result);
     }
     const status=await accountDispatches.status(request);
     if(status.pending)throw new WorldAccessError('Hay una acción de cuenta pendiente. Comprueba Audit History antes de repetir.',409);
     const review=await studioAccountChange(request,command);
     if(temporary){
      if(reviewedBanHours.size>=50)reviewedBanHours.delete(reviewedBanHours.keys().next().value!);
      const until=new Date(Date.now()+command.banHours!*3600_000).toISOString();
      reviewedBanHours.set(command.operationId,{hours:command.banHours!,until});
      return json({...review,banHours:command.banHours,until});
     }
     return json(review);
    });
   }
   if(url.pathname==='/api/world/events/schedule'){
    const bridge=createWorldBridge(request);
    if(request.method==='GET'){
     const scope=readEventScheduleRequest(url.searchParams);
     return json(verifyEventSchedule(await bridge.invoke('events_schedule_read',scope),scope));
    }
    if(request.method==='POST'){
     const command=eventScheduleRequest(await request.json());
     return await operationJournal.transaction(async tx=>{
      tx.assertClear();await accountDispatches.assertClear();
      const dispatch=async()=>{
       const result=await bridge.invoke('events_schedule_edit',command);
       try{return verifyEventScheduleChange(result,command);}
       catch{throw new WorldAccessError('OpenMU no confirmó el recibo del horario. Comprueba Auditoría antes de repetir.',503);}
      };
      return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
     });
    }
    return json({error:'Método no disponible para editar el horario.'},405);
   }
   if(url.pathname==='/api/studio-community/notice'&&request.method==='POST'){
    if(url.search)throw new Error('La revisión del aviso requiere una ruta exacta.');
    const command=guildNoticeCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     const dispatch=()=>studioCommunityNotice(request,command);
     return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
    });
   }
   if(url.pathname==='/api/studio-community/rank'&&request.method==='POST'){
    if(url.search)throw new Error('La revisión del cargo requiere una ruta exacta.');
    const command=guildRankCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     const dispatch=()=>studioCommunityRank(request,command);
     return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
    });
   }
   if(url.pathname==='/api/studio-community/leadership'&&request.method==='POST'){
    if(previewMode)return json({error:'Esta versión de prueba permite consultar la Guild.'},403);
    if(url.search)throw new Error('La transferencia de Guild Master requiere una ruta exacta.');
    const command=guildLeadershipCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     const dispatch=()=>studioCommunityLeadership(request,command);
     return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
    });
   }
   if(url.pathname==='/api/studio-community/membership'&&request.method==='POST'){
    if(previewMode)return json({error:'Esta versión de prueba permite consultar la Guild.'},403);
    if(url.search)throw new Error('La revisión de la Guild requiere una ruta exacta.');
    const command=guildMembershipCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     const dispatch=()=>studioCommunityMembership(request,command);
     return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
    });
   }
   if(url.pathname==='/api/studio-definitions/recipe'&&request.method==='POST'){
    const command=recipeSettingsCommand(await request.json());
    const bridge=createWorldBridge(request);
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     const dispatch=()=>editRecipeSettings(command,bridge.invoke);
     return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
    });
   }
   if(url.pathname==='/api/studio-cash-shop/edit'&&request.method==='POST'){
    const command=cashShopEditCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     if(command.apply)return json(await accountDispatches.run(command.operationId,()=>studioCashShopEdit(request,command)));
     return json(await studioCashShopEdit(request,command));
    });
   }
   if(url.pathname==='/api/studio-cash-shop/product'&&request.method==='POST'){
    if(previewMode)return json({error:'La vista previa de Studio no cambia Cash Shop.'},403);
    if(url.search)throw new Error('La revisión del producto requiere una ruta exacta.');
    const command=cashShopProductCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     const dispatch=()=>studioCashShopProduct(request,command);
     return json(command.apply?await accountDispatches.run(command.operationId,dispatch):await dispatch());
    });
   }
   if(url.pathname==='/api/studio-cash-shop/coins'&&request.method==='POST'){
    const command=cashShopCoinCommand(await request.json());
    return await operationJournal.transaction(async tx=>{
     tx.assertClear();
     await accountDispatches.assertClear();
     if(command.apply)return json(await accountDispatches.run(command.operationId,()=>studioCashShopCoins(request,command)));
     return json(await studioCashShopCoins(request,command));
    });
   }
   if(url.pathname==='/api/census/refresh'&&request.method==='POST'){
    if(previewMode)return json({error:'La vista previa de Studio no lanza censos.'},403);
    if(!censusRun&&census&&Date.now()-(Date.parse(census.at)+(census.durationMs??0))<60_000)return json({...censusStatus(),error:'El censo se actualizó hace menos de un minuto.'},429);
    void refreshCensus().catch(()=>{});return json(censusStatus(),202);
   }
   if(request.method==='GET'){
    if(url.pathname.startsWith('/api/studio-community/'))return json(await studioCommunityRead(request,url.pathname.slice('/api/studio-community/'.length),url.searchParams));
    if(url.pathname==='/api/studio-definitions')return json(await readDefinitions(url.searchParams,createWorldBridge(request).invoke));
    if(url.pathname==='/api/studio-cash-shop/edit')return json(await studioCashShopEdit(request,url.searchParams));
    if(url.pathname==='/api/studio-cash-shop/catalog'||url.pathname==='/api/studio-cash-shop/balances')return json(await studioCashShopRead(request,url.pathname.endsWith('/catalog')?'catalog':'balances',url.searchParams));
    {const logs=await handleStudioLogs(request,url,{json});if(logs)return logs;}
    if(url.pathname==='/api/studio-accounts/audit/detail')return json(await studioAuditDetail(request,url.searchParams));
    if(url.pathname==='/api/studio-accounts/channels'||url.pathname==='/api/studio-accounts/connected-sessions')return json(await studioAccountRead(request,url.pathname.endsWith('/channels')?'channels':'connected-sessions',url.searchParams));
    if(url.pathname==='/api/studio-accounts/offline-sessions'||url.pathname==='/api/studio-accounts/audit')return json(await studioAccountRead(request,url.pathname.endsWith('/audit')?'audit':'offline-sessions',url.searchParams));
    if(url.pathname==='/api/search')return json(await globalSearch(url.searchParams.get('q'),call,async()=>(await catalog()).items));
    if(url.pathname==='/api/accounts'){
     const state=url.searchParams.get('state');
     if(state!==null&&!['Normal','Banned','TemporarilyBanned'].includes(state))return json({error:'Estado no permitido.'},400);
     const readStartedAt=new Date();
     const page=await call('accounts_search',{text:(url.searchParams.get('q')??'').slice(0,60),offset:integer(Number(url.searchParams.get('offset')??0),0,100000),limit:20,...(state?{state}:{})});
     // An account seen as Normal has no ban any more: a note saved earlier must not show on a later ban made in OpenMU.
     for(const row of Array.isArray(page?.items)?page.items:[])if(row?.state==='Normal'&&typeof row.id==='string')banReasons.deleteBefore(row.id,readStartedAt);
     return json(page);
    }
    if(url.pathname==='/api/castle-siege'&&request.method==='GET'){
     // Read-only: changes stay in OpenMU's own Castle Siege page.
     try{return json(await callWithStatus('castle_siege_get',{serverId:0}));}
     catch(error){return json({error:cleanError(error),needsPermission:/castle_siege_get|not allowed|forbidden|denied|403/i.test(String((error as Error)?.message??error))},502);}
    }
    if(url.pathname==='/api/move-maps'&&request.method==='GET'){
     // Only maps a character can really be moved to: event maps and maps whose safe zone is another map are left out.
     // If the home-map query fails, still return the catalog (home unknown): online characters can go to any map; offline moves need the answer.
     const homes=await loadHomeMaps().catch(()=>null);
     return json({maps:(await catalog()).maps.map((map:any)=>({...map,home:homes?homes.has(map.id):null,event:EVENT_MAP_NUMBERS.has(map.number)})),homesKnown:homes!==null});
    }
    if(url.pathname==='/api/census'&&request.method==='GET')return json(censusStatus());
    if(url.pathname==='/api/census/item'&&request.method==='GET'){
     const id=url.searchParams.get('id')??'';
     if(!/^[0-9a-fA-F-]{36}$/.test(id))return json({error:'Elige un Item del catálogo.'},400);
     if(!census)return json({...censusStatus(),error:'Todavía no hay censo. Pulsa Actualizar censo.'},409);
     // One recheck per Item and census: repeated searches must not spend the shared request budget.
     const key=census.at+'|'+id.toLowerCase();
     if(!holderChecks.has(key)){if(holderChecks.size>=200)holderChecks.clear();holderChecks.set(key,recheckSameId(itemHolders(census,id.toLowerCase()),call).catch(error=>{holderChecks.delete(key);throw error;}));}
     return json(await holderChecks.get(key));
    }
    if(url.pathname==='/api/economy'&&request.method==='GET')return json({status:censusStatus(),samples:await economyHistory.read()});
    if(url.pathname==='/api/online-history')return json(await onlineHistory.read(Number(url.searchParams.get('hours')??24)));
    if(url.pathname==='/api/temporary-bans')return json({items:(await temporaryBans.list()).map(publicBan)});
    if(url.pathname==='/api/account'){
     const readStartedAt=new Date();
     const account=await call('accounts_get',{loginName:safeName(url.searchParams.get('name'))});
     const ban=account?.state==='TemporarilyBanned'?await temporaryBans.forAccount(account.id).catch(()=>null):null;
     const note=(account?.state==='TemporarilyBanned'||account?.state==='Banned')&&typeof account.id==='string'?banReasons.get(account.id):null;
     // A temporary ban shows only the note written for that very ban; any other state change seen later clears the note.
     const reason=noteForAccount(note,account?.state,ban);
     if(account?.state==='Normal'&&typeof account.id==='string')banReasons.deleteBefore(account.id,readStartedAt);
     return json(account&&typeof account==='object'?{...account,...(ban?{temporaryBan:{until:ban.until,lastError:ban.lastError??null}}:{}),...(reason?{banReason:reason}:{})}:account);
    }
    if(url.pathname==='/api/character-management')return json(await readCharacterManagement(safeName(url.searchParams.get('name')),call,{skillOffset:integer(Number(url.searchParams.get('skillOffset')??0),0,100000),questOffset:integer(Number(url.searchParams.get('questOffset')??0),0,100000)}));
    if(url.pathname.startsWith('/api/world/')){
     const section=url.pathname.slice('/api/world/'.length);
     if(['shops/layout','shops/catalog','shops/capabilities'].includes(section)){
      const bridge=createWorldBridge(request);return json(await readShop(section,url.searchParams,bridge.invoke));
     }
     if(!['access','rates','drops','drops/explain','drops/conditions','drops/impact','drops/shared-conditions','drops/monster-level','drops/consumer-chance','spawns','spawns/terrain','gates','warps','monsters','events','shops','catalog','kundun','kundun/catalog','boxes/rewards','boxes/catalog','state','game-data-lists/warps','game-data-lists/exit-gates'].includes(section)&&!/^game-data\/[a-z-]{1,20}$/.test(section))return json({error:'Área de configuración no disponible.'},404);
     const bridge=createWorldBridge(request);return json(await readWorld(section,url.searchParams,bridge.invoke));
    }
    if(url.pathname==='/api/character')return json(await character(safeName(url.searchParams.get('name'))));
    if(url.pathname==='/api/online')return json(await call('players_list',{limit:100}));
    if(url.pathname==='/api/catalog')return json(await catalog());
    if(url.pathname==='/api/item-capabilities')return json(await call('characters_get',itemCapabilityRequest(url.searchParams)));
    if(url.pathname==='/api/world-profile')return json(await worldProfile());
    if(url.pathname==='/api/maintenance')return json(await maintenance());
    if(url.pathname==='/api/studio-maintenance')return json(await studioMaintenance(request,url.searchParams));
    if(url.pathname==='/api/game-rules')return json(await createWorldBridge(request).invoke('game_rules_read'));
    if(url.pathname==='/api/character-reset')return json(await readCharacterReset(url.searchParams,createWorldBridge(request).invoke));
    if(url.pathname==='/api/atlas')return json(await atlas());
    if(url.pathname==='/api/activity/system')return json({items:await readSystemActivity(logFile)});
    if(url.pathname==='/api/history'){let entries=[];try{entries=(await readFile(logFile,'utf8')).trim().split('\n').filter(Boolean).slice(-60).map(l=>JSON.parse(l)).reverse();}catch{}return json({items:entries});}
   }
   if(url.pathname==='/api/preview'&&request.method==='POST')return json(await preview(await request.json(),session,request));
   if(url.pathname==='/api/apply'&&request.method==='POST'){
    const body=await request.json() as any,id=body?.id;
    if(!operationId(id))return json({error:'La operación no tiene una identidad válida.',notSent:true},400);
    if(busy)return json({error:'Hay un cambio en curso. Espera a que termine.',notSent:true},409);
    busy=true;let sent=false;
    try{return await operationJournal.transaction(async tx=>{
     tx.assertClear();const p=pending.get(id),receipt=tx.get(id,ownerId);
     // A consumed receipt may already have been sent: only a missing or expired review is reported as not sent.
     if(receipt&&(receipt.status!=='prepared'||receipt.resolution)){sent=true;throw new Error('Esta revisión ya se usó. Revisa el resultado en Historial antes de preparar otra.');}
     if(!p||p.session!==session||p.expires<=Date.now()||!receipt)throw new Error('La vista previa venció o ya se consumió. Revisa el resultado antes de preparar otra.');
     await accountDispatches.assertClear();
     pending.delete(id);
     let bridge:any=null;
     try{if(p.scope==='world'||['itemRemove','itemBatch'].includes(p.requestBody?.action)||(p.requestBody?.action&&advancedCharacterAction(p.requestBody.action))){
      bridge=createWorldBridge(request);if(bridge.cookieKey!==p.cookieKey)throw new WorldAccessError('El acceso administrativo cambió. Prepara una nueva revisión.',428);
      const access=worldAccess(await bridge.invoke('world_access'));if(access.principalId!==p.principalId||access.configurationId!==p.configurationId)throw new WorldAccessError('El administrador o la configuración cambió. Prepara una nueva revisión.',409);
     }
     await verifyPreparedOperationSource(receipt,call,bridge?.invoke);
     }catch(error){await tx.transition(id,'prepared','not_submitted');throw error;}
     await tx.transition(id,'dispatched');sent=true;
     try{
      await appendHistory(p,id,'iniciado');
      const result=bridge?await bridge.invoke(p.tool,{...p.args,apply:true,confirmationToken:p.result.confirmationToken}):await call(p.tool,{...p.args,apply:true,confirmationToken:p.result.confirmationToken});
      if(result?.status!=='applied')throw new Error('OpenMU no devolvió un recibo de éxito verificable. Comprueba el resultado antes de repetir.');
      if(p.scope==='world'){if(p.shopBinding)verifyShopApplied(result,p.shopBinding);else verifyWorldApplied(result,p.result,p.args);}else {
       const action=p.requestBody?.action;
       const exactAction=['itemRemove','itemBatch'].includes(action)?action:action&&advancedCharacterAction(action)?p.args.action:null;
       if(exactAction&&(result.configurationId!==p.configurationId||result.action!==exactAction||result.targetId!==p.target||result.restartRequired!==false))throw new Error('El recibo de OpenMU no coincide con el cambio confirmado.');
       if(action==='itemBatch'&&Object.hasOwn(result,'confirmationToken'))throw new Error('OpenMU no confirmó el lote con un recibo válido. Consulta el Historial.');
       verifySuccessfulCharacterReceipt(result,p.result);
      }
      await tx.transition(id,'applied');await appendHistory(p,id,'aplicado');
      // A fresh state read may lag or be unavailable; keep its successful receipt
      // pending rather than retrying the game operation.
      let completed=tx.get(id,ownerId)!;
      try{const resolution=await verifyOperationSaved(completed,call,bridge?.invoke);completed=await tx.transition(id,'resolved',resolution);}catch{}
      // saved:false: the game server applied the live change but could not save it yet (its next save of the player does).
      return json({ok:true,title:p.title,result,operation:publicOperation(completed),...(result?.saved===false?{notSaved:true}:{})});
     }catch(error){if(tx.get(id,ownerId)?.status==='dispatched')await tx.transition(id,'uncertain');try{await appendHistory(p,id,'revisar',cleanError(error));}catch{};throw error;}
    });}
    // Tell the page when nothing reached OpenMU, so a batch can keep that character for a later try.
    catch(error){if(sent)throw error;return json({error:error instanceof WorldAccessError?error.message:cleanError(error),notSent:true},error instanceof WorldAccessError?error.status:400);}
    finally{busy=false;}
   }
   return json({error:'Ruta no disponible.'},404);
  }
  if(['/studio/studio-sidebar.js','/studio/item-categories.js','/studio/maintenance-details.js','/studio/backup-model.js'].includes(url.pathname)){
   return new Response(Bun.file(new URL('./public'+url.pathname,import.meta.url)),{headers});
  }
  const progressPaths:Record<string,string>={
   '/studio/character-quests.js':'studio/character-quests.js',
   '/studio/character-reset-panel.js':'studio/character-reset-panel.js',
  };
  if(Object.hasOwn(progressPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+progressPaths[url.pathname],import.meta.url)),{headers});
  const recoveryPaths:Record<string,string>={
   '/studio/recovery':'studio/recovery.html','/studio/recovery/':'studio/recovery.html',
   '/studio/recovery-app.js':'studio/recovery-app.js','/studio/recovery.css':'studio/recovery.css'
  };
  if(Object.hasOwn(recoveryPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+recoveryPaths[url.pathname],import.meta.url)),{headers});
  const catalogPaths:Record<string,string>={
   '/studio/community':'studio/community.html','/studio/community/':'studio/community.html',
   '/studio/home':'studio/home.html','/studio/home/':'studio/home.html','/studio/home-app.js':'studio/home-app.js','/studio/home-model.js':'studio/home-model.js','/studio/home.css':'studio/home.css','/studio/option-labels.js':'studio/option-labels.js','/studio/activity':'studio/activity.html','/studio/activity/':'studio/activity.html','/studio/activity-app.js':'studio/activity-app.js','/studio/activity-model.js':'studio/activity-model.js','/studio/compensation':'studio/compensation.html','/studio/compensation/':'studio/compensation.html','/studio/compensation-app.js':'studio/compensation-app.js','/studio/compensation-model.js':'studio/compensation-model.js','/studio/economy':'studio/economy.html','/studio/economy/':'studio/economy.html','/studio/economy-app.js':'studio/economy-app.js','/studio/economy-model.js':'studio/economy-model.js','/studio/castle-siege':'studio/castle-siege.html','/studio/castle-siege/':'studio/castle-siege.html','/studio/castle-siege-app.js':'studio/castle-siege-app.js','/studio/castle-siege-model.js':'studio/castle-siege-model.js','/studio/openmu-tasks.js':'studio/openmu-tasks.js','/studio/rules':'studio/rules.html','/studio/rules/':'studio/rules.html','/studio/rules-app.js':'studio/rules-app.js','/studio/rules-model.js':'studio/rules-model.js',
   '/studio/game-data':'studio/game-data.html','/studio/game-data/':'studio/game-data.html','/studio/game-data-app.js':'studio/game-data-app.js','/studio/game-data-model.js':'studio/game-data-model.js','/studio/game-data-view.js':'studio/game-data-view.js','/studio/game-data.css':'studio/game-data.css',
   '/studio/community-app.js':'studio/community-app.js','/studio/community-model.js':'studio/community-model.js','/studio/community.css':'studio/community.css',
   '/studio/guild-notice-model.js':'studio/guild-notice-model.js','/studio/guild-notice-editor.js':'studio/guild-notice-editor.js',
   '/studio/guild-rank-model.js':'studio/guild-rank-model.js','/studio/guild-rank-editor.js':'studio/guild-rank-editor.js','/studio/guild-membership-model.js':'studio/guild-membership-model.js','/studio/guild-membership-editor.js':'studio/guild-membership-editor.js',
   '/studio/guild-leadership-model.js':'studio/guild-leadership-model.js','/studio/guild-leadership-editor.js':'studio/guild-leadership-editor.js',
   '/studio/ancient-set-overview.js':'studio/ancient-set-overview.js',
   '/studio/definitions':'studio/definitions.html','/studio/definitions/':'studio/definitions.html',
   '/studio/definitions-app.js':'studio/definitions-app.js','/studio/definitions-model.js':'studio/definitions-model.js','/studio/definitions.css':'studio/definitions.css',
   '/studio/recipe-settings-model.js':'studio/recipe-settings-model.js','/studio/recipe-settings-editor.js':'studio/recipe-settings-editor.js',
   '/studio/recipe-attempt-planner.js':'studio/recipe-attempt-planner.js',
  };
  if(Object.hasOwn(catalogPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+catalogPaths[url.pathname],import.meta.url)),{headers});
  const cashShopPaths:Record<string,string>={'/studio/cash-shop':'studio/cash-shop.html','/studio/cash-shop/':'studio/cash-shop.html','/studio/cash-shop-app.js':'studio/cash-shop-app.js','/studio/cash-shop-editor.js':'studio/cash-shop-editor.js','/studio/cash-shop-coins-model.js':'studio/cash-shop-coins-model.js','/studio/cash-shop-product-model.js':'studio/cash-shop-product-model.js','/studio/cash-shop-product-editor.js':'studio/cash-shop-product-editor.js','/studio/cash-shop.css':'studio/cash-shop.css'};
  if(Object.hasOwn(cashShopPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+cashShopPaths[url.pathname],import.meta.url)),{headers});
  const pluginsPaths:Record<string,string>={'/studio/plugins':'studio/plugins.html','/studio/plugins/':'studio/plugins.html','/studio/plugins-app.js':'studio/plugins-app.js','/studio/plugins-model.js':'studio/plugins-model.js','/studio/plugins.css':'studio/plugins.css'};
  if(Object.hasOwn(pluginsPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+pluginsPaths[url.pathname],import.meta.url)),{headers});
  const adminsPaths:Record<string,string>={'/studio/admins':'studio/admins.html','/studio/admins/':'studio/admins.html','/studio/admins-app.js':'studio/admins-app.js','/studio/admins-model.js':'studio/admins-model.js','/studio/admins.css':'studio/admins.css'};
  if(Object.hasOwn(adminsPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+adminsPaths[url.pathname],import.meta.url)),{headers});
  const logsPaths:Record<string,string>={'/studio/logs':'studio/logs.html','/studio/logs/':'studio/logs.html','/studio/logs-app.js':'studio/logs-app.js','/studio/logs-model.js':'studio/logs-model.js','/studio/logs-export.js':'studio/logs-export.js','/studio/logs.css':'studio/logs.css'};
  if(Object.hasOwn(logsPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+logsPaths[url.pathname],import.meta.url)),{headers});
  const historyPaths:Record<string,string>={'/studio/history':'studio/history.html','/studio/history/':'studio/history.html','/studio/history-app.js':'studio/history-app.js','/studio/history-model.js':'studio/history-model.js','/studio/history-recovery.js':'studio/history-recovery.js','/studio/history.css':'studio/history.css','/studio/audit':'studio/audit.html','/studio/audit/':'studio/audit.html','/studio/audit-app.js':'studio/audit-app.js'};
  if(Object.hasOwn(historyPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+historyPaths[url.pathname],import.meta.url)),{headers});
  const shopPaths:Record<string,string>={'/studio/shops':'studio/shops.html','/studio/shops/':'studio/shops.html','/studio/shop-app.js':'studio/shop-app.js','/studio/shop-panel.js':'studio/shop-panel.js','/studio/shop.css':'studio/shop.css','/studio/shop-geometry.js':'studio/shop-geometry.js','/studio/shop-model.js':'studio/shop-model.js','/studio/shop-review.js':'studio/shop-review.js','/studio/shop-controller.js':'studio/shop-controller.js'};
  if(Object.hasOwn(shopPaths,url.pathname))return new Response(Bun.file(new URL('./public/'+shopPaths[url.pathname],import.meta.url)),{headers});
  const icon=await itemIconResponse(url.pathname,headers);if(icon)return icon;
  if(url.pathname==='/studio/world-warps.js'){
   return new Response(Bun.file(new URL('./public/studio/world-warps.js',import.meta.url)),{headers});
  }
  if(url.pathname==='/studio/world-shared-drop-conditions.js'){
   return new Response(Bun.file(new URL('./public/studio/world-shared-drop-conditions.js',import.meta.url)),{headers});
  }
  if(url.pathname==='/studio/world-drop-impact.js'){
   return new Response(Bun.file(new URL('./public/studio/world-drop-impact.js',import.meta.url)),{headers});
  }
  if(url.pathname==='/studio/world-consumer-drop-chance.js'){
   return new Response(Bun.file(new URL('./public/studio/world-consumer-drop-chance.js',import.meta.url)),{headers});
  }
  if(url.pathname==='/studio/world-monster-drop-level.js'){
   return new Response(Bun.file(new URL('./public/studio/world-monster-drop-level.js',import.meta.url)),{headers});
  }
  if(url.pathname==='/studio/world-drop-conditions.js'){
   return new Response(Bun.file(new URL('./public/studio/world-drop-conditions.js',import.meta.url)),{headers});
  }
  if(['/studio/world-boxes.js','/studio/world-box-panel.js','/studio/world-monsters.js','/studio/world-events.js','/studio/world-event-schedule.js'].includes(url.pathname)){
   return new Response(Bun.file(new URL('./public'+url.pathname,import.meta.url)),{headers});
  }
  const paths:Record<string,string>={'/studio/account-actions.js':'studio/account-actions.js','/studio/account-admin.js':'studio/account-admin.js','/studio/account-admin-model.js':'studio/account-admin-model.js','/studio/channel-operations.js':'studio/channel-operations.js','/studio/services-panel.js':'studio/services-panel.js','/studio/services-model.js':'studio/services-model.js','/studio/socket-model.js':'studio/socket-model.js','/studio/socket-panel.js':'studio/socket-panel.js','/studio/socket-preview.js':'studio/socket-preview.js','/studio/socket-panel.css':'studio/socket-panel.css','/studio/harmony-model.js':'studio/harmony-model.js','/studio/harmony-panel.js':'studio/harmony-panel.js','/studio/harmony-preview.js':'studio/harmony-preview.js','/studio/harmony-panel.css':'studio/harmony-panel.css','/studio/operation-recovery.js':'studio/operation-recovery.js','/studio/navigation-state.js':'studio/navigation-state.js','/studio/world-navigation.js':'studio/world-navigation.js','/studio/items-navigation.js':'studio/items-navigation.js','/studio/shop-navigation.js':'studio/shop-navigation.js','/studio/map-identity-model.js':'studio/map-identity-model.js','/studio':'studio/index.html','/studio/world':'studio/management.html','/studio/world/':'studio/management.html','/studio/character':'studio/management.html','/studio/character/':'studio/management.html','/studio/':'studio/index.html','/studio/app.js':'studio/app.js','/studio/model.js':'studio/model.js','/studio/style.css':'studio/style.css','/studio/world-panel.css':'studio/world-panel.css','/studio/character-panel.css':'studio/character-panel.css','/studio/management.css':'studio/management.css','/studio/management-model.js':'studio/management-model.js','/studio/management-app.js':'studio/management-app.js','/studio/world-model.js':'studio/world-model.js','/studio/world-panel.js':'studio/world-panel.js','/studio/world-spawn-terrain.js':'studio/world-spawn-terrain.js','/studio/character-model.js':'studio/character-model.js','/studio/character-panel.js':'studio/character-panel.js','/guide':'guide/index.html','/guide/':'guide/index.html','/guide/guide.js':'guide/guide.js','/guide/guide.css':'guide/guide.css','/guide/tokens.css':'guide/tokens.css','/item-icons.js':'item-icons.js','/map-math.js':'map-math.js','/item-variants.js':'item-variants.js','/equipment-editor.js':'equipment-editor.js'};
  // The classic panel was retired: its address opens Studio.
  if(url.pathname==='/'||url.pathname==='/index.html')return new Response(null,{status:302,headers:{...headers,Location:'/studio/home/'}});
  if(paths[url.pathname])return new Response(Bun.file(new URL('./public/'+paths[url.pathname],import.meta.url)),{headers});
  if(['/studio/contemporary.css','/studio/theme.css','/studio/contemporary.js','/studio/studio-sign-in-notice.js','/studio/session-expiry.js','/studio/openmu-launcher.js','/studio/openmu-launcher.css','/studio/studio-jump.js','/studio/global-search-model.js','/studio/move-character.js'].includes(url.pathname)){
   return new Response(Bun.file(new URL('./public'+url.pathname,import.meta.url)),{headers});
  }
  // Cinzel (SIL OFL 1.1, see Studio/licenses/Cinzel-OFL.txt) for display titles.
  if(url.pathname==='/studio/fonts/cinzel.ttf')return new Response(Bun.file(new URL('./public/studio/fonts/cinzel.ttf',import.meta.url)),{headers:{...headers,'Content-Type':'font/ttf','Cache-Control':'public, max-age=604800'}});
  // Optional local artwork stays outside Git: Studio/local-art/ holds images the installer has rights to use.
  if(url.pathname==='/studio/local-art.css'){const file=Bun.file(new URL('../local-art/local-art.css',import.meta.url));return new Response(await file.exists()?file:'',{headers:{...headers,'Content-Type':'text/css; charset=utf-8'}});}
  const artMatch=url.pathname.match(/^\/studio\/local-art\/([a-z0-9-]{1,64}\.(?:jpg|png|webp))$/);
  if(artMatch){const file=Bun.file(new URL('../local-art/'+artMatch[1],import.meta.url));if(await file.exists())return new Response(file,{headers});}
  const mapMatch=url.pathname.match(/^\/maps\/(\d+)\.png$/);
  if(mapMatch){const file=Bun.file(new URL('./public/maps/'+mapMatch[1]+'.png',import.meta.url));if(await file.exists())return new Response(file,{headers});}
  return new Response('No encontrado',{status:404,headers});
 }catch(error){return json({error:error instanceof WorldAccessError?error.message:cleanError(error)},error instanceof WorldAccessError?error.status:400);}
}});
console.info('Panel local: '+origin);
if(!previewMode){
 // Lifts expired temporary bans through OpenMU's audited tool, also after Studio was closed for a while.
 const sweepBans=()=>temporaryBans.sweep(call,liftWithApiKey(call),banLog)
  .then(result=>{if(result.lifted)console.info('Bloqueos temporales vencidos levantados: '+result.lifted);})
  .catch(error=>console.warn('Bloqueos temporales: '+cleanError(error)));
 setTimeout(sweepBans,5000);
 // Counts players online for the Home chart; names are not stored.
 const sampleOnline=()=>call('players_list',{limit:1}).then(page=>Number.isSafeInteger(page?.total)?onlineHistory.record(page.total):null).catch(()=>{});
 setTimeout(sampleOnline,3000);
 setInterval(sampleOnline,5*60_000);
 setInterval(sweepBans,60_000);
 // Census for Economy and Item holders: shortly after start when none is saved, then every 6 hours. A census cut short by a
 // restarting OpenMU is retried after 10 minutes (at most 3 times in a row). The last census is kept in state/census-latest.json.
 censusSchedule=createCensusScheduler({run:()=>refreshCensus().catch(error=>{console.warn('Censo: '+cleanError(error));throw error;}),current:()=>census});
 censusSchedule.start();
}

