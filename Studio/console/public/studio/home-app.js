import {openMuTasksPanel} from './openmu-tasks.js';
import {mountOpenMuLauncher} from './openmu-launcher.js';
import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {worldSummary,pageTotal,recentAccounts,serviceSummary,onlineChart,bannedAccounts,channelSummary} from './home-model.js';

const t=(language,es,en)=>language==='en'?en:es;
// Only Server 0 is started on purpose: other stopped channels are shown calm, not as an alarm.
export const channelTone=(row,rows=[row])=>row.state==='Started'?'running':row.state==='Stopped'?(row.id===Math.min(...rows.map(entry=>entry.id))?'stopped':'idle'):'unknown';
const statusText={running:['En ejecución','Running'],stopped:['Detenido','Stopped'],unknown:['Sin confirmar','Unconfirmed']};
const serviceNames={game:['Servidor del juego','Game server'],proxy:['Conexión del navegador','Browser bridge'],client:['Cliente web','Web client'],console:['Studio','Studio'],database:['Base de datos','Database']};

async function read(fetcher,path){
 try{
  const reply=await fetcher(path,{cache:'no-store',credentials:'same-origin',redirect:'error'});
  if(!reply.ok)return {status:reply.status,value:null};
  return {status:200,value:await reply.json()};
 }catch{return {status:0,value:null};}
}

// OpenMU lists accounts by login name and cannot sort or filter by registration date, so "recent accounts" and "new today"
// need every account. Reads up to ACCOUNT_PAGES pages of 20 (500 accounts); beyond that the result says it is incomplete.
export const ACCOUNT_PAGES=25,ACCOUNT_PAGE_SIZE=20;
export async function readAccounts(fetcher,{pages=ACCOUNT_PAGES}={}){
 const first=await read(fetcher,'/api/accounts?'+new URLSearchParams({q:'',offset:'0'}));
 if(first.status!==200)return {status:first.status,total:null,items:[],complete:false};
 const total=pageTotal(first.value),items=[...(Array.isArray(first.value?.items)?first.value.items:[])];
 let failed=false;
 const wanted=total===null?0:Math.min(pages,Math.ceil(total/ACCOUNT_PAGE_SIZE));
 for(let start=1;start<wanted&&!failed;start+=5){
  const batch=await Promise.all(Array.from({length:Math.min(5,wanted-start)},(_,index)=>read(fetcher,'/api/accounts?'+new URLSearchParams({q:'',offset:String((start+index)*ACCOUNT_PAGE_SIZE)}))));
  for(const page of batch){
   if(page.status!==200){failed=true;continue;}
   items.push(...(Array.isArray(page.value?.items)?page.value.items:[]));
  }
 }
 return {status:200,total,items,complete:!failed&&total!==null&&items.length>=total};
}

