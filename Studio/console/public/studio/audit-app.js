import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,renderStudioLanguage,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {verifyGuildLeadershipChange} from './guild-leadership-model.js';

const filterValues=['Pending','Succeeded','Failed','Refused','Recorded'];
const blankFilters=()=>({operation:'',outcome:'',from:'',through:''});

export function auditSearch(offset,filters){
 const query=new URLSearchParams({offset:String(offset)});
 const dateAtStart=(value,followingDay=false)=>{
  if(!value)return null;
  if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value))throw Error();
  const date=new Date(value+'T00:00:00');
  const ymd=Number.isFinite(+date)&&[String(date.getFullYear()).padStart(4,'0'),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
  if(ymd!==value||date.getFullYear()<1)throw Error();
  if(followingDay)date.setDate(date.getDate()+1);
  if(date.getFullYear()>9999)return null;
  return date.toISOString();
 };
 const from=dateAtStart(filters.from),until=dateAtStart(filters.through,true);
 if(from&&until&&Date.parse(from)>=Date.parse(until))throw Error();
 if(filters.operation)query.set('operation',filters.operation);
 if(filters.outcome)query.set('outcome',filters.outcome);
 if(from)query.set('startedFrom',from);
 if(until)query.set('startedBefore',until);
 return query;
}

function csvCell(value){
 const text=String(value??'');
 const safe=/^[\s\u0000-\u001F\u007F]*[=+\-@]/u.test(text)||/^[\t\r\n]/u.test(text)?"'"+text:text;
 return '"'+safe.replaceAll('"','""')+'"';
}

/** Exports only the bounded, already loaded audit summaries. */
export function auditPageCsv(rows,language='es'){
 const header=language==='en'
  ?['ID','Started (ISO 8601)','Completed (ISO 8601)','Operation','Actor','Source','Outcome']
  :['ID','Inicio (ISO 8601)','Fin (ISO 8601)','Operación','Responsable','Origen','Resultado'];
 const summaries=rows.map(row=>[row.id,row.startedAt,row.completedAt,row.operation,row.principalName,row.frontend,row.outcome]);
 return '\uFEFF'+[header,...summaries].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}

