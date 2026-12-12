import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {siegeNpcName,npcStatus,defenseCounts,ownerLine} from './castle-siege-model.js';

// OpenMU state names in plain words; unknown states are shown as OpenMU sends them.
const STATES={Idle1:['Sin asedio','No siege'],Idle2:['Sin asedio','No siege'],Idle3:['Sin asedio','No siege'],RegisterGuild:['Inscripción de Guilds','Guild registration'],
 RegisterMark:['Entrega de Sign of Lord','Sign of Lord submission'],Notify:['Aviso de participantes','Participants announced'],Ready:['Preparación','Getting ready'],
 Start:['Asedio en curso','Siege in progress'],End:['Asedio terminado','Siege ended'],EndCycle:['Fin del ciclo','Cycle ended']};

export function mountCastleSiege(root,{fetcher=fetch,doc=root.ownerDocument}={}){
 const lang=()=>studioLanguage(doc),win=doc.defaultView,hostname=win.location.hostname;
 const admin='http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':8090/castle-siege';
 const state={loading:true,data:null,error:'',needsPermission:false,signIn:0};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'castleSiege',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-cs-topbar></span></div><div class="history-content home-content" data-cs-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-cs-content]'),topbar=root.querySelector('[data-cs-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);

 function draw(){
  const language=lang(),l=(es,en)=>language==='en'?en:es,title='Castle Siege';
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const head=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Estado en vivo de Server 0','Live state of Server 0')}</p><h1>${title}</h1>
   <p>${l('Dueño del castillo, impuestos, Guilds inscritas y defensas. Para cambiar algo, usa la página de OpenMU: aplica sus propias reglas y lo registra en Auditoría.','Castle owner, taxes, registered Guilds and defenses. To change anything, use the OpenMU page: it applies its own rules and records it in Audit.')}</p></div>
   <div class="profile-actions"><button type="button" class="button" data-cs-refresh ${state.loading?'disabled':''}>↻ ${l('Actualizar','Refresh')}</button><a class="button" href="${admin}" target="_blank" rel="noopener">${l('Gestionar en OpenMU','Manage in OpenMU')} ↗</a></div></header>`;
  const notes=state.signIn?studioSignInNotice(state.signIn,hostname,(es,en)=>l(es,en)):'';
  if(state.loading){content.innerHTML=head+notes+`<p class="muted" role="status">${l('Consultando…','Loading…')}</p>`;return;}
  if(state.error){
   content.innerHTML=head+notes+`<p class="home-alert" role="alert">${state.needsPermission
    ?l('La clave de Studio todavía no puede leer Castle Siege. En OpenMU, API keys → Studio QA → Change, añade <code>castle_siege_get</code> (solo lectura).','Studio’s key cannot read Castle Siege yet. In OpenMU, API keys → Studio QA → Change, add <code>castle_siege_get</code> (read-only).')
    :esc(state.error)}</p>`;return;
  }
  const s=state.data?.snapshot;
  if(!state.data?.available||!s){content.innerHTML=head+notes+`<p class="home-alert">${l('OpenMU no ofrece Castle Siege en este servidor ahora mismo','OpenMU does not offer Castle Siege on this server right now')} (${esc(state.data?.error??'')}).</p>`;return;}
  const name=STATES[s.state]?.[language==='en'?1:0]??s.state,when=value=>value?new Date(value).toLocaleString(language,{dateStyle:'short',timeStyle:'short'}):'—';
  const fmt=value=>Number.isSafeInteger(value)?value.toLocaleString(language):'—';
  const tile=(label,value,note='')=>`<div class="home-tile"><span class="home-tile-label">${label}</span><strong class="home-tile-value">${value}</strong><span class="home-tile-note">${note}</span></div>`;
  const tiles=`<div class="home-tiles">${tile(l('Etapa','Stage'),esc(name),l('Desde ','From ')+esc(when(s.stateStartTimeUtc))+l(' hasta ',' to ')+esc(when(s.stateEndTimeUtc)))}
   ${(()=>{const owner=ownerLine(s);return tile(l('Dueño','Owner'),owner.kind==='guild'?esc(owner.name):owner.kind==='deleted'?l('Guild eliminada','Guild deleted'):l('Sin dueño','No owner'),owner.kind==='none'?'':owner.kind==='deleted'?l('El castillo sigue ocupado, pero la Guild dueña ya no existe','The castle is still occupied, but its owner Guild no longer exists'):'Guild');})()}
   ${tile(l('Impuestos','Taxes'),`${fmt(s.chaosTax)}% · ${fmt(s.storeTax)}%`,l(`Chaos Machine · Tiendas · Hunt ${fmt(s.huntTax)} Zen`,`Chaos Machine · Shops · Hunt ${fmt(s.huntTax)} Zen`))}
   ${tile(l('Tributo acumulado','Collected tribute'),fmt(s.tributeMoney)+' Zen',l('Lo retira el dueño','The owner withdraws it'))}</div>`;
  const regs=Array.isArray(s.registrations)?s.registrations:[];
  const registrations=`<section class="home-panel"><h2>${l('Guilds inscritas','Registered Guilds')} <span class="muted">${regs.length}</span></h2>${regs.length
   ?`<table class="comp-table"><thead><tr><th>#</th><th>Guild</th><th>Sign of Lord</th></tr></thead><tbody>${regs.map(r=>`<tr><td>${fmt(r.registrationOrder)}</td><td>${esc(r.guildName)}${r.isGuildDeleted?` <span class="activity-state muted">${l('Guild eliminada','Guild deleted')}</span>`:''}</td><td>${fmt(r.marks)}</td></tr>`).join('')}</tbody></table>`
   :`<p class="muted">${l('Ninguna Guild inscrita en este ciclo.','No Guild registered this cycle.')}</p>`}</section>`;
  const npcs=Array.isArray(s.npcs)?s.npcs:[];
  const defenses=`<section class="home-panel"><h2>${l('Defensas','Defenses')} <span class="muted">${defenseCounts(npcs).standing}/${defenseCounts(npcs).total}</span></h2>${npcs.length
   ?`<table class="comp-table"><thead><tr><th>NPC</th><th>${l('Vida','Life')}</th><th>${l('Mejoras','Upgrades')}</th><th></th></tr></thead><tbody>${npcs.map(n=>`<tr><td>${esc(siegeNpcName(n.monsterNumber))} <span class="muted small">#${fmt(n.monsterNumber)}·${fmt(n.instanceId)}</span></td><td>${npcStatus(n).hasLife?`${fmt(n.currentHealth)} / ${fmt(n.maximumHealth)}`:'—'}</td><td>${l('Defensa','Defense')} ${fmt(n.defenseLevel)} · ${l('Regeneración','Regeneration')} ${fmt(n.regenerationLevel)} · ${l('Vida','Life')} ${fmt(n.lifeLevel)}</td><td>${(()=>{const st=npcStatus(n).state;return st==='noLife'?`<span class="activity-state muted">${l('Sin vida propia','No life of its own')}</span>`:`<span class="activity-state ${st==='standing'?'good':'bad'}">${st==='standing'?l('En pie','Standing'):l('Destruido','Destroyed')}</span>`;})()}</td></tr>`).join('')}</tbody></table>`
   :`<p class="muted">${l('Sin defensas registradas.','No defenses recorded.')}</p>`}</section>`;
  content.innerHTML=head+notes+tiles+registrations+`<div class="eco-holders">${defenses}</div>`;
 }
 async function load(){
  state.loading=true;state.error='';state.needsPermission=false;draw();
  try{
   const reply=await fetcher('/api/castle-siege',{cache:'no-store',credentials:'same-origin',redirect:'error'});
   const body=await reply.json().catch(()=>null);
   if(reply.status===401||reply.status===428){state.signIn=reply.status;state.error=body?.error??'';}
   else if(!reply.ok){state.error=body?.error??`HTTP ${reply.status}`;state.needsPermission=body?.needsPermission===true;}
   else{state.data=body;state.signIn=0;}
  }catch(error){state.error=error.message;}
  state.loading=false;draw();
 }
 root.addEventListener('click',event=>{if(event.target.closest('[data-cs-refresh],[data-studio-recheck]'))void load();});
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 void load();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);};
}

if(typeof document!=='undefined'&&document.getElementById('castle-root'))mountCastleSiege(document.getElementById('castle-root'));
