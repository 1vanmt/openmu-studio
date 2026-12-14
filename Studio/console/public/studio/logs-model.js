import {studioSignInNotice} from './studio-sign-in-notice.js';
import {renderStudioSidebar} from './studio-sidebar.js';

export const LOG_LEVELS=['error','warning','info'];
export const LOG_LIMITS=[100,200,500];
const FILE_NAME=/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);

export function createLogsState(){
 return {phase:'idle',files:null,filesTruncated:false,available:true,view:'errors24',file:null,level:'error',text:'',sinceHours:'24',limit:200,result:null,error:null,accessStatus:null,
  follow:false,followFailures:0,followedAt:null,followPaused:false};
}

/** The scope and filters of the current view, as written in a download header. */
export function viewDescription(state){
 const scope=state.view==='errors24'?'errors of the last 24 h, recent files':state.file?'file '+state.file:'recent files';
 const filters=[state.level?'level '+state.level+(state.level==='warning'?' and above':''):'',String(state.text??'').trim()?'text "'+String(state.text).trim()+'"':'',
  state.sinceHours?'last '+state.sinceHours+' h':'','newest '+state.limit].filter(Boolean).join(', ');
 return {scope,filters};
}

/** The quick view: errors from every recently written file during the last 24 hours. */
export function applyView(state,view,file=null){
 state.view=view;
 if(view==='errors24'){state.file=null;state.level='error';state.sinceHours='24';state.text='';}
 else{state.file=file;state.level='';state.sinceHours='';}
 return state;
}

/** Builds the query string for /api/studio-logs/tail; the same rules the server enforces. */
export function tailQuery(state){
 const params=new URLSearchParams();
 if(state.file){if(!FILE_NAME.test(state.file))throw new Error('Nombre de archivo no válido.');params.set('file',state.file);}
 if(state.level){if(!LOG_LEVELS.includes(state.level))throw new Error('Nivel no válido.');params.set('level',state.level);}
 const text=String(state.text??'').trim();
 if(text.length>200)throw new Error('El texto admite 200 caracteres como máximo.');
 if(text)params.set('text',text);
 if(state.sinceHours){const n=Number(state.sinceHours);if(!Number.isInteger(n)||n<1||n>720)throw new Error('Las horas deben estar entre 1 y 720.');params.set('sinceHours',String(n));}
 if(!LOG_LIMITS.includes(Number(state.limit)))throw new Error('Límite no válido.');
 params.set('limit',String(Number(state.limit)));
 return params;
}

export function formatSize(bytes){
 if(!Number.isFinite(bytes)||bytes<0)return '—';
 if(bytes<1024)return bytes+' B';
 if(bytes<1048576)return (bytes/1024).toFixed(1)+' KB';
 return (bytes/1048576).toFixed(1)+' MB';
}
export function formatTime(value,language='es'){
 const time=Date.parse(value);
 if(!Number.isFinite(time))return '—';
 return new Intl.DateTimeFormat(language==='en'?'en-GB':'es-ES',{dateStyle:'short',timeStyle:'medium'}).format(new Date(time));
}

/** Text of the level filter: OpenMU only matches one level, so Studio makes "warning" mean warning and above. */
export function levelFilterLabel(level,language='es'){
 if(level==='warning')return language==='en'?'Warnings and errors':'Avisos y errores';
 if(level==='error')return language==='en'?'Errors only':'Solo errores';
 return levelLabel(level,language);
}

export function levelLabel(level,language='es'){
 const es={error:'Error',warning:'Aviso',info:'Info',other:'Otro'},en={error:'Error',warning:'Warning',info:'Info',other:'Other'};
 return (language==='en'?en:es)[level]??level;
}

function entryRow(entry,language){
 const [first,...rest]=entry.text.split('\n');
 const time=entry.timestamp?formatTime(entry.timestamp,language):'—';
 return `<li class="logs-entry logs-${esc(entry.level)}"><div class="logs-entry-head"><time datetime="${esc(entry.timestamp??'')}">${esc(time)}</time><span class="history-badge logs-level-${esc(entry.level)}">${esc(levelLabel(entry.level,language))}</span><code>${esc(entry.file)}</code></div><pre class="logs-text">${esc(first)}</pre>${rest.length?`<details><summary>${rest.length} ${language==='en'?'more lines':'líneas más'}</summary><pre class="logs-text">${esc(rest.join('\n'))}</pre></details>`:''}</li>`;
}

