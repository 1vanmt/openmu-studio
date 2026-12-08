import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {
 CONTENT_PAGE_SIZE,CONTENT_TYPES,STUDIO_AUDIT_PATH,STUDIO_EVENTS_PATH,buildSettingsPatch,chatCommandRows,escapePlugins as esc,
 filterPlugins,isInternalPlugin,liveNote,pagePlugins,pluginPoints,showValue,versionCaption,versionValue,
} from './plugins-model.js';

const TABS=['plugins','content','commands'];
const CONTENT_NAMES={Maps:['Mapas','Maps'],CharacterClasses:['Clases de personaje','Character classes'],Monsters:['Monsters y NPCs','Monsters and NPCs'],Items:['Items','Items'],MiniGames:['Mini games','Mini games']};
const STATUS_NAMES={Normal:['Jugador normal','Normal player'],GameMaster:['Game Master','Game Master'],Banned:['Bloqueado','Banned']};

export function createPluginsApi(fetcher=fetch){
 return async(path,body)=>{
  const response=await fetcher('/api/studio-plugins/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
   headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
  const value=await response.json().catch(()=>null);
  if(!response.ok)throw Object.assign(new Error(value?.error??'No se pudo completar la consulta.'),{status:response.status,detail:value?.detail,uncertain:value?.uncertain===true});
  if(value===null)throw Object.assign(new Error('No se pudo leer la respuesta.'),{status:502,uncertain:body?.apply===true});
  return value;
 };
}

export function createPluginsState(tab='plugins'){
 return {tab:TABS.includes(tab)?tab:'plugins',signIn:0,
  list:null,listLoading:true,listError:'',filter:{search:'',state:'all',point:'',internal:false},pluginOffset:0,
  selectedId:null,settings:null,settingsLoading:false,settingsError:'',drafts:{},
  commandFilter:{search:'',status:'all'},
  content:{type:'Maps',state:'all',text:'',offset:0,page:null,loading:false,error:'',pending:new Map(),target:'',versions:[]},
  review:null,notice:null};
}

export function mountPlugins(root,{api=createPluginsApi(),doc=root.ownerDocument,state}={}){
 const win=doc.defaultView,hostname=win?.location?.hostname??'127.0.0.1';
 state??=createPluginsState(new URLSearchParams(win?.location?.search??'').get('tab'));
 const lang=()=>studioLanguage(doc),openMu=path=>'http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':'+(globalThis.studioOpenMu?.port??8090)+path;
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'plugins',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-pl-topbar></span></div><div class="history-content home-content plugins-content" data-pl-content></div></main></div>`;
 const content=root.querySelector('[data-pl-content]'),topbar=root.querySelector('[data-pl-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 let disposed=false;

 // ---------- Rendering ----------
 function header(l){
  return `<header class="history-heading studio-cover home-heading"><div><p class="home-eyebrow">${l('Configuración de OpenMU','OpenMU configuration')}</p><h1>${l('Plugins y contenido','Plugins and content')}</h1>
   <p>${l('Activa plugins y ajusta sus valores, limita el contenido a una versión del juego y revisa qué comandos de chat puede usar cada tipo de cuenta. Cada cambio pasa por revisión, confirmación y Auditoría de OpenMU.','Turn plugins on or off and adjust their values, limit content to a game version and see which chat commands each account type can use. Every change goes through OpenMU’s review, confirmation and Audit.')}</p></div>
   <div class="profile-actions"><button type="button" class="button" data-pl-action="refresh">↻ ${l('Actualizar','Refresh')}</button><a class="button" href="${STUDIO_AUDIT_PATH}">${l('Auditoría','Audit')}</a></div></header>`;
 }
 function tabs(l){
  const names={plugins:l('Plugins','Plugins'),content:l('Contenido por versión','Content by version'),commands:l('Comandos de chat','Chat commands')};
  return `<nav class="tabs plugins-tabs" aria-label="${l('Secciones','Sections')}">${TABS.map(tab=>`<button type="button" data-pl-tab="${tab}" ${state.tab===tab?'aria-current="page"':''}>${names[tab]}</button>`).join('')}</nav>`;
 }
 function noticeBlock(l){
  if(!state.notice)return '';
  const {kind,text}=state.notice;
  return `<div class="plugins-notice ${kind}" role="${kind==='error'?'alert':'status'}"><p>${esc(text)}</p>${state.notice.detail?`<p class="muted small">OpenMU: ${esc(state.notice.detail)}</p>`:''}
   ${kind==='uncertain'?`<p><a href="${STUDIO_AUDIT_PATH}">${l('Abrir Auditoría','Open Audit')}</a></p>`:''}<button type="button" class="button ghost" data-pl-action="dismiss">${l('Cerrar aviso','Dismiss')}</button></div>`;
 }
 const badge=(on,l)=>on===null?`<span class="plugins-badge muted">${l('Sin inicializar','Not initialized')}</span>`
  :`<span class="plugins-badge ${on?'good':'off'}">${on?l('Activo','Active'):l('Inactivo','Inactive')}</span>`;

 function pluginsTab(l){
  if(state.listLoading&&!state.list)return `<p class="muted" role="status">${l('Consultando plugins…','Loading plugins…')}</p>`;
  if(state.listError)return `<p class="home-alert" role="alert">${esc(state.listError)}</p>`;
  const all=state.list.plugins,rows=filterPlugins(all,state.filter),f=state.filter,page=pagePlugins(rows,state.pluginOffset),hidden=f.internal?0:all.filter(isInternalPlugin).length;
  state.pluginOffset=page.offset;
  const option=(value,label,current)=>`<option value="${esc(value)}" ${value===current?'selected':''}>${esc(label)}</option>`;
  const filters=`<div class="plugins-filters"><label>${l('Buscar','Search')}<input id="pl-search" type="search" data-pl-filter="search" value="${esc(f.search)}" maxlength="60" placeholder="${l('Nombre, descripción o tipo','Name, description or type')}"></label>
   <label>${l('Estado','State')}<select id="pl-state" data-pl-filter="state">${option('all',l('Todos','All'),f.state)}${option('active',l('Activos','Active'),f.state)}${option('inactive',l('Inactivos','Inactive'),f.state)}${option('settings',l('Con ajustes editables','With editable settings'),f.state)}${option('mismatch',l('Guardado distinto de lo que corre','Saved differs from running'),f.state)}</select></label>
   <label>${l('Punto de extensión','Extension point')}<select id="pl-point" data-pl-filter="point">${option('',l('Todos','All'),f.point)}${pluginPoints(all).map(point=>option(point,point,f.point)).join('')}</select></label>
   <label class="plugins-check"><span><input id="pl-internal" type="checkbox" data-pl-filter="internal" ${f.internal?'checked':''}> ${l('Mostrar internos','Show internal')}</span><small>${l('Actualizaciones de datos e inicialización','Data updates and initialization')}</small></label></div>`;
  const body=page.rows.map(row=>{
   const selected=row.id===state.selectedId,mismatch=row.configured&&row.active!==row.liveActive;
   const actions=[row.configured?`<button type="button" class="button" data-pl-action="toggle" data-pl-id="${row.id}" ${state.review?'disabled':''}>${row.active?l('Desactivar','Deactivate'):l('Activar','Activate')}</button>`
     :`<a class="button" href="${openMu('/plugins')}" target="_blank" rel="noopener" title="${l('OpenMU crea su fila de configuración al iniciar.','OpenMU creates its configuration row on startup.')}">${l('Inicializar en OpenMU','Initialize in OpenMU')} ↗</a>`,
    row.editableSettings>0&&row.configured?`<button type="button" class="button" data-pl-action="settings" data-pl-id="${row.id}" aria-expanded="${selected}">${selected?l('Cerrar ajustes','Close settings'):l('Ajustes','Settings')} (${row.editableSettings})</button>`:'',
    row.eventSchedule?`<a class="plain-link" href="${STUDIO_EVENTS_PATH}">${l('Horario en Mundo › Eventos','Schedule in World › Events')}</a>`:'',
    row.hasCustomConfiguration&&row.editableSettings===0?`<a class="plain-link" href="${openMu('/plugins')}" target="_blank" rel="noopener">${l('Ajustes en OpenMU','Settings in OpenMU')} ↗</a>`:''].filter(Boolean).join('');
   return `<tr class="${selected?'selected':''}"><td><strong>${esc(row.name)}</strong>${row.chatCommand?` <code>${esc(row.chatCommand.command)}</code>`:''}
     ${row.description?`<details><summary class="muted small">${l('Descripción','Description')}</summary><p class="small">${esc(row.description)}</p></details>`:''}<span class="muted small plugins-type">${esc(row.typeName)}</span></td>
    <td>${esc(row.point??'—')}</td><td>${badge(row.configured?row.active:null,l)}${mismatch?`<span class="plugins-badge warn" title="${l('El servidor todavía corre el estado anterior.','The server still runs the previous state.')}">${l('En vivo: ','Live: ')}${row.liveActive?l('activo','active'):l('inactivo','inactive')}</span>`:''}</td>
    <td><div class="plugins-actions">${actions}</div></td></tr>${selected?`<tr class="plugins-editor-row"><td colspan="4">${settingsEditor(l,row)}</td></tr>`:''}`;
  }).join('');
  const first=page.total?page.offset+1:0,last=page.offset+page.rows.length;
  const pager=page.total>page.rows.length?`<footer class="history-pagination"><span>${first}–${last} ${l('de','of')} ${page.total}</span><div><button type="button" class="button" data-pl-action="plugins-previous" ${page.offset>0?'':'disabled'}>${l('Anterior','Previous')}</button><button type="button" class="button" data-pl-action="plugins-next" ${last<page.total?'':'disabled'}>${l('Siguiente','Next')}</button></div></footer>`:'';
  return filters+`<p class="muted small" role="status">${rows.length} ${l('de','of')} ${all.length} plugins${hidden?` · ${hidden} ${l('internos ocultos','internal hidden')}`:''} · ${l('Primero los comandos de chat.','Chat commands first.')} · ${l('Activar o desactivar: ','Turning on or off: ')}${esc(liveNote('active',lang()))}</p>`
   +(rows.length?`<div class="history-table-wrap"><table class="comp-table plugins-table"><thead><tr><th>${l('Plugin','Plugin')}</th><th>${l('Punto de extensión','Extension point')}</th><th>${l('Estado','State')}</th><th>${l('Acciones','Actions')}</th></tr></thead><tbody>${body}</tbody></table></div>`+pager
    :`<p class="history-empty">${l('Ningún plugin coincide con el filtro.','No plugin matches the filter.')}</p>`);
 }

 function settingsEditor(l,row){
  if(state.settingsLoading)return `<p class="muted" role="status">${l('Consultando ajustes…','Loading settings…')}</p>`;
  if(state.settingsError)return `<p class="home-alert" role="alert">${esc(state.settingsError)}</p>`;
  const s=state.settings;if(!s)return '';
  const input=field=>{
   const id='pl-field-'+field.name,raw=Object.hasOwn(state.drafts,field.name)?state.drafts[field.name]:field.value;
   const changed=Object.hasOwn(state.drafts,field.name)&&state.drafts[field.name]!==field.value&&String(state.drafts[field.name]??'')!==String(field.value??'');
   const describe=field.description?`<small class="muted">${esc(field.description)}</small>`:'';
   const range=Object.hasOwn(field,'minimum')?`<small class="muted">${l('Rango','Range')}: ${field.minimum} – ${field.maximum}</small>`:'';
   let control;
   if(field.kind==='boolean')control=`<input id="${id}" type="checkbox" data-pl-field="${esc(field.name)}" ${raw?'checked':''} ${state.review?'disabled':''}>`;
   else if(field.kind==='enum')control=`<select id="${id}" data-pl-field="${esc(field.name)}" ${state.review?'disabled':''}>${field.nullable?`<option value="" ${raw===null?'selected':''}>—</option>`:''}${field.values.map(v=>`<option value="${esc(v)}" ${v===raw?'selected':''}>${esc(v)}</option>`).join('')}</select>`;
   else control=`<input id="${id}" type="text" inputmode="${field.kind==='timespan'?'text':'decimal'}" data-pl-field="${esc(field.name)}" value="${esc(raw??'')}" ${field.kind==='timespan'?'placeholder="hh:mm:ss"':''} ${state.review?'disabled':''}>`;
   return `<div class="plugins-field ${field.kind==='boolean'?'boolean':''} ${changed?'changed':''}"><label for="${id}">${esc(field.caption)} <span class="muted small">${esc(field.name)} · ${esc(field.type)}</span></label>${control}${range}${describe}</div>`;
  };
  const dirty=Object.keys(state.drafts).length>0;
  return `<section class="plugins-settings" aria-labelledby="pl-settings-title"><h2 id="pl-settings-title">${l('Ajustes de','Settings of')} ${esc(s.name)}</h2>
   <p class="muted small">${esc(liveNote('settings',lang()))}</p>
   ${s.fields.length?`<div class="plugins-fields">${s.fields.map(input).join('')}</div>`:`<p class="muted">${l('Este plugin no tiene ajustes simples editables.','This plugin has no simple editable settings.')}</p>`}
   ${s.hiddenFields.length?`<p class="muted small">${l('No editables en Studio (textos que pueden tener credenciales, listas u objetos): ','Not editable in Studio (texts that may hold credentials, lists or objects): ')}${s.hiddenFields.map(esc).join(', ')} · <a href="${openMu('/plugins')}" target="_blank" rel="noopener">${l('Editar en OpenMU','Edit in OpenMU')} ↗</a></p>`:''}
   <div class="review-actions"><button type="button" class="button" data-pl-action="discard-settings" ${dirty&&!state.review?'':'disabled'}>${l('Descartar','Discard')}</button>
    <button type="button" class="button primary" data-pl-action="review-settings" ${dirty&&!state.review?'':'disabled'}>${l('Revisar cambios','Review changes')}</button></div></section>`;
 }

 function contentTab(l){
  const c=state.content,language=lang();
  const typeOptions=CONTENT_TYPES.map(type=>`<option value="${type}" ${type===c.type?'selected':''}>${CONTENT_NAMES[type][language==='en'?1:0]}</option>`).join('');
  const versions=c.versions.length?c.versions:[];
  const restrict=`<section class="home-panel plugins-restrict"><h2>${l('Limitar a una versión','Limit to a version')}</h2>
   <p class="muted small">${l('Activa todo el contenido introducido hasta la versión elegida y desactiva lo posterior, en mapas, clases, Monsters, Items y mini games. El contenido de versión desconocida no cambia.','Turns on all content introduced up to the chosen version and turns off later content, across maps, classes, Monsters, Items and mini games. Content of an unknown version does not change.')}</p>
   <div class="plugins-inline"><label>${l('Versión','Version')}<select id="pl-target" data-pl-content="target" ${versions.length?'':'disabled'}><option value="">${l('Elige una versión','Choose a version')}</option>${versions.map(v=>`<option value="${esc(v.name)}" ${v.name===c.target?'selected':''}>${esc(versionCaption(v.value,language))}</option>`).join('')}</select></label>
   <button type="button" class="button primary" data-pl-action="review-restrict" ${c.target&&!state.review?'':'disabled'}>${l('Revisar restricción','Review restriction')}</button></div></section>`;
  const filters=`<div class="plugins-filters"><label>${l('Tipo','Type')}<select id="pl-ctype" data-pl-content="type">${typeOptions}</select></label>
   <label>${l('Estado','State')}<select id="pl-cstate" data-pl-content="state"><option value="all" ${c.state==='all'?'selected':''}>${l('Todos','All')}</option><option value="active" ${c.state==='active'?'selected':''}>${l('Solo activos','Active only')}</option><option value="inactive" ${c.state==='inactive'?'selected':''}>${l('Solo inactivos','Inactive only')}</option></select></label>
   <label>${l('Buscar','Search')}<input id="pl-ctext" type="search" data-pl-content="text" value="${esc(c.text)}" maxlength="40" placeholder="${l('Número, nombre o versión','Number, name or version')}"></label>
   <button type="button" class="button" data-pl-action="content-search">${l('Buscar','Search')}</button></div>`;
  let table='';
  if(c.loading)table=`<p class="muted" role="status">${l('Consultando contenido…','Loading content…')}</p>`;
  else if(c.error)table=`<p class="home-alert" role="alert">${esc(c.error)}</p>`;
  else if(c.page){
   const p=c.page;
   const rows=p.items.map(row=>{
    const pending=c.pending.get(row.id),shown=pending?pending.active:row.isActive;
    return `<tr class="${pending?'selected':''}"><td><input type="checkbox" aria-label="${l('Activo','Active')} ${esc(row.name)}" data-pl-entry="${row.id}" ${shown?'checked':''} ${state.review?'disabled':''}></td><td>${esc(row.key)}</td><td>${esc(row.name)}</td>
     <td>${esc(versionCaption(versionValue(row.introducedIn,p.versions),language))}</td><td>${pending?`<span class="plugins-badge warn">${pending.active?l('Se activará','Will activate'):l('Se desactivará','Will deactivate')}</span>`:badge(row.isActive,l)}</td></tr>`;
   }).join('');
   const first=p.items.length?p.offset+1:0,last=p.offset+p.items.length;
   table=`<p class="muted small" role="status">${l('Activos','Active')}: ${p.activeCount} / ${p.total} · ${l('Mostrando','Showing')} ${first}–${last}</p>`
    +(p.items.length?`<div class="history-table-wrap"><table class="comp-table plugins-table"><thead><tr><th>${l('Activo','Active')}</th><th>${l('Número','Number')}</th><th>${l('Nombre','Name')}</th><th>${l('Introducido en','Introduced in')}</th><th>${l('Estado','State')}</th></tr></thead><tbody>${rows}</tbody></table></div>`
     :`<p class="history-empty">${l('No hay entradas con este filtro.','No entries match this filter.')}</p>`)
    +`<footer class="history-pagination"><div><button type="button" class="button" data-pl-action="page-shown-on" ${p.items.length&&!state.review?'':'disabled'}>${l('Activar mostrados','Activate shown')}</button><button type="button" class="button" data-pl-action="page-shown-off" ${p.items.length&&!state.review?'':'disabled'}>${l('Desactivar mostrados','Deactivate shown')}</button></div>
     <div><button type="button" class="button" data-pl-action="content-previous" ${p.offset>0?'':'disabled'}>${l('Anterior','Previous')}</button><button type="button" class="button" data-pl-action="content-next" ${p.offset+CONTENT_PAGE_SIZE<p.total?'':'disabled'}>${l('Siguiente','Next')}</button></div></footer>`;
  }
  const count=c.pending.size;
  const pendingBar=`<div class="plugins-pending" role="status"><span>${count?`${count} ${l('cambios marcados (se conservan al cambiar de página o tipo)','marked changes (kept across pages and types)')}`:l('Marca o desmarca entradas para preparar cambios.','Tick or untick entries to prepare changes.')}</span>
   <button type="button" class="button" data-pl-action="content-discard" ${count&&!state.review?'':'disabled'}>${l('Descartar','Discard')}</button><button type="button" class="button primary" data-pl-action="review-content" ${count&&!state.review?'':'disabled'}>${l('Revisar cambios','Review changes')}</button></div>`;
  return `<p class="muted small">${esc(liveNote('content',language))}</p>`+restrict+`<section class="home-panel"><h2>${l('Entradas','Entries')}</h2>`+filters+pendingBar+table+'</section>';
 }

 function commandsTab(l){
  if(state.listLoading&&!state.list)return `<p class="muted" role="status">${l('Consultando comandos…','Loading commands…')}</p>`;
  if(state.listError)return `<p class="home-alert" role="alert">${esc(state.listError)}</p>`;
  const language=lang(),f=state.commandFilter,rows=chatCommandRows(state.list.plugins,f),total=state.list.plugins.filter(p=>p.chatCommand).length;
  const option=(value,label)=>`<option value="${value}" ${value===f.status?'selected':''}>${label}</option>`;
  const mark=(on,known)=>known?(on?`<span class="plugins-badge good">${l('Sí','Yes')}</span>`:`<span class="muted">—</span>`):`<span class="muted">?</span>`;
  const params=cmd=>cmd.parameters.length?`<details><summary class="muted small">${l('Parámetros','Parameters')} (${cmd.parameters.length})</summary><ul class="small">${cmd.parameters.map(p=>`<li><code>${esc(p.name)}</code>${p.shortName?` (${esc(p.shortName)})`:''} · ${esc(p.type)}${p.required?' · '+l('obligatorio','required'):''}${p.values.length?' · '+p.values.map(esc).join(' | '):''}</li>`).join('')}</ul></details>`:'';
  const body=rows.map(({plugin,command,known,normal,gameMaster})=>`<tr><td><code>${esc(command.command)}</code></td><td><strong>${esc(command.name)}</strong><p class="small muted">${esc(command.description)}</p></td>
   <td><code class="small">${esc(command.usage)}</code>${params(command)}</td><td>${esc(STATUS_NAMES[command.minimumStatus]?.[language==='en'?1:0]??command.minimumStatus)}</td>
   <td>${mark(normal,known)}</td><td>${mark(gameMaster,known)}</td><td>${badge(plugin.configured?plugin.active:null,l)}</td>
   <td><div class="plugins-actions">${plugin.configured?`<button type="button" class="button" data-pl-action="toggle" data-pl-id="${plugin.id}" ${state.review?'disabled':''}>${plugin.active?l('Desactivar','Deactivate'):l('Activar','Activate')}</button>`:''}
    ${plugin.editableSettings>0&&plugin.configured?`<button type="button" class="button" data-pl-action="command-settings" data-pl-id="${plugin.id}">${l('Ajustes','Settings')}</button>`:''}</div></td></tr>`).join('');
  return `<p class="muted small">${l('Un comando funciona si su plugin está activo y el personaje tiene al menos el estado mínimo. El estado mínimo lo fija el código del comando: no se cambia en OpenMU ni en Studio. El estado de Game Master del personaje se cambia en Cuentas.','A command works when its plugin is active and the character has at least the minimum status. The minimum status is set by the command’s code: it cannot be changed in OpenMU or Studio. A character’s Game Master status is changed in Accounts.')}</p>
   <div class="plugins-filters"><label>${l('Buscar','Search')}<input id="pl-csearch" type="search" data-pl-command="search" value="${esc(f.search)}" maxlength="60" placeholder="/item"></label>
   <label>${l('Quién puede usarlo','Who can use it')}<select id="pl-cstatus" data-pl-command="status">${option('all',l('Todos','All'))}${option('normal',l('Todos los jugadores','All players'))}${option('gameMaster',l('Solo Game Master','Game Master only'))}${option('inactive',l('Desactivados','Turned off'))}</select></label>
   <a class="plain-link" href="${openMu('/chat-commands')}" target="_blank" rel="noopener">${l('Comandos en OpenMU','Commands in OpenMU')} ↗</a></div>
   <p class="muted small" role="status">${rows.length} ${l('de','of')} ${total} ${l('comandos','commands')}</p>`
   +(rows.length?`<div class="history-table-wrap"><table class="comp-table plugins-table"><thead><tr><th>${l('Comando','Command')}</th><th>${l('Qué hace','What it does')}</th><th>${l('Uso','Usage')}</th><th>${l('Estado mínimo','Minimum status')}</th><th>${l('Jugador normal','Normal player')}</th><th>Game Master</th><th>${l('Plugin','Plugin')}</th><th>${l('Acciones','Actions')}</th></tr></thead><tbody>${body}</tbody></table></div>`
    :`<p class="history-empty">${l('Ningún comando coincide con el filtro.','No command matches the filter.')}</p>`);
 }

 function reviewDialog(l){
  const r=state.review;if(!r)return '';
  const language=lang(),change=r.preview?.change;
  let diff='';
  if(change&&r.kind==='active'){
   diff=`<div><dt>Plugin</dt><dd>${esc(r.name)}</dd></div><div><dt>${l('Estado','State')}</dt><dd>${change.before.active?l('Activo','Active'):l('Inactivo','Inactive')} → <strong>${change.after.active?l('Activo','Active'):l('Inactivo','Inactive')}</strong></dd></div>`;
  }else if(change&&r.kind==='settings'){
   diff=`<div><dt>Plugin</dt><dd>${esc(r.name)}</dd></div>`+Object.keys(change.after.settings).map(key=>`<div><dt>${esc(r.captions?.[key]??key)}</dt><dd>${esc(showValue(change.before.settings[key],language))} → <strong>${esc(showValue(change.after.settings[key],language))}</strong></dd></div>`).join('');
  }else if(change){
   const types=Object.entries(change.types).map(([type,entry])=>{
    const list=value=>Array.isArray(value)?(value.length?value.slice(0,60).map(esc).join(', ')+(value.length>60?` … (+${value.length-60})`:''):'—'):String(value);
    return `<div><dt>${CONTENT_NAMES[type]?.[language==='en'?1:0]??esc(type)}</dt><dd>${l('Activar','Activate')}: ${list(entry.activate)}<br>${l('Desactivar','Deactivate')}: ${list(entry.deactivate)}</dd></div>`;
   }).join('');
   diff=(r.kind==='restrict'?`<div><dt>${l('Versión','Version')}</dt><dd>${esc(r.caption)}</dd></div>`:'')
    +`<div><dt>${l('Total','Total')}</dt><dd>${change.activated} ${l('se activan','activate')} · ${change.deactivated} ${l('se desactivan','deactivate')}</dd></div>`+types
    +(change.keysOmitted?`<div><dt></dt><dd class="muted small">${l('La lista es larga: OpenMU solo muestra cantidades.','The list is long: OpenMU shows counts only.')}</dd></div>`:'');
  }
  const empty=change&&r.kind!=='active'&&r.kind!=='settings'&&change.activated+change.deactivated===0;
  const phase=r.phase;
  const status=phase==='previewing'?l('Preparando la revisión en OpenMU…','Preparing the review in OpenMU…')
   :phase==='applying'?l('Aplicando…','Applying…')
   :phase==='applied'?l('Cambio aplicado y registrado en Auditoría.','Change applied and recorded in Audit.')
   :phase==='uncertain'?r.message
   :phase==='error'?r.message:'';
  const note=liveNote(r.kind==='active'?'active':r.kind==='settings'?'settings':'content',language);
  const guidance=r.preview?.restartRequired&&phase==='ready'?`<p class="muted small">${l('OpenMU recuerda: ','OpenMU notes: ')}${esc(r.preview.restartGuidance??'')}</p>`:'';
  const expires=r.preview?.expiresAt&&phase==='ready'?`<p class="muted small">${l('La revisión vence a las ','The review expires at ')}${esc(new Date(r.preview.expiresAt).toLocaleTimeString(language))}.</p>`:'';
  const buttons=phase==='ready'?`<button type="button" class="button" data-pl-action="review-cancel">${l('Cancelar','Cancel')}</button>${empty?'':`<button type="button" class="button primary" data-pl-action="review-apply">${l('Confirmar y aplicar','Confirm and apply')}</button>`}`
   :phase==='uncertain'?`<a class="button" href="${STUDIO_AUDIT_PATH}">${l('Abrir Auditoría','Open Audit')}</a><button type="button" class="button primary" data-pl-action="review-check">${l('Comprobar estado','Check state')}</button>`
   :['applied','error'].includes(phase)?`<button type="button" class="button primary" data-pl-action="review-close">${l('Cerrar','Close')}</button>`:'';
  return `<dialog id="pl-review" class="studio-account-review plugins-review" aria-labelledby="pl-review-title"><div class="review-heading"><h2 id="pl-review-title">${esc(r.title)}</h2></div>
   ${diff?`<dl class="review-diff">${diff}</dl>`:''}${empty?`<p>${l('No hay nada que cambiar: el estado guardado ya coincide.','Nothing to change: the saved state already matches.')}</p>`:''}
   ${phase==='ready'||phase==='applied'?`<p class="small">${esc(note)}</p>`:''}${guidance}${expires}
   <p role="status" class="${phase==='error'||phase==='uncertain'?'plugins-error':''}">${esc(status)}</p>${r.detail?`<p class="muted small">OpenMU: ${esc(r.detail)}</p>`:''}
   <div class="review-actions">${buttons}</div></dialog>`;
 }

 function draw(){
  if(disposed)return;
  const language=lang(),l=(es,en)=>language==='en'?en:es,title=l('Plugins y contenido','Plugins and content');
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const active=doc.activeElement,focusId=active&&content.contains(active)?active.id:null,caret=focusId&&typeof active.selectionStart==='number'?active.selectionStart:null;
  const hadDialog=!!content.querySelector('#pl-review');
  const notes=state.signIn?studioSignInNotice(state.signIn,hostname,l):'';
  const body=state.tab==='plugins'?pluginsTab(l):state.tab==='content'?contentTab(l):commandsTab(l);
  content.innerHTML=header(l)+notes+tabs(l)+noticeBlock(l)+`<div class="plugins-body">${body}</div>`+reviewDialog(l);
  const dialog=content.querySelector('#pl-review');
  if(dialog){dialog.showModal?.();(dialog.querySelector('.review-actions .button.primary')??dialog.querySelector('.review-actions .button'))?.focus();}
  else if(focusId){const node=(/^[A-Za-z0-9_-]+$/.test(focusId)?content.querySelector('#'+focusId):null);node?.focus({preventScroll:true});if(caret!==null&&node?.setSelectionRange)try{node.setSelectionRange(caret,caret);}catch{}}
  else if(hadDialog)content.querySelector('[data-pl-tab][aria-current]')?.focus({preventScroll:true});
 }

 // ---------- Data ----------
 const errorText=(error,fallback)=>{if(error?.status===401||error?.status===428)state.signIn=error.status;return error?.message||fallback;};
 async function loadList(){
  state.listLoading=true;state.listError='';draw();
  try{state.list=await api('plugins');state.signIn=0;}
  catch(error){state.listError=errorText(error,'No se pudo consultar la lista de plugins.');}
  state.listLoading=false;
  if(state.selectedId&&!state.list?.plugins.some(row=>row.id===state.selectedId&&row.editableSettings>0))closeSettings();
  draw();
 }
 async function loadSettings(id){
  state.selectedId=id;state.settings=null;state.settingsError='';state.settingsLoading=true;state.drafts={};draw();
  try{const value=await api('settings?id='+encodeURIComponent(id));if(state.selectedId===id)state.settings=value;}
  catch(error){if(state.selectedId===id)state.settingsError=errorText(error,'No se pudieron consultar los ajustes.');}
  if(state.selectedId===id){state.settingsLoading=false;draw();}
 }
 function closeSettings(){state.selectedId=null;state.settings=null;state.drafts={};state.settingsError='';}
 async function loadContent(){
  const c=state.content;c.loading=true;c.error='';draw();
  const query=new URLSearchParams({type:c.type,state:c.state,offset:String(c.offset)});if(c.text.trim())query.set('text',c.text.trim());
  try{c.page=await api('content?'+query);c.versions=c.page.versions;state.signIn=0;}
  catch(error){c.page=null;c.error=errorText(error,'No se pudo consultar el contenido.');}
  c.loading=false;draw();
 }
 function setTab(tab){
  if(!TABS.includes(tab)||state.review)return;
  state.tab=tab;state.notice=null;
  try{const url=new URL(win.location.href);url.searchParams.set('tab',tab);win.history.replaceState(null,'',url);}catch{}
  if(tab==='content'&&!state.content.page&&!state.content.loading)void loadContent();
  draw();
 }

 // ---------- Reviews ----------
 async function startReview(review){
  state.review={...review,phase:'previewing',preview:null,message:'',detail:''};state.notice=null;draw();
  try{
   const preview=await api(review.path,{...review.command,apply:false});
   if(!state.review)return;
   const stale=review.expectBefore&&!review.expectBefore(preview.change);
   state.review={...state.review,preview,phase:stale?'error':'ready',message:stale?(lang()==='en'?'The saved state changed since you loaded it. Close, refresh and try again.':'El estado guardado cambió desde que lo consultaste. Cierra, actualiza y vuelve a intentarlo.'):''};
  }catch(error){if(state.review)state.review={...state.review,phase:'error',message:errorText(error,'No se pudo preparar la revisión.'),detail:error?.detail??''};}
  draw();
 }
 async function applyReview(){
  const r=state.review;if(!r||r.phase!=='ready')return;
  if(Date.parse(r.preview.expiresAt)<=Date.now()){state.review={...r,phase:'error',message:lang()==='en'?'The review expired. Close and prepare it again.':'La revisión venció. Cierra y vuelve a prepararla.'};draw();return;}
  state.review={...r,phase:'applying'};draw();
  try{
   const result=await api(r.path,{...r.command,apply:true,confirmationToken:r.preview.confirmationToken});
   if(JSON.stringify(result.change)!==JSON.stringify(r.preview.change))throw Object.assign(new Error(lang()==='en'?'OpenMU applied a different change than reviewed. Check Audit.':'OpenMU aplicó un cambio distinto del revisado. Revisa Auditoría.'),{uncertain:true});
   state.review={...state.review,phase:'applied'};try{await r.after?.();}catch{}
  }catch(error){
   if(!state.review)return;
   state.review={...state.review,phase:error?.uncertain||error?.status===503||!error?.status?'uncertain':'error',message:errorText(error,'No se pudo aplicar el cambio.'),detail:error?.detail??''};
  }
  draw();
 }
 /** After an unconfirmed apply: a new preview of the same change shows whether anything is still missing. */
 async function checkReview(){
  const r=state.review;if(!r)return;
  state.review={...r,phase:'previewing'};draw();
  try{
   const applied=await r.verify();
   if(!state.review)return;
   const en=lang()==='en';
   state.review={...state.review,phase:applied===true?'applied':applied===false?'error':'uncertain',
    message:applied===true?(en?'Verified: the saved state matches the change.':'Comprobado: el estado guardado coincide con el cambio.')
     :applied===false?(en?'The change was not saved. You can prepare it again.':'El cambio no se guardó. Puedes prepararlo otra vez.')
     :(en?'The state changed in another way. Check Audit before retrying.':'El estado cambió de otra forma. Revisa Auditoría antes de repetir.')};
   if(applied===true)try{await r.after?.();}catch{}
  }catch(error){if(state.review)state.review={...state.review,phase:'uncertain',message:errorText(error,'No se pudo comprobar el estado.')};}
  draw();
 }
 function closeReview(){const done=state.review?.phase==='applied';state.review=null;if(done)state.notice={kind:'ok',text:lang()==='en'?'Change applied.':'Cambio aplicado.'};draw();}

 function reviewToggle(id){
  const row=state.list?.plugins.find(p=>p.id===id);if(!row||!row.configured)return;
  const en=lang()==='en',target=!row.active;
  void startReview({kind:'active',path:'active',name:row.name,command:{pluginId:row.id,active:target},
   title:target?(en?'Activate plugin':'Activar plugin'):(en?'Deactivate plugin':'Desactivar plugin'),
   expectBefore:change=>change.before.active===row.active,
   verify:async()=>{await loadList();const now=state.list?.plugins.find(p=>p.id===id);return now?.active===target?true:now?.active===row.active?false:null;},
   after:()=>loadList()});
 }
 function reviewSettings(){
  const s=state.settings;if(!s)return;
  let patch;
  try{patch=buildSettingsPatch(s.fields,state.drafts,lang());}
  catch(error){state.notice={kind:'error',text:error.message};draw();return;}
  if(!Object.keys(patch).length){state.notice={kind:'error',text:lang()==='en'?'Change a value before reviewing.':'Cambia algún valor antes de revisar.'};draw();return;}
  const sorted={};for(const key of Object.keys(patch).sort())sorted[key]=patch[key];
  const id=s.pluginId,fingerprint=s.stateFingerprint,captions=Object.fromEntries(s.fields.map(f=>[f.name,f.caption]));
  void startReview({kind:'settings',path:'settings',name:s.name,captions,command:{pluginId:id,patch:sorted},title:lang()==='en'?'Change plugin settings':'Cambiar ajustes del plugin',
   expectBefore:change=>change.stateFingerprint===fingerprint,
   verify:async()=>{const now=await api('settings?id='+encodeURIComponent(id));return now.stateFingerprint===state.review?.preview?.change.afterStateFingerprint?true:now.stateFingerprint===fingerprint?false:null;},
   after:async()=>{await loadList();if(state.selectedId===id)await loadSettings(id);}});
 }
 const contentVerify=(path,command)=>async()=>{const again=await api(path,{...command,apply:false});return again.change.activated+again.change.deactivated===0?true:null;};
 function reviewContent(){
  const c=state.content,activateIds=[],deactivateIds=[];
  for(const [id,entry] of c.pending)(entry.active?activateIds:deactivateIds).push(id);
  const command={activateIds,deactivateIds};
  void startReview({kind:'content',path:'content/set',command,title:lang()==='en'?'Change content':'Cambiar contenido',
   expectBefore:change=>change.activated===activateIds.length&&change.deactivated===deactivateIds.length,
   verify:contentVerify('content/set',command),after:async()=>{c.pending.clear();await loadContent();}});
 }
 function reviewRestrict(){
  const c=state.content,version=c.versions.find(v=>v.name===c.target);if(!version)return;
  const command={target:version.name},caption=versionCaption(version.value,lang());
  void startReview({kind:'restrict',path:'content/restrict',command,caption,title:(lang()==='en'?'Limit content to ':'Limitar contenido a ')+caption,
   verify:contentVerify('content/restrict',command),after:async()=>{c.pending.clear();await loadContent();}});
 }

 // ---------- Events ----------
 function onClick(event){
  const tab=event.target.closest('[data-pl-tab]');
  if(tab){setTab(tab.dataset.plTab);return;}
  if(event.target.closest('[data-studio-recheck]')){state.signIn=0;void loadList();if(state.tab==='content')void loadContent();return;}
  const button=event.target.closest('[data-pl-action]');if(!button||button.disabled)return;
  const action=button.dataset.plAction,id=button.dataset.plId,c=state.content;
  if(action==='refresh'){if(state.review)return;void loadList();if(state.tab==='content')void loadContent();if(state.selectedId)void loadSettings(state.selectedId);}
  else if(action==='dismiss'){state.notice=null;draw();}
  else if(action==='toggle')reviewToggle(id);
  else if(action==='settings'){if(state.selectedId===id){closeSettings();draw();}else void loadSettings(id);}
  else if(action==='command-settings'){const row=state.list?.plugins.find(p=>p.id===id);state.filter={search:row?.name??'',state:'all',point:'',internal:false};state.pluginOffset=0;setTab('plugins');void loadSettings(id);}
  else if(action==='plugins-previous'||action==='plugins-next'){state.pluginOffset=Math.max(0,state.pluginOffset+(action==='plugins-next'?50:-50));draw();}
  else if(action==='discard-settings'){state.drafts={};draw();}
  else if(action==='review-settings')reviewSettings();
  else if(action==='review-content')reviewContent();
  else if(action==='review-restrict')reviewRestrict();
  else if(action==='review-apply')void applyReview();
  else if(action==='review-check')void checkReview();
  else if(action==='review-cancel'||action==='review-close')closeReview();
  else if(action==='content-search'){c.offset=0;void loadContent();}
  else if(action==='content-previous'){c.offset=Math.max(0,c.offset-CONTENT_PAGE_SIZE);void loadContent();}
  else if(action==='content-next'){c.offset+=CONTENT_PAGE_SIZE;void loadContent();}
  else if(action==='content-discard'){c.pending.clear();draw();}
  else if(action==='page-shown-on'||action==='page-shown-off'){
   const value=action==='page-shown-on';
   for(const row of c.page?.items??[])if(row.isActive===value)c.pending.delete(row.id);else c.pending.set(row.id,{active:value});
   draw();
  }
 }
 function onChange(event){
  const target=event.target,c=state.content;
  if(target.dataset.plFilter){const key=target.dataset.plFilter;state.filter={...state.filter,[key]:key==='internal'?target.checked:target.value};state.pluginOffset=0;draw();return;}
  if(target.dataset.plCommand){state.commandFilter={...state.commandFilter,[target.dataset.plCommand]:target.value};draw();return;}
  if(target.dataset.plField){
   const field=state.settings?.fields.find(f=>f.name===target.dataset.plField);if(!field)return;
   const value=field.kind==='boolean'?target.checked:target.value;
   if(value===field.value||field.kind!=='boolean'&&String(value)===String(field.value??''))delete state.drafts[field.name];else state.drafts[field.name]=value;
   if(event.type==='change'){draw();return;}
   const dirty=Object.keys(state.drafts).length>0&&!state.review;
   for(const node of root.querySelectorAll('[data-pl-action="review-settings"],[data-pl-action="discard-settings"]'))node.disabled=!dirty;
   return;
  }
  if(target.dataset.plEntry){
   const row=c.page?.items.find(item=>item.id===target.dataset.plEntry);if(!row)return;
   if(target.checked===row.isActive)c.pending.delete(row.id);else c.pending.set(row.id,{active:target.checked});
   draw();return;
  }
  const key=target.dataset.plContent;if(!key)return;
  if(key==='text'){c.text=target.value;if(event.type==='change'){c.offset=0;void loadContent();}return;}
  if(key==='target'){c.target=target.value;draw();return;}
  if(event.type!=='change')return;
  c[key]=target.value;c.offset=0;void loadContent();
 }
 function onInput(event){
  const target=event.target;
  if(target.dataset.plFilter||target.dataset.plCommand){onChange(event);return;}
  if(target.dataset.plField||target.dataset.plContent==='text')onChange(event);
 }
 function onCancel(event){if(event.target.id!=='pl-review')return;event.preventDefault();if(['ready','applied','error'].includes(state.review?.phase))closeReview();}
 function onLeave(event){if(state.review&&['applying','uncertain'].includes(state.review.phase)||Object.keys(state.drafts).length||state.content.pending.size){event.preventDefault();event.returnValue='';}}
 root.addEventListener('click',onClick);root.addEventListener('change',onChange);root.addEventListener('input',onInput);root.addEventListener('cancel',onCancel,true);
 win?.addEventListener('beforeunload',onLeave);
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 draw();
 const ready=Promise.all([loadList(),state.tab==='content'?loadContent():null]);
 return {state,ready,draw,dispose(){disposed=true;disposeLanguage?.();root.removeEventListener('click',onClick);root.removeEventListener('change',onChange);root.removeEventListener('input',onInput);root.removeEventListener('cancel',onCancel,true);win?.removeEventListener('beforeunload',onLeave);doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);}};
}

if(typeof document!=='undefined'&&document.getElementById('plugins-root'))mountPlugins(document.getElementById('plugins-root'));