const labels={
 heading:['Auditoría de OpenMU','OpenMU audit'],
 description:['Consulta las operaciones registradas por OpenMU y abre el detalle de cada registro.','Review operations recorded by OpenMU and open individual entries.'],
 details:['Detalle de la operación','Operation details'], arguments:['Datos solicitados','Requested data'], result:['Resultado registrado','Recorded result'],
 started:['Inicio','Started'], completed:['Finalización','Completed'], inspection:['OpenMU sólo devolvió los datos básicos de esta operación.','OpenMU returned summary data for this operation.'],
 target:['Destino registrado','Recorded target'],technicalDetails:['Detalles técnicos','Technical details'],
 before:['Antes','Before'],after:['Después','After'],verified:['Cambio registrado','Recorded change'],reviewed:['Cambio revisado','Reviewed change'],
 missing:['Este registro ya no está disponible.','This entry is no longer available.'],
 actionFilter:['Acción','Action'],allActions:['Todas las acciones','All actions'],allResults:['Todos los resultados','All outcomes'],
 dateFrom:['Desde','From'],dateThrough:['Hasta','Through'],filter:['Filtrar','Filter'],clearFilters:['Limpiar filtros','Clear filters'],
 badRange:['La fecha final debe ser igual o posterior a la inicial.','The end date must be the same as or later than the start date.'],
 noMatches:['No hay operaciones con estos filtros.','No operations match these filters.'],
 unknownAction:['Otra operación de OpenMU','Other OpenMU operation'],technical:['Nombre técnico','Technical name'],
 operation:['Operación','Operation'],actor:['Responsable','Actor'],origin:['Origen','Source'],state:['Resultado','Outcome'],date:['Fecha y hora','Date and time'],
 auth:['Inicia sesión en Studio y en OpenMU como Administrator.','Sign in to Studio and to OpenMU as Administrator.'],
 unavailable:['No se pudo consultar la auditoría.','Audit could not be loaded.'],
 Pending:['Pendiente','Pending'],Succeeded:['Completada','Succeeded'],Failed:['Fallida','Failed'],Refused:['Rechazada','Refused'],Recorded:['Registrada','Recorded'],
 characters_update:['Editar personaje','Edit character'],
 characters_add_item:['Entregar Item','Give Item'],
 characters_add_kundun_batch:['Entregar lote de Box of Kundun o Jewels','Give Box of Kundun or Jewel batch'],
 studio_guild_membership:['Cambiar miembros o relaciones de Guild','Change Guild members or relationships'],
 studio_cash_shop_product:['Agregar o borrar producto de Cash Shop','Add or delete Cash Shop product'],
 players_teleport:['Mover personaje (Teleport)','Teleport character'],
 players_give_item:['Entregar Item en juego','Give Item in game'],
 players_set_level:['Cambiar Level en juego','Set Level in game'],
 players_disconnect:['Cerrar sesión de juego','Disconnect player'],
 config_update:['Editar configuración','Edit configuration'],
 rates_set:['Editar Rates','Edit Rates'],
 world_spawn_create:['Crear Spawn','Create Spawn'],world_spawn_remove:['Retirar Spawn','Remove Spawn'],
 world_gate_create:['Crear par de Gates','Create Gate pair'],world_gate_remove:['Retirar par de Gates','Remove Gate pair'],
 world_drop_create:['Crear regla de Drop','Create Drop rule'],
 shops_assortment_update:['Editar surtido de tienda','Edit shop assortment'],
 shops_update:['Editar producto de tienda','Edit shop product'],
 shops_price_update:['Editar precio de tienda','Edit shop price'],
 spawns_update:['Editar Spawn','Edit Spawn'],
 respawns_update:['Editar Respawn','Edit Respawn'],
 drops_update:['Editar regla de Drop','Edit Drop rule'],
 studio_account_create:['Crear cuenta','Create account'],studio_account_password:['Restablecer contraseña','Reset password'],studio_account_disconnect:['Cerrar conexión','Disconnect client'],
 studio_account_stopOffline:['Detener Offline Helper','Stop Offline Helper'],studio_account_state:['Cambiar estado de cuenta','Change account status'],characters_remove_item:['Retirar Item','Remove item'],world_kundun_rewards:['Editar recompensas de Kundun','Edit Kundun rewards'],
 studio_channel_restart:['Reiniciar conexiones del canal','Restart channel connections'],
 studio_channel_start:['Abrir conexiones del canal','Open channel connections'],
 studio_channel_stop:['Cerrar conexiones del canal','Close channel connections'],
 studio_event_schedule:['Editar horario de evento','Edit event schedule'],
 studio_recipe_settings:['Editar Recipe','Edit Recipe'],
 studio_guild_notice:['Editar aviso de Guild','Edit guild notice'],
 studio_guild_rank:['Cambiar cargo de Guild','Change guild rank'],
 studio_guild_leadership:['Transferir Guild Master','Transfer Guild Master'],
 studio_cash_shop_edit:['Editar precio y venta de Cash Shop','Edit Cash Shop price and sale status'],studio_cash_shop_coins:['Ajustar WCoin o Goblin Points','Adjust WCoin or Goblin Points'],studio_audit_close_pending:['Cerrar operación pendiente','Close pending operation'],studio_admin_user_create:['Crear administrador','Create admin user'],studio_admin_user_role:['Cambiar rol de administrador','Change admin role'],studio_admin_user_password:['Cambiar contraseña de administrador','Change admin password'],studio_admin_user_resetTwoFactor:['Quitar 2FA de administrador','Reset admin 2FA'],studio_admin_user_unlock:['Desbloquear administrador','Unlock admin user'],studio_admin_user_enable:['Activar administrador','Enable admin user'],studio_admin_user_disable:['Desactivar administrador','Disable admin user'],studio_admin_user_delete:['Borrar administrador','Delete admin user'],studio_admin_apikey_create:['Crear clave API','Create API key'],studio_admin_apikey_toolGroups:['Cambiar permisos de clave API','Change API key permissions'],studio_admin_apikey_enable:['Activar clave API','Enable API key'],studio_admin_apikey_disable:['Desactivar clave API','Disable API key'],studio_admin_apikey_delete:['Borrar clave API','Delete API key'],studio_admin_own_password:['Cambiar mi contraseña','Change my password'],studio_account_admin_email:['Cambiar e-mail de cuenta','Change account e-mail'],studio_account_admin_securityCode:['Cambiar Security Code','Change Security Code'],studio_account_admin_vaultZen:['Cambiar Zen del Vault','Change Vault Zen'],studio_account_admin_vaultPassword:['Cambiar contraseña del Vault','Change Vault password'],studio_account_admin_vaultExtended:['Cambiar Vault ampliado','Change extended Vault'],studio_account_admin_chatBan:['Silenciar chat','Chat ban'],studio_account_admin_unlockClasses:['Desbloquear clases','Unlock classes'],studio_account_admin_createCharacter:['Crear personaje','Create character'],studio_account_admin_deleteCharacter:['Borrar personaje','Delete character'],studio_account_admin_rename:['Renombrar personaje','Rename character'],studio_account_admin_heroState:['Cambiar Hero State','Change Hero State'],studio_account_admin_characterStatus:['Cambiar estado del personaje','Change character status'],studio_account_admin_inventoryExtensions:['Cambiar ampliaciones de Inventory','Change Inventory extensions'],studio_account_admin_resets:['Corregir contador de Resets','Correct Resets count'],studio_service_power:['Arrancar o detener servicio','Start or stop a service'],studio_channel_announcement_all:['Anuncio a todos los canales','Announcement to every channel'],studio_account_recovery:['Recuperar cuenta','Recover account'],players_add_money:['Dar Zen a un personaje conectado','Give Zen to an online character'],
 studio_channel_reload_configuration:['Recargar configuración del canal','Reload channel configuration'],
 studio_channel_reload:['Recargar condiciones de Drops','Reload Drop conditions'],
 studio_channel_announcement:['Enviar anuncio de canal','Send channel announcement'],
 world_monster_drop_level:['Editar Item Level de Monster Drop','Edit Monster Drop Item Level'],
 world_consumer_drop_chance:['Editar probabilidad de Quest o evento','Edit Quest or event chance'],
 world_event_reward_rolls:['Editar intentos de recompensa','Edit event reward rolls'],
 world_shared_drop_conditions:['Editar Drop compartido','Edit shared Drop'],
 world_drop_conditions:['Editar condiciones de Drop','Edit drop conditions'],
 world_box_rewards:['Editar premios de caja','Edit box rewards'],
 world_warp_requirements:['Editar requisitos de Warp','Edit Warp requirements'],
 characters_upgrade_master_skill:['Mejorar Master Skill','Upgrade Master Skill'],characters_cancel_quest:['Cancelar Quest','Cancel Quest'],characters_evolve_class:['Evolucionar clase','Evolve class']
};
const operations=Object.keys(labels).filter(key=>key.includes('_'));
/** Friendly name of an OpenMU audit operation, shared with the Activity page. */
export function auditOperationName(name,language='es'){const row=Object.hasOwn(labels,name)&&name.includes('_')?labels[name]:labels.unknownAction;return row[language==='en'?1:0];}
export function auditOutcomeName(outcome,language='es'){const row=['Pending','Succeeded','Failed','Refused','Recorded'].includes(outcome)?labels[outcome]:labels.unknownAction;return row[language==='en'?1:0];}