export function renderLogs(state,{hostname='127.0.0.1',language='es'}={}){
 const t=(es,en)=>language==='en'?en:es;
 const loading=state.phase==='loading';
 const files=state.files??[];
 const result=state.result;
 const entries=result?.entries??[];
 const scope=state.file?esc(state.file):t('archivos recientes','recent files');
 const list=state.files===null?`<p class="history-empty" role="status">${t('Consultando archivos…','Loading files…')}</p>`
  :!state.available?`<p class="history-empty">${t('Este servidor no guarda registros locales. Usa Grafana/Loki.','This server keeps no local logs. Use Grafana/Loki.')}</p>`
  :!files.length?`<p class="history-empty">${t('No hay archivos de registro.','There are no log files.')}</p>`
  :`<ul class="logs-files">${files.map(f=>`<li><button class="button${state.file===f.name&&state.view==='file'?' primary':''}" data-logs-action="open" data-file="${esc(f.name)}" ${loading?'disabled':''}><strong>${esc(f.name)}</strong><span>${esc(formatSize(f.size))} · ${esc(formatTime(f.modified,language))}</span></button></li>`).join('')}</ul>${state.filesTruncated?`<small>${t('Se muestran los 50 más recientes.','Showing the 50 most recent.')}</small>`:''}`;
 const body=result===null?`<p class="history-empty" role="status">${loading?t('Consultando registros…','Loading logs…'):t('Elige una vista o un archivo.','Pick a view or a file.')}</p>`
  :!result.available?`<p class="history-empty">${t('Este servidor no guarda registros locales.','This server keeps no local logs.')}</p>`
  :entries.length?`<ol class="logs-list">${entries.map(e=>entryRow(e,language)).join('')}</ol>`
  :`<p class="history-empty">${t('Ninguna línea coincide con el filtro.','No lines match the filter.')}</p>`;
 const notes=result?.available?`<p class="logs-notes">${result.matches} ${t('coincidencias','matches')}${result.truncated?' · '+t('se muestran las más recientes','showing the newest'):''}${result.partial?' · '+t('solo se leyó el último 1 MB de cada archivo','only the last 1 MB of each file was read'):''} · ${t('contraseñas, tokens y direcciones aparecen ocultos','passwords, tokens and addresses are hidden')}</p>`:'';
 const skipped=result?.skippedFiles?.length?`<p class="logs-notes logs-skipped" role="alert">${t('No se pudo leer','Could not read')}: ${result.skippedFiles.map(esc).join(', ')} (${t('bloqueado o sin permiso','locked or no permission')})</p>`:'';
 return `<div class="history-shell logs-shell">${renderStudioSidebar({active:'logs',hostname,language})}<main class="history-main"><header class="history-topbar"><span>Studio / ${t('Registros','Logs')}</span><span>${t('Administración local','Local administration')}</span></header><div class="history-content"><header class="history-heading studio-cover"><div><p class="eyebrow">${t('SOLO LECTURA','READ ONLY')}</p><h1>${t('Registros del servidor','Server logs')}</h1><p>${t('Las líneas más recientes primero. Aquí no se borra ni se cambia nada. Las descargas son de texto y ocultan contraseñas, claves y direcciones; un archivo se descarga con sus 500 entradas más recientes.','Newest lines first. Nothing is deleted or changed here. Downloads are plain text with passwords, keys and addresses hidden; a file downloads with its newest 500 entries.')}</p></div><div class="logs-actions"><button id="logs-follow" class="button${state.follow?' primary':''}" data-logs-action="follow" aria-pressed="${state.follow}">${state.follow?t('■ Dejar de seguir','■ Stop following'):t('▶ Seguir en vivo','▶ Follow live')}</button><button id="logs-download-view" class="button" data-logs-action="download-view" ${entries.length?'':'disabled'}>${t('Descargar vista','Download view')}</button>${state.file&&FILE_NAME.test(state.file)?`<a id="logs-download-file" class="button" href="/api/studio-logs/download?file=${encodeURIComponent(state.file)}" download>${t('Descargar archivo','Download file')}</a>`:''}<button id="logs-refresh" class="button" data-logs-action="refresh" ${loading?'disabled':''}>${loading?t('Consultando…','Loading…'):t('↻ Actualizar','↻ Refresh')}</button></div></header>${state.follow?`<p class="logs-notes logs-follow" role="status">${state.followPaused?t('Seguimiento en pausa mientras la pestaña está oculta.','Following is paused while the tab is hidden.'):state.followFailures?t('OpenMU no respondió; se reintenta con espera creciente.','OpenMU did not answer; retrying with a growing wait.'):t('Siguiendo: se actualiza cada pocos segundos','Following: updates every few seconds')+(state.followedAt?' · '+esc(formatTime(state.followedAt,language)):'')}</p>`:''}<div id="logs-status" role="status" aria-live="polite" class="history-feedback ${state.error?'error':''}">${esc(state.error??'')}</div>${studioSignInNotice(state.accessStatus,hostname,t)}<div class="history-workspace"><section class="history-card history-ledger"><div class="history-section-heading"><div><h2>${state.view==='errors24'?t('Solo errores de las últimas 24 h','Errors from the last 24 h only'):t('Archivo','File')+' · '+scope}</h2></div></div><form id="logs-filters" class="audit-filters"><fieldset><label>${t('Nivel','Level')}<select name="level"><option value="">${t('Todos','All')}</option>${LOG_LEVELS.map(l=>`<option value="${l}" ${state.level===l?'selected':''}>${esc(levelFilterLabel(l,language))}</option>`).join('')}</select></label><label>${t('Texto','Text')}<input name="text" maxlength="200" value="${esc(state.text)}" autocomplete="off"></label><label>${t('Últimas horas','Last hours')}<input name="sinceHours" type="number" min="1" max="720" value="${esc(state.sinceHours)}" placeholder="${t('todas','any')}"></label><label>${t('Máximo','Maximum')}<select name="limit">${LOG_LIMITS.map(n=>`<option ${Number(state.limit)===n?'selected':''}>${n}</option>`).join('')}</select></label><div class="audit-filter-actions"><button class="button primary" type="submit" ${loading?'disabled':''}>${t('Aplicar','Apply')}</button></div></fieldset></form>${notes}${skipped}<div class="logs-body">${body}</div></section><aside class="history-tools"><section class="history-card"><p class="eyebrow">${t('VISTA RÁPIDA','QUICK VIEW')}</p><button class="button${state.view==='errors24'?' primary':''}" data-logs-action="errors24" ${loading?'disabled':''}>${t('Solo errores de las últimas 24 h','Errors from the last 24 h only')}</button></section><section class="history-card"><p class="eyebrow">${t('ARCHIVOS','FILES')}</p>${list}</section></aside></div></div></main></div>`;
}