export function mountHome(root,{fetcher=fetch,doc=root.ownerDocument,now=()=>new Date()}={}){
 const lang=()=>studioLanguage(doc);
 const hostname=doc.defaultView.location.hostname;
 const original='http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':8090';
 const state={loading:true,signIn:0,world:null,accounts:null,online:null,maintenance:null,failed:false,history:null,channels:null,channelsStatus:0,banned:null,temporary:null,ledger:null};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'home',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-home-topbar></span></div><div class="history-content home-launcher-slot"><section class="home-panel openmu-launcher-panel" aria-labelledby="openmu-launcher-title" data-home-launcher></section></div><div class="history-content home-content" data-home-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-home-content]');
 const topbar=root.querySelector('[data-home-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 const disposeLauncher=mountOpenMuLauncher(root.querySelector('[data-home-launcher]'),{fetcher});
 let disposed=false;

 function tile(label,value,note,href){
  const body=`<span class="home-tile-label">${label}</span><strong class="home-tile-value">${value}</strong>${note?`<span class="home-tile-note">${note}</span>`:''}`;
  return href?`<a class="home-tile" href="${href}">${body}</a>`:`<div class="home-tile">${body}</div>`;
 }
 function draw(){
  const language=lang(),l=(es,en)=>t(language,es,en),fmt=n=>n===null||n===undefined?'—':new Intl.NumberFormat(language==='en'?'en-US':'es-PE').format(n);
  const title=l('Inicio','Home');
  topbar.textContent='Studio / '+title;
  doc.title='Mi MU Studio · '+title;
  if(state.signIn){content.innerHTML=`<header class="history-heading studio-cover studio-cover-wizard"><div><h1>${title}</h1></div></header>${studioSignInNotice(state.signIn,hostname,l)}`;return;}
  const world=worldSummary(state.world),services=serviceSummary(state.maintenance),recent=recentAccounts(state.accounts?.items,now(),6,{complete:state.accounts?.complete!==false});
  const accounts=state.accounts?.total??null,online=pageTotal(state.online);
  const chart=onlineChart(state.history,{now:now()}),channels=channelSummary(state.channels),bans=bannedAccounts(state.banned,state.temporary,state.ledger);
  const channelState=value=>({Started:l('En marcha','Running'),Stopped:l('Detenido','Stopped'),Starting:l('Iniciando','Starting'),Stopping:l('Deteniendo','Stopping'),Timeout:l('Sin respuesta','Timed out')})[value]??value;
  const time=date=>new Intl.DateTimeFormat(language==='en'?'en-US':'es-PE',{dateStyle:'medium',timeStyle:'short'}).format(date);
  const loading=state.loading?`<p class="muted" role="status">${l('Consultando OpenMU…','Checking OpenMU…')}</p>`:'';
  const failure=!state.loading&&state.failed?`<p class="home-alert" role="alert">${l('OpenMU no respondió a todas las consultas. Comprueba que el servidor está iniciado y pulsa Actualizar.','OpenMU did not answer every request. Make sure the server is running and select Refresh.')} <a href="/studio/logs/">${l('Ver registros del servidor','View server logs')}</a></p>`:'';
  content.innerHTML=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Tu mundo · Season 6','Your world · Season 6')}</p><h1>${l('Bienvenido a Studio','Welcome to Studio')}</h1><p>${l('Lo esencial de tu servidor de un vistazo. Cada cambio se revisa antes de guardarse.','Your server at a glance. Every change is reviewed before it is saved.')}</p></div><button type="button" class="button" data-home-action="refresh" ${state.loading?'disabled':''}>↻ ${l('Actualizar','Refresh')}</button></header>
   ${loading}${failure}
   <section class="home-tiles" aria-label="${l('Estado del servidor','Server status')}">
    ${tile(l('Personajes en juego','Characters in game'),fmt(online),l('Dentro del mundo; no cuenta cuentas en la pantalla de personajes','In the world; accounts at the character screen are not counted'),'/studio/?section=operations#ops-online-heading')}
    ${tile(l('Cuentas','Accounts'),fmt(accounts),recent.complete===false?(recent.today?l('Al menos '+recent.today+' nuevas hoy (lista parcial)','At least '+recent.today+' new today (partial list)'):l('Lista parcial: puede haber nuevas hoy','Partial list: there may be new accounts today')):recent.today?l(recent.today+' nuevas hoy',recent.today+' new today'):l('Ninguna nueva hoy','None new today'),'/studio/')}
    ${tile(l('Tasa de EXP','EXP rate'),world?.experience??'—',world?l('Master EXP '+world.master,'Master EXP '+world.master):'','/studio/world/')}
    ${tile(l('Level máximo','Maximum Level'),world?.maximumLevel??'—',world?.maximumMasterLevel?'+ Master '+world.maximumMasterLevel:'','/studio/world/')}
    ${tile(l('Party','Party'),world?.party?l('Hasta '+world.party,'Up to '+world.party):'—',l('Jugadores por party','Players per party'))}
    ${tile(l('Servicios','Services'),services.total?services.running+' / '+services.total:'—',services.total&&services.running===services.total?l('Todo en marcha','All running'):l('Revisa Operación','Check Operations'),'/studio/?section=operations')}
   </section>
   <div class="home-columns home-health">
    <section class="home-panel" aria-labelledby="home-online-title"><h2 id="home-online-title">${l('Personajes en juego · 24 h','Characters in game · 24 h')}</h2>
     ${chart.samples>1?`<svg class="home-chart" viewBox="0 0 320 72" preserveAspectRatio="none" role="img" aria-label="${l('Pico de '+chart.peak+' jugadores en 24 horas','Peak of '+chart.peak+' players in 24 hours')}"><path d="${chart.path}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      <p class="home-chart-note">${l('Ahora ','Now ')}<strong>${fmt(online)}</strong> · ${l('pico ','peak ')}<strong>${fmt(chart.peak)}</strong></p>
      <p class="muted home-chart-source">${l('Una muestra cada 5 minutos mientras el servidor de Studio está en marcha, aunque esta página esté cerrada.','One sample every 5 minutes while the Studio server runs, even when this page is closed.')}${chart.gaps?' '+l('Los huecos son tramos sin muestras (Studio u OpenMU apagados): no se unen con una línea.','Gaps are stretches without samples (Studio or OpenMU off): they are not joined by a line.'):''}</p>`
      :`<p class="muted">${l('Studio guarda una muestra cada 5 minutos mientras su servidor está en marcha, aunque esta página esté cerrada. La gráfica aparece con la segunda muestra.','Studio records a sample every 5 minutes while its server runs, even when this page is closed. The chart appears after the second sample.')}</p>`}
    </section>
    <section class="home-panel" aria-labelledby="home-channels-title"><h2 id="home-channels-title">${l('Canales','Channels')}</h2>
     ${channels.length?`<ul class="home-list">${channels.map(row=>`<li><span>${esc(row.description)}</span><span><span class="ops-state" data-state="${channelTone(row,channels)}"${channelTone(row,channels)==='idle'?` title="${l('Detenido a propósito: solo Server 0 se inicia por defecto','Stopped on purpose: only Server 0 starts by default')}"`:''}>${esc(channelState(row.state))}</span>${row.connections!==null?` <small>${fmt(row.connections)}${row.maximum?' / '+fmt(row.maximum):''}</small>`:''}</span></li>`).join('')}</ul>`
      :`<p class="muted">${state.loading?'…':state.channelsStatus===428?l('Inicia sesión como Administrator en OpenMU para ver los canales.','Sign in to OpenMU as Administrator to see channels.'):l('Sin lectura de canales.','No channel reading.')}</p>`}
     <p class="home-backup"><a class="plain-link" href="/studio/?section=operations">${l('Anuncios y mantenimiento','Announcements and maintenance')} →</a></p>
    </section>
    <section class="home-panel" aria-labelledby="home-bans-title"><h2 id="home-bans-title">${l('Cuentas bloqueadas','Banned accounts')} <span class="muted">${bans.total?fmt(bans.total):''}</span></h2>
     ${bans.list.length?`<ol class="home-list">${bans.list.slice(0,6).map(row=>`<li><a href="/studio/?${esc(new URLSearchParams({account:row.loginName,accountId:row.id}).toString())}"><strong>${esc(row.loginName)}</strong></a><small>${row.kind==='temporary'?(row.until?l('vence ','ends ')+esc(time(new Date(row.until)))+(row.pending?' · '+l('pendiente de comprobar','pending check'):''):l('temporal sin fecha','temporary, no end date')):l('sin fecha','indefinite')}</small></li>`).join('')}</ol>`
      :`<p class="muted">${state.loading?'…':state.banned?l('Ninguna cuenta bloqueada.','No banned accounts.'):l('Sin lectura de bloqueos.','No ban reading.')}</p>`}
    </section>
   </div>
   <div class="home-columns">
    <section class="home-panel" aria-labelledby="home-actions-title"><h2 id="home-actions-title">${l('Accesos rápidos','Quick actions')}</h2>
     <div class="home-actions">
      <a class="home-action" href="/studio/"><span aria-hidden="true">♙</span><strong>${l('Buscar cuenta o personaje','Find an account or character')}</strong><small>${l('Equipment, Inventory, Vault, Stats y Skills','Equipment, Inventory, Vault, Stats and Skills')}</small></a>
      <a class="home-action" href="/studio/definitions/"><span aria-hidden="true">▦</span><strong>${l('Consultar un Item','Look up an Item')}</strong><small>${l('Dónde cae, quién lo vende y en qué cajas sale','Where it drops, who sells it, which boxes give it')}</small></a>
      <a class="home-action" href="/studio/world/"><span aria-hidden="true">◎</span><strong>${l('Rates y Drops','Rates and Drops')}</strong><small>${l('EXP, Zen y probabilidades por mapa','EXP, Zen and chances by map')}</small></a>
      <a class="home-action" href="/studio/world/"><span aria-hidden="true">✦</span><strong>${l('Eventos','Events')}</strong><small>${l('Blood Castle, Devil Square, invasiones y horarios','Blood Castle, Devil Square, invasions and times')}</small></a>
      <a class="home-action" href="/studio/?section=operations"><span aria-hidden="true">◉</span><strong>${l('Anuncio y canales','Announcements and channels')}</strong><small>${l('Mensajes al juego y mantenimiento','In-game messages and maintenance')}</small></a>
      <a class="home-action" href="/studio/community/?view=rankings"><span aria-hidden="true">≋</span><strong>${l('Guilds y Rankings','Guilds and Rankings')}</strong><small>${l('Líderes, cargos y clasificaciones','Leaders, ranks and leaderboards')}</small></a>
     </div></section>
    <section class="home-panel" aria-labelledby="home-recent-title"><h2 id="home-recent-title">${l('Cuentas recientes','Recent accounts')}</h2>
     ${recent.latest.length?`<ol class="home-list">${recent.latest.map(row=>`<li><a href="${row.id?'/studio/?'+esc(new URLSearchParams({account:row.loginName,accountId:row.id}).toString()):'/studio/'}"><strong>${esc(row.loginName)}</strong>${row.state&&row.state!=='Normal'?` <span class="badge">${esc(row.state)}</span>`:''}</a><small>${esc(time(row.registeredAt))}</small></li>`).join('')}</ol>`:`<p class="muted">${state.loading?'…':l('Sin cuentas registradas.','No accounts yet.')}</p>`}
     ${recent.complete===false?`<p class="muted home-recent-note">${l('OpenMU ordena las cuentas por nombre y no por fecha. Se revisaron '+fmt(state.accounts.items.length)+' de '+fmt(accounts)+' cuentas, así que pueden faltar cuentas nuevas.','OpenMU orders accounts by name, not by date. '+fmt(state.accounts.items.length)+' of '+fmt(accounts)+' accounts were checked, so newer accounts may be missing.')}</p>`:''}
    </section>
    <section class="home-panel" aria-labelledby="home-services-title"><h2 id="home-services-title">${l('Servicios y respaldo','Services and backup')}</h2>
     ${services.services.length?`<ul class="home-list">${services.services.map(row=>`<li><span>${esc(Object.hasOwn(serviceNames,row.id)?t(language,...serviceNames[row.id]):row.label)}</span><span class="ops-state" data-state="${esc(row.status)}">${esc(t(language,...statusText[row.status]))}</span></li>`).join('')}</ul>`:`<p class="muted">${state.loading?'…':l('Sin lectura de servicios.','No service data.')}</p>`}
     <p class="home-backup">${services.backup?l('Último respaldo: ','Latest backup: ')+esc(time(new Date(services.backup.createdAt))):l('Todavía no hay un respaldo confirmado.','No confirmed backup yet.')} <a class="plain-link" href="/studio/history/">${l('Historial','History')} →</a></p>
    </section>
   </div>
   ${openMuTasksPanel(language,original,esc)}
   <p class="home-foot">${l('¿Necesitas algo que Studio aún no tiene?','Need something Studio does not have yet?')} <a class="plain-link" href="${original}/" target="_blank" rel="noopener">${l('Abrir el panel de OpenMU','Open the OpenMU panel')} ↗</a></p>`;
 }
 async function load(){
  state.loading=true;state.failed=false;draw();
  const session=await read(fetcher,'/api/session');
  if(disposed)return;
  if(session.status===401){state.signIn=401;state.loading=false;draw();return;}
  state.signIn=0;
  const [world,accounts,online,maintenance,history,channels,banned,temporary,ledger]=await Promise.all([read(fetcher,'/api/world-profile'),readAccounts(fetcher),read(fetcher,'/api/online'),read(fetcher,'/api/maintenance'),
   read(fetcher,'/api/online-history?hours=24'),read(fetcher,'/api/studio-accounts/channels'),read(fetcher,'/api/accounts?state=Banned'),read(fetcher,'/api/accounts?state=TemporarilyBanned'),read(fetcher,'/api/temporary-bans')]);
  if(disposed)return;
  Object.assign(state,{world:world.value,accounts:accounts.status===200?accounts:null,online:online.value,maintenance:maintenance.value,loading:false,
   history:history.value,channels:channels.value,channelsStatus:channels.status,banned:banned.value,temporary:temporary.value,ledger:ledger.value,
   failed:[world.status,accounts.status,online.status].some(status=>status!==200)});
  draw();
 }
 const click=event=>{const action=event.target.closest('[data-home-action],[data-studio-recheck]');if(!action)return;load();};
 content.addEventListener('click',click);
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 const ready=load();
 return {ready,dispose(){disposed=true;content.removeEventListener('click',click);doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);disposeLanguage();disposeLauncher();}};
}
if(typeof document!=='undefined'&&document.getElementById('home-root'))mountHome(document.getElementById('home-root'));