const fieldNames={
 money:['Zen','Zen'],successPercent:['Probabilidad base (%)','Base chance (%)'],price:['Precio','Price'],
 isForSale:['A la venta','For sale'],chance:['Probabilidad guardada','Saved chance'],effectiveChance:['Probabilidad efectiva','Effective chance'],level:['Level','Level'],
 itemLevel:['Item Level','Item Level'],count:['Intentos de recompensa','Reward rolls'],state:['Estado','Status'],timetable:['Horarios guardados','Saved timetable'],allowedServerIds:['Canales permitidos','Allowed channels'],
 formerMaster:['Guild Master saliente','Outgoing Guild Master'],successor:['Sucesor','Successor'],
};
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const displayValue=value=>typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)||
 typeof value==='string'&&value.trim()!==''&&value.length<=100&&!/[\u0000-\u001f]/.test(value);
function displayAuditField(operation,key,value){
 if(key==='count')return operation==='world_event_reward_rolls'&&Number.isSafeInteger(value)&&value>=1&&value<=10;
 if(key!=='timetable'&&key!=='allowedServerIds')return displayValue(value);
 if(operation!=='studio_event_schedule'||!Array.isArray(value)||value.length>256)return false;
 return key==='timetable'
  ?value.every(time=>typeof time==='string'&&/^(?:[01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$/.test(time))
  :value.every(id=>Number.isInteger(id)&&id>=0&&id<=255);
}

export function auditSummary(operation,payload){
 const args=payload?.arguments;
 const requested=record(args?.arguments)?args.arguments:args;
 const result=payload?.result;
 const hasPair=value=>record(value?.before)&&record(value?.after);
 const recorded=[result?.change,result].find(hasPair);
 const reviewed=hasPair(args?.change)?args.change:null;
 const pair=recorded??reviewed;
 if(operation==='studio_guild_leadership'&&pair){
  try{
   const {guildId,successorId,operationId}=pair;
   verifyGuildLeadershipChange({status:'applied',change:pair},{guildId,successorId,operationId,apply:true});
   const memberCaption=member=>member.characterName+' · '+({GuildMaster:'Guild Master',NormalMember:'Member',AssistantMaster:'Assistant Master',BattleMaster:'Battle Master'})[member.rank];
   return {fields:['formerMaster','successor'].map(key=>({key,before:memberCaption(pair.before[key]),after:memberCaption(pair.after[key])})),
    target:{kind:'guild',value:pair.before.guildName},recorded:!!recorded};
  }catch{
   return {fields:[],target:null,recorded:false};
  }
 }
 const fields=Object.keys(fieldNames).flatMap(key=>{
  if(!pair||!Object.hasOwn(pair.before,key)||!Object.hasOwn(pair.after,key))return [];
  const before=pair.before[key],after=pair.after[key];
  return displayAuditField(operation,key,before)&&displayAuditField(operation,key,after)&&JSON.stringify(before)!==JSON.stringify(after)?[{key,before,after}]:[];
 });
 let target=null;
 if(operation==='studio_event_schedule'&&typeof requested?.eventType==='string'&&/^[A-Za-z0-9 -]{1,60}$/.test(requested.eventType)){
  target={kind:'event',value:requested.eventType};
 }else if(typeof operation==='string'&&operation.startsWith('studio_channel_')&&Number.isSafeInteger(requested?.serverId)&&requested.serverId>=0&&requested.serverId<=255){
  target={kind:'server',value:requested.serverId};
 }else if(/^studio_account_(create|state|password)$/.test(operation)&&typeof requested?.loginName==='string'&&/^[A-Za-z0-9]{3,10}$/.test(requested.loginName)){
  target={kind:'account',value:requested.loginName};
 }else if(['world_consumer_drop_chance','world_event_reward_rolls'].includes(operation)&&typeof pair?.before.ownerName==='string'&&displayValue(pair.before.ownerName)&&pair.before.ownerName===pair.after.ownerName){
  target={kind:'owner',value:pair.before.ownerName};
 }
 return {fields,target,recorded:!!recorded};
}

export function mountAudit(root,fetcher=fetch){
 const doc=root.ownerDocument,win=doc.defaultView,host=win.location.hostname==='localhost'?'localhost':'127.0.0.1';
 const original='http://'+host+':8090';
 bindStudioLanguage(doc);
 let page=null,loading=false,failure=null,accessStatus=0,activeOffset=0,ticket=0,disposed=false,detail=null,detailTicket=0,filters=blankFilters(),draft=blankFilters(),rangeError=false;
 const seenActions=new Set(operations);
 const t=(es,en)=>studioLanguage(doc)==='en'?en:es;
 const label=key=>Object.hasOwn(labels,key)?t(...labels[key]):key;
 const operationName=name=>Object.hasOwn(labels,name)?label(name):label('unknownAction');
 const dates=Object.fromEntries(['es-PE','en-US'].map(locale=>[locale,{
  full:new Intl.DateTimeFormat(locale,{dateStyle:'short',timeStyle:'short'}),
  day:new Intl.DateTimeFormat(locale,{dateStyle:'short'}),
  time:new Intl.DateTimeFormat(locale,{timeStyle:'short'}),
 }]));
 const date=(value,part='full')=>dates[t('es-PE','en-US')][part].format(new Date(value));
 const outcome=row=>'<span class="history-badge audit-outcome" data-outcome="'+esc(row.outcome)+'">'+esc(label(row.outcome))+'</span>';
 function renderValue(key,value){
  if(Array.isArray(value)){
   const empty=key==='timetable'?t('Sin horarios guardados','No saved times'):t('Todos los canales','All channels');
   return esc(value.length?value.join(', '):empty);
  }
  if(typeof value==='boolean')return value?t('Sí','Yes'):t('No','No');
  if(['chance','effectiveChance'].includes(key)&&typeof value==='number')return esc(value.toLocaleString(t('es-PE','en-US'),{style:'percent',maximumFractionDigits:4}));
  return esc(String(value));
 }
 function rowMarkup(row){
  const operation=operationName(row.operation),active=detail?.row.id===row.id;
  return '<tr'+(active?' class="selected"':'')+'><td><time datetime="'+esc(row.startedAt)+'"><span>'+esc(date(row.startedAt,'day'))+'</span><small>'+esc(date(row.startedAt,'time'))+'</small></time></td>'
   +'<th scope="row"><button type="button" class="button audit-entry-button" data-audit-entry="'+esc(row.id)+'" aria-pressed="'+active+'" aria-controls="audit-detail">'+esc(operation)+'</button></th>'
   +'<td>'+esc(row.principalName)+'</td><td>'+outcome(row)+'</td></tr>';
 }
 function detailMarkup(){
  const heading='<h2 id="audit-detail-title" tabindex="-1">'+label('details')+'</h2>';
  if(!detail)return '<aside id="audit-detail" class="history-card" aria-labelledby="audit-detail-title">'+heading+'<p>'+t('Elige una operación de la tabla.','Select an operation from the table.')+'</p></aside>';
  const row=detail.entry??detail.row;
  const displayTime=(key,value)=>'<div><dt>'+label(key)+'</dt><dd>'+(value?'<time datetime="'+esc(value)+'">'+esc(date(value))+'</time>':'—')+'</dd></div>';
  const source=(key,value)=>'<details data-audit-panel="'+key+'"><summary>'+label(key)+'</summary><pre>'+esc(JSON.stringify(value,null,2))+'</pre></details>';
  const payload=detail.loading?t('Consultando el detalle…','Loading entry…'):detail.error?label(detail.error):
   detail.payload?'':label('inspection');
  const summary=auditSummary(row.operation,detail.payload);
  const target=summary.target;
  const comparison=summary.fields.length?'<section class="audit-changes" aria-label="'+label(summary.recorded?'verified':'reviewed')+'"><h3>'+label(summary.recorded?'verified':'reviewed')+'</h3><dl>'
   +summary.fields.map(({key,before,after})=>'<div><dt>'+t(...fieldNames[key])+'</dt><dd><span><small>'+label('before')+'</small>'+renderValue(key,before)
    +'</span><span><small>'+label('after')+'</small>'+renderValue(key,after)+'</span></dd></div>').join('')+'</dl></section>':'';
  return '<aside id="audit-detail" class="history-card" data-entry="'+esc(row.id)+'" aria-labelledby="audit-detail-title" aria-busy="'+detail.loading+'">'
   +'<header class="history-heading">'+heading+'<button type="button" class="button" data-audit-action="close">'+t('Cerrar','Close')+'</button></header>'
   +'<p class="audit-detail-operation"><strong>'+esc(operationName(row.operation))+'</strong>'+outcome(row)+'</p>'
   +'<dl class="history-review-values">'+(target?'<div><dt>'+label('target')+'</dt><dd>'+esc(target.kind==='server'?'Server '+target.value:target.value)+'</dd></div>':'')
   +'<div><dt>'+label('actor')+'</dt><dd>'+esc(row.principalName)+'</dd></div>'+displayTime('started',row.startedAt)+displayTime('completed',row.completedAt)+'</dl>'
   +comparison
   +'<p role="status">'+esc(payload)+'</p>'
   +'<details data-audit-panel="technical" class="audit-technical"><summary>'+label('technicalDetails')+'</summary><dl class="history-review-values">'
   +'<div><dt>'+label('origin')+'</dt><dd>'+esc(row.frontend)+'</dd></div><div><dt>'+label('technical')+'</dt><dd><code>'+esc(row.operation)+'</code></dd></div></dl>'
   +'<div class="audit-identifier"><code class="history-full-id">'+esc(row.id)+'</code>'
   +(typeof win.navigator?.clipboard?.writeText==='function'?'<button type="button" class="button" data-audit-action="copy">'+t('Copiar ID','Copy ID')+'</button>':'')+'</div>'
   +(detail.copied?'<p role="status">'+t(...detail.copied)+'</p>':'')
   +(detail.payload?'<div class="history-detail-grid audit-detail-data">'+source('arguments',detail.payload.arguments)+source('result',detail.payload.result)+'</div>':'')+'</details>'
   +'</aside>';
 }
 function filterMarkup(){
  const option=(value,caption,current)=>'<option value="'+esc(value)+'"'+(value===current?' selected':'')+'>'+esc(caption)+'</option>';
  const names=[...seenActions].sort((a,b)=>operationName(a).localeCompare(operationName(b),doc.documentElement.lang)||a.localeCompare(b));
  const field=(title,input)=>'<label>'+label(title)+input+'</label>';
  const disabled=loading?' disabled':'';
  return '<form class="audit-filters" data-audit-filter><fieldset'+disabled+'><legend class="history-visually-hidden">'+label('filter')+'</legend>'
   +field('actionFilter','<select name="operation">'+option('',label('allActions'),draft.operation)
    +names.map(name=>option(name,Object.hasOwn(labels,name)?operationName(name):name,draft.operation)).join('')+'</select>')
   +field('state','<select name="outcome">'+option('',label('allResults'),draft.outcome)
    +filterValues.map(outcome=>option(outcome,label(outcome),draft.outcome)).join('')+'</select>')
   +field('dateFrom','<input type="date" name="from" value="'+esc(draft.from)+'">')
   +field('dateThrough','<input type="date" name="through" value="'+esc(draft.through)+'">')
   +'<div class="audit-filter-actions"><button id="audit-apply-filters" type="submit" class="button primary">'+label('filter')+'</button><button type="button" class="button ghost" data-audit-action="clear">'+label('clearFilters')+'</button></div></fieldset>'
   +(rangeError?'<p role="alert" class="audit-range-error">'+label('badRange')+'</p>':'')+'</form>';
 }
 function draw(){
  if(disposed)return;
  const hadFocus=root.contains(doc.activeElement),action=doc.activeElement?.dataset.auditAction;
  const submitFocused=doc.activeElement?.id==='audit-apply-filters';
  const filterFocus=doc.activeElement?.form?.matches('[data-audit-filter]')&&Object.hasOwn(draft,doc.activeElement.name)?doc.activeElement.name:null;
  const selected=doc.activeElement?.dataset.auditEntry,detailTitle=doc.activeElement?.id==='audit-detail-title';
  const sameEntry=root.querySelector('#audit-detail')?.dataset.entry===detail?.row.id;
  const expanded=sameEntry?new Set(Array.from(root.querySelectorAll('#audit-detail details[open]'),control=>control.dataset.auditPanel)):new Set();
  const focusedSummary=sameEntry&&doc.activeElement?.tagName==='SUMMARY'?doc.activeElement.parentElement.dataset.auditPanel:null;
  const rows=page?.items??[],range=rows.length?(page.offset+1)+'–'+(page.offset+rows.length):'0';
  root.innerHTML='<div class="history-shell audit-shell">'+renderStudioSidebar({active:'audit',hostname:host,language:studioLanguage(doc)})
   +'<main class="history-main"><header class="history-topbar"><span>Studio / '+label('heading')+'</span><span>OpenMU local</span></header><div class="history-content"><header class="history-heading studio-cover studio-cover-audit"><div><h1 id="audit-title" tabindex="-1">'+label('heading')+'</h1><p>'+label('description')+'</p></div><div class="audit-links">'
   +'<a class="button" href="/studio/history/">'+t('Historial de Studio','Studio history')+'</a><a class="button" href="'+original+'/audit" target="_blank" rel="noopener">'+t('Auditoría original de OpenMU','Original OpenMU audit')+' ↗</a><button type="button" class="button" data-audit-action="refresh" '+(loading?'disabled':'')+'>'+t('Actualizar','Refresh')+'</button></div></header>'
   +studioSignInNotice(accessStatus||detail?.accessStatus,host,t)+filterMarkup()+'<div class="history-workspace audit-workspace'+(detail?' has-selection':'')+'"><section class="history-card history-ledger" aria-labelledby="audit-title" aria-busy="'+loading+'"><div role="status" class="history-feedback">'+(loading?t('Consultando auditoría…','Loading audit…'):failure&&!accessStatus?esc(label(failure)):'')+'</div>'
   +(page?'<div class="audit-results-toolbar"><span>'+range+' '+t('de','of')+' '+page.total+'</span>'+(rows.length?'<button class="button" type="button" data-audit-action="export">'+t('Descargar esta página (CSV)','Download this page (CSV)')+'</button> ':'')+'</div><div class="history-table-wrap"><table class="audit-entry-table"><thead><tr>'+['date','operation','actor','state'].map(key=>'<th scope="col">'+label(key)+'</th>').join('')+'</tr></thead><tbody>'
     +(rows.map(rowMarkup).join('')||'<tr><td colspan="4">'+(Object.values(filters).some(Boolean)?label('noMatches'):t('Esta página no tiene registros.','There are no entries on this page.'))+'</td></tr>')+'</tbody></table></div>'
     +'<footer class="history-pagination audit-pagination"><div><button class="button" type="button" data-audit-action="previous" '+(loading||page.offset===0?'disabled':'')+'>'+t('← Anterior','← Previous')+'</button> <button class="button" type="button" data-audit-action="next" '+(loading||page.offset+25>=page.total?'disabled':'')+'>'+t('Siguiente →','Next →')+'</button></div></footer>':'')
   +'</section>'+detailMarkup()+'</div></div></main></div>';
  renderStudioLanguage(doc);
  root.querySelectorAll('#audit-detail details').forEach(control=>{control.open=expanded.has(control.dataset.auditPanel);});
  if(hadFocus&&action){const control=root.querySelector('[data-audit-action="'+action+'"]');(control&&!control.disabled&&!loading?control:root.querySelector('#audit-title'))?.focus();}
  if(hadFocus&&submitFocused)root.querySelector('#audit-title')?.focus();
  if(filterFocus&&!loading)root.querySelector('[data-audit-filter] [name="'+filterFocus+'"]')?.focus();
  if(hadFocus&&selected)entryButton(selected)?.focus();
  if(detailTitle)root.querySelector('#audit-detail-title')?.focus();
  if(focusedSummary)Array.from(root.querySelectorAll('#audit-detail summary'))
   .find(control=>control.parentElement.dataset.auditPanel===focusedSummary)?.focus();
 }
 const entryButton=id=>Array.from(root.querySelectorAll('[data-audit-entry]')).find(button=>button.dataset.auditEntry===id);
 function closeDetail(){
  const closed=detail?.row.id;
  ++detailTicket;detail=null;draw();
  if(closed)entryButton(closed)?.focus();
 }
 async function loadDetail(row){
  const request=++detailTicket;
  detail={row,loading:true,error:null,entry:null,payload:null};draw();
  root.querySelector('#audit-detail-title')?.focus();
  try{
   const response=await fetcher('/api/studio-accounts/audit/detail?'+new URLSearchParams({id:row.id}),{credentials:'same-origin',cache:'no-store',redirect:'error'});
   if(disposed||request!==detailTicket)return;
   if(!response.ok){
    detail.accessStatus=[401,428].includes(response.status)?response.status:0;
    detail.error=detail.accessStatus?'auth':response.status===404?'missing':'unavailable';
    return;
   }
   const value=await response.json();
   if(disposed||request!==detailTicket)return;
   // A link from Activity names only the entry id: the entry itself then comes from OpenMU and must carry that id.
   const matching=value?.entry?.id===row.id&&(row.fromLink||value.entry.operation===row.operation&&value.entry.principalName===row.principalName&&value.entry.frontend===row.frontend
    &&value.entry.startedAt===row.startedAt)&&typeof value.entry.outcome==='string'&&typeof value.entry.operation==='string'
    &&(value.entry.completedAt===null||Number.isFinite(Date.parse(value.entry.completedAt)));
   const object=part=>!!part&&typeof part==='object'&&!Array.isArray(part);
   const optional=part=>part===null||part===undefined||object(part);
   if(!matching||!(value.details===null||value.details===undefined||optional(value.details?.arguments)&&optional(value.details?.result)))throw Error();
   detail.entry=value.entry;detail.payload=value.details??null;
  }catch{if(!disposed&&request===detailTicket)detail.error='unavailable';}
  finally{if(!disposed&&request===detailTicket){detail.loading=false;draw();}}
 }
 async function load(offset=0){
  const request=++ticket;activeOffset=offset;loading=true;failure=null;accessStatus=0;page=null;++detailTicket;detail=null;draw();
  try{
   const response=await fetcher('/api/studio-accounts/audit?'+auditSearch(offset,filters),{credentials:'same-origin',cache:'no-store',redirect:'error'});
   if(disposed||request!==ticket)return;
   if(!response.ok){
    accessStatus=[401,428].includes(response.status)?response.status:0;
    failure=accessStatus?'auth':'unavailable';
    page=null;return;
   }
   const value=await response.json();
   if(disposed||request!==ticket)return;
   if(value.offset!==offset||value.limit!==25||!Number.isSafeInteger(value.total)||value.total<0||!Array.isArray(value.items)
    ||value.items.length!==Math.max(0,Math.min(value.total-offset,25))
    ||new Set(value.items.map(row=>row?.id)).size!==value.items.length
    ||value.items.some(row=>typeof row?.id!=='string'||!Number.isFinite(Date.parse(row.startedAt))))throw Error();
   page=value;
   for(const row of value.items)seenActions.add(row.operation);
  }catch{if(!disposed&&request===ticket){page=null;failure='unavailable';}}
  finally{if(!disposed&&request===ticket){loading=false;draw();}}
 }
 function click(event){
  const action=event.target.closest('[data-audit-action]')?.dataset.auditAction;
  const id=event.target.closest('[data-audit-entry]')?.dataset.auditEntry;
  if(loading)return;
  if(action==='close'){closeDetail();return;}
  if(action==='copy'&&detail&&win.navigator?.clipboard){void copyId(detail);return;}
  if(action==='clear'){filters=blankFilters();draft=blankFilters();rangeError=false;void load();return;}
  const row=id&&page?.items.find(item=>item.id===id);
  if(row){void loadDetail(row);return;}
  if(event.target.closest('[data-studio-recheck]')){
   if(detail?.accessStatus)void loadDetail(detail.row);else void load(activeOffset);
   return;
  }
  if(action==='export'&&page?.items.length){downloadPage();return;}
  if(action==='refresh')void load(activeOffset);
  if(action==='previous'&&page?.offset>0)void load(page.offset-25);
  if(action==='next'&&page&&page.offset+25<page.total)void load(page.offset+25);
 }
 function downloadPage(){
  const csv=auditPageCsv(page.items,studioLanguage(doc));
  const objectUrl=win.URL.createObjectURL(new win.Blob([csv],{type:'text/csv;charset=utf-8'}));
  const link=doc.createElement('a');
  link.href=objectUrl;
  link.download='studio-audit-'+new Date().toISOString().slice(0,10)+'-page-'+(page.offset/25+1)+'.csv';
  doc.body.append(link);
  try{link.click();}finally{link.remove();win.setTimeout(()=>win.URL.revokeObjectURL(objectUrl),1000);}
 }
 async function copyId(active){
  try{
   await win.navigator.clipboard.writeText(active.row.id);
   active.copied=['ID copiado.','ID copied.'];
  }catch{active.copied=['Selecciona el ID para copiarlo.','Select the ID to copy it.'];}
  if(active===detail)draw();
 }
 function captureFilter(event){
  if(!event.target.form?.matches('[data-audit-filter]')||!Object.hasOwn(draft,event.target.name))return;
  draft[event.target.name]=event.target.value;
 }
 function submitFilter(event){
  if(!event.target.matches('[data-audit-filter]'))return;
  event.preventDefault();
  if(loading)return;
  for(const key of Object.keys(draft))draft[key]=event.target.elements.namedItem(key).value;
  try{auditSearch(0,draft);}catch{rangeError=true;draw();return;}
  rangeError=false;
  filters={...draft};
  void load();
 }
 root.addEventListener('click',click);
 root.addEventListener('input',captureFilter);
 root.addEventListener('change',captureFilter);
 root.addEventListener('submit',submitFilter);
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 // Activity links here with ?id=<entry>: open that entry's detail once the first page has loaded.
 const linked=new URLSearchParams(win.location.search).get('id');
 const ready=load().then(()=>{if(!disposed&&linked&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(linked))return loadDetail({id:linked,fromLink:true});});
 return {ready,load,dispose(){disposed=true;root.removeEventListener('click',click);root.removeEventListener('input',captureFilter);root.removeEventListener('change',captureFilter);root.removeEventListener('submit',submitFilter);doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);}};
}
if(typeof document!=='undefined'&&document.getElementById('audit-root'))mountAudit(document.getElementById('audit-root'));
