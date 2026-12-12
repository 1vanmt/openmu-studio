import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {activityEntries,activityTarget,filterActivity,groupByDay} from './activity-model.js';

const FILTERS=[['all','Todo','All'],['studio','Studio','Studio'],['openmu','OpenMU','OpenMU'],['problems','Requieren atención','Need attention']];

export function mountActivity(root,{fetcher=fetch,doc=root.ownerDocument}={}){
 const lang=()=>studioLanguage(doc),hostname=doc.defaultView.location.hostname;
 const target=activityTarget(doc.defaultView.location.search),targeted=!!(target.account||target.character);
 const state={loading:true,filter:'all',studio:null,openmu:null,system:null,studioError:'',openmuStatus:0};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'activity',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-activity-topbar></span></div><div class="history-content home-content" data-activity-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-activity-content]'),topbar=root.querySelector('[data-activity-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);

 function draw(){
  const language=lang(),l=(es,en)=>language==='en'?en:es,title=l('Actividad','Activity');
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const head=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Studio y OpenMU en una sola lista','Studio and OpenMU in one list')}</p><h1>${title}</h1><p>${l('Lo último que se cambió en tu servidor, de lo más nuevo a lo más antiguo.','The latest changes on your server, newest first.')}</p></div><button type="button" class="button" data-activity-refresh ${state.loading?'disabled':''}>↻ ${l('Actualizar','Refresh')}</button></header>`;
  if(state.loading){content.innerHTML=head+`<p class="muted" role="status">${l('Consultando Studio y OpenMU…','Checking Studio and OpenMU…')}</p>`;return;}
  // OpenMU's audit does not say which account or character an entry touched, so a targeted view shows Studio operations only.
  const rows=activityEntries({studio:state.studio??[],openmu:targeted?[]:state.openmu??[],system:state.system??[]},language,target);
  const who=[target.character,target.account?l('cuenta ','account ')+target.account:''].filter(Boolean).join(' · ');
  const banner=targeted?`<p class="home-alert activity-target">${l('Actividad de ','Activity for ')}<strong>${esc(who)}</strong>. ${l('Solo operaciones de Studio: la auditoría de OpenMU no indica a quién afectó cada entrada.','Studio operations only: the OpenMU audit does not say whom each entry affected.')} <a class="plain-link" href="/studio/activity/">${l('Ver toda la actividad','Show all activity')}</a></p>`:'';
  const visible=filterActivity(rows,state.filter);
  const chips=`<div class="activity-filters" role="group" aria-label="${l('Filtrar actividad','Filter activity')}">${FILTERS.map(([key,es,en])=>`<button type="button" class="activity-chip" data-activity-filter="${key}" aria-pressed="${state.filter===key}">${language==='en'?en:es} <span>${filterActivity(rows,key).length}</span></button>`).join('')}</div>`;
  const notes=[
   state.system===null?`<p class="muted small" role="status">${l('No se pudo leer el registro del servidor (inicios, apagados y bloqueos levantados).','The server log could not be read (starts, stops and lifted bans).')}</p>`:'',
   state.studio===null?`<p class="home-alert" role="alert">${esc(state.studioError||l('No se pudo leer el registro de Studio.','Studio log could not be read.'))}</p>`:'',
   state.openmuStatus===401||state.openmuStatus===428?studioSignInNotice(state.openmuStatus,hostname,l):state.openmu===null?`<p class="home-alert" role="alert">${l('La auditoría de OpenMU no respondió; se muestran sólo las operaciones de Studio.','OpenMU audit did not respond; showing Studio operations only.')}</p>`:'',
  ].join('');
  if(state.studio===null&&state.openmu===null){content.innerHTML=head+notes;return;}
  const time=when=>new Date(when).toLocaleTimeString(language==='en'?'en':'es',{hour:'2-digit',minute:'2-digit'});
  const list=visible.length?groupByDay(visible,language).map(group=>`<section class="activity-day"><h2>${esc(group.label)}</h2><ol>${group.rows.map(row=>`<li class="activity-row">
   <time datetime="${esc(row.when)}">${esc(time(row.when))}</time>
   <span class="activity-source ${row.source}">${row.source==='studio'?'Studio':'OpenMU'}</span>
   <div><strong>${esc(row.title)}</strong>${row.area?`<span>${esc(row.area)}</span>`:''}</div>
   <span class="activity-state ${row.tone}">${esc(row.state)}</span>
   <a href="${row.href}">${l('Ver','Open')} →</a></li>`).join('')}</ol></section>`).join('')
   :`<p class="history-empty">${state.filter==='problems'?l('Nada pendiente: todo lo enviado quedó comprobado.','Nothing pending: everything sent was verified.'):l('Todavía no hay actividad.','No activity yet.')}</p>`;
  content.innerHTML=head+banner+notes+chips+`<div class="history-card activity-list">${list}</div>
   <p class="muted small rules-foot">${l('Muestra las 20 operaciones más recientes de Studio, los 25 registros más recientes de OpenMU y los últimos inicios, apagados y bloqueos levantados. Para buscar más atrás usa Historial o Auditoría.','Shows the 20 latest Studio operations, the 25 latest OpenMU entries and the latest starts, stops and lifted bans. Use History or Audit to look further back.')}</p>`;
 }
 async function readJson(path){
  const reply=await fetcher(path,{cache:'no-store',credentials:'same-origin',redirect:'error'});
  const body=await reply.json().catch(()=>null);
  return {status:reply.status,ok:reply.ok,body};
 }
 async function load(){
  state.loading=true;draw();
  const [studio,openmu,system]=await Promise.allSettled([readJson('/api/operations/history'+(targeted?'?'+new URLSearchParams(target):'')),readJson('/api/studio-accounts/audit'),readJson('/api/activity/system')]);
  const studioReply=studio.status==='fulfilled'?studio.value:null;
  state.studio=studioReply?.ok&&Array.isArray(studioReply.body?.items)?studioReply.body.items:null;
  state.studioError=studioReply&&!studioReply.ok?studioReply.body?.error??'':'';
  const auditReply=openmu.status==='fulfilled'?openmu.value:null;
  state.openmuStatus=auditReply?.status??0;
  state.openmu=auditReply?.ok&&Array.isArray(auditReply.body?.items)?auditReply.body.items:null;
  const systemReply=system.status==='fulfilled'?system.value:null;
  state.system=systemReply?.ok&&Array.isArray(systemReply.body?.items)?systemReply.body.items:null;
  state.loading=false;draw();
 }
 root.addEventListener('click',event=>{
  const chip=event.target.closest('[data-activity-filter]');
  if(chip){state.filter=chip.dataset.activityFilter;draw();root.querySelector(`[data-activity-filter="${state.filter}"]`)?.focus();return;}
  if(event.target.closest('[data-activity-refresh],[data-studio-recheck]'))void load();
 });
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 void load();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);};
}

if(typeof document!=='undefined'&&document.getElementById('activity-root'))mountActivity(document.getElementById('activity-root'));
