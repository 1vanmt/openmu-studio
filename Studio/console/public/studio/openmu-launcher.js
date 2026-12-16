// Encender / Apagar / Reiniciar OpenMU from Studio, plus the server overview (Connect Server and channels).
// The browser never sends a path or argument: Studio runs the scripts configured in state/local.json.
// mountOpenMuLauncher() draws the panel on Inicio; watchOpenMuLauncher() shows a banner on any page
// while OpenMU does not answer. Both share one poller, so a start begun on one view shows everywhere.
import {STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const tr=(language,es,en)=>language==='en'?en:es;
const actionTitle={start:['Encender OpenMU','Start OpenMU'],stop:['Apagar OpenMU','Stop OpenMU'],restart:['Reiniciar OpenMU','Restart OpenMU']};
const phaseText={starting:['Encendiendo OpenMU…','Starting OpenMU…'],stopping:['Apagando OpenMU…','Stopping OpenMU…'],restarting:['Reiniciando OpenMU…','Restarting OpenMU…']};
const outcomeText={
 started:['OpenMU encendido.','OpenMU started.'],stopped:['OpenMU apagado.','OpenMU stopped.'],restarted:['OpenMU reiniciado.','OpenMU restarted.'],
 failed:['El script terminó con error y OpenMU no responde. Revisa el script y sus logs.','The script ended with an error and OpenMU does not answer. Check the script and its logs.'],
 timeout:['OpenMU no respondió dentro del tiempo de espera. Revisa sus logs antes de volver a intentarlo.','OpenMU did not answer in time. Check its logs before trying again.'],
 still_running:['El script de apagado terminó, pero OpenMU sigue respondiendo.','The stop script finished, but OpenMU still answers.'],
 ports_busy:['No se encendió: un puerto del juego sigue ocupado. Puede que OpenMU siga en marcha sin responder.','Not started: a game port is still in use. OpenMU may still be running without answering.']};
const serverState={Started:['En marcha','Running'],Stopped:['Detenido','Stopped'],Starting:['Iniciando','Starting'],Stopping:['Deteniendo','Stopping'],Timeout:['Sin respuesta','Timed out']};
const UNLIMITED_CONNECTIONS=2147483647;
// Messages about the last run fade: a success after 5 minutes, a problem after 30.
const SUCCESS_NOTE_MS=5*60_000,PROBLEM_NOTE_MS=30*60_000,MESSAGE_MS=60_000;
const typeLabel={ConnectServer:'Connect Server',GameServer:'Game Server',ChatServer:'Chat Server'};
export const CONFIG_EXAMPLE='"openMuStart": { "script": "C:\\\\ruta\\\\start-openmu.ps1", "ports": [44405, 45901] },\n"openMuStop": { "script": "C:\\\\ruta\\\\stop-openmu.ps1" }';
export const CONFIG_EXAMPLE_LINUX='"openMuStart": { "script": "/opt/openmu/start-openmu.sh", "ports": [44405, 45901] },\n"openMuStop": { "script": "/opt/openmu/stop-openmu.sh" }';

/** Strict check of the status shape sent by Studio, so a bad answer never draws a button. */
export function validLauncherStatus(value){
 const plain=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
 return plain(value)&&plain(value.configured)&&typeof value.configured.start==='boolean'&&typeof value.configured.stop==='boolean'
  &&Array.isArray(value.problems)&&typeof value.reachable==='boolean'&&['idle','starting','stopping','restarting'].includes(value.phase)
  &&typeof value.busy==='boolean'&&(value.servers===null||Array.isArray(value.servers))&&(value.last===null||plain(value.last))
  &&Number.isInteger(value.port)&&plain(value.timeoutSeconds);
}

/** Only the first Game Server (Server 0) starts by default, so another stopped Game Server is calm; a stopped Connect Server or Server 0 is an alarm. */
export function serverTone(row,rows=[row]){
 if(row.state==='Started')return 'running';
 if(row.state==='Stopped'){
  const first=Math.min(...rows.filter(entry=>entry?.type==='GameServer'&&Number.isInteger(entry.id)).map(entry=>entry.id));
  return row.type==='GameServer'&&row.id!==first?'idle':'stopped';
 }
 return 'unknown';
}
/** The largest 32-bit integer means "no limit" (Discord and similar services), not two billion connections. */
export function connectionLimit(maximum,l){
 if(!Number.isInteger(maximum)||maximum<=0)return '';
 return maximum>=UNLIMITED_CONNECTIONS?' / '+l('sin límite','no limit'):' / '+maximum;
}

export function serverTable(servers,language,serversStatus='ok'){
 const l=(es,en)=>tr(language,es,en);
 const refresh='<button type="button" class="button" data-openmu-launcher="refresh-servers">↻ '+l('Actualizar servidores','Refresh servers')+'</button>';
 if(serversStatus==='signin')return '<p class="muted openmu-launcher-signin">'+l('Conecta OpenMU para ver los servidores.','Connect OpenMU to see the servers.')+'</p>';
 if(!Array.isArray(servers)||!servers.length)return '<p class="muted">'+(serversStatus==='pending'?l('Consultando servidores…','Loading servers…'):l('OpenMU no devolvió la lista de servidores. Studio volverá a intentarlo en unos minutos.','OpenMU did not return the server list. Studio will try again in a few minutes.'))+'</p>'+(serversStatus==='error'?'<div class="openmu-launcher-actions">'+refresh+'</div>':'');
 const count=n=>Number.isInteger(n)?String(n):'—';
 return '<table class="openmu-launcher-servers"><thead><tr><th scope="col">'+l('Servidor','Server')+'</th><th scope="col">'+l('Tipo','Type')+'</th><th scope="col">'+l('Estado','State')+'</th><th scope="col">'+l('Conexiones','Connections')+'</th></tr></thead><tbody>'
  +servers.map(row=>{const state=serverState[row.state];return '<tr><td>'+esc(row.description||('#'+row.id))+'</td><td>'+esc(typeLabel[row.type]??row.type)+'</td><td><span class="ops-state" data-state="'+serverTone(row,servers)+'"'+(serverTone(row,servers)==='idle'?' title="'+l('Detenido a propósito: solo Server 0 se inicia por defecto','Stopped on purpose: only Server 0 starts by default')+'"':'')+'>'+esc(state?tr(language,...state):row.state)+'</span></td><td>'+count(row.currentConnections)+connectionLimit(row.maximumConnections,l)+'</td></tr>';}).join('')
  +'</tbody></table><div class="openmu-launcher-actions">'+refresh+'</div><p class="openmu-launcher-note muted">'+l('Solo Server 0 se inicia por defecto. Los demás canales se encienden uno a uno desde Operación.','Only Server 0 starts by default. Start other channels one at a time from Operations.')+'</p>';
}

export function configHelp(language,problems=[]){
 const l=(es,en)=>tr(language,es,en);
 return '<div class="openmu-launcher-help"><p>'+l('Para encender OpenMU desde Studio, añade a <code>state/local.json</code> la ruta absoluta de tu script de inicio (.ps1 en Windows, .sh en Linux) y reinicia Studio. <code>openMuStop</code> es opcional y habilita Apagar y Reiniciar. <code>ports</code> lista los puertos del Connect Server y de Server 0 (por defecto 44405 y 45901): si alguno está ocupado, Studio no enciende otro OpenMU. Tu script de inicio también debe negarse a arrancar si OpenMU ya está en marcha.','To start OpenMU from Studio, add the absolute path of your start script (.ps1 on Windows, .sh on Linux) to <code>state/local.json</code> and restart Studio. <code>openMuStop</code> is optional and enables Stop and Restart. <code>ports</code> lists the Connect Server and Server 0 ports (44405 and 45901 by default): if one is in use, Studio does not start another OpenMU. Your start script must also refuse to start when OpenMU is already running.')+'</p>'
  +'<p>Windows</p><pre class="openmu-launcher-code">'+esc(CONFIG_EXAMPLE)+'</pre>'
  +'<p>Linux</p><pre class="openmu-launcher-code">'+esc(CONFIG_EXAMPLE_LINUX)+'</pre>'
  +(problems.length?'<ul class="openmu-launcher-problems" role="alert">'+problems.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ul>':'')+'</div>';
}

/** Pure view of the launcher; `ui` carries the browser-side progress, review and messages. */
export function launcherView(status,language,ui={},now=Date.now()){
 const l=(es,en)=>tr(language,es,en);
 if(!validLauncherStatus(status))return '<p class="muted" role="status">'+esc(ui.error||l('Consultando OpenMU…','Checking OpenMU…'))+'</p>';
 const working=status.phase!=='idle';
 const limit=status.phase==='restarting'?status.timeoutSeconds.start+status.timeoutSeconds.stop:status.phase==='stopping'?status.timeoutSeconds.stop:status.timeoutSeconds.start;
 const cooldown=status.cooldownUntil?Math.max(0,Math.ceil((Date.parse(status.cooldownUntil)-now)/1000)):0;
 const head=working?'<p class="openmu-launcher-state" data-state="working" role="status"><span class="openmu-launcher-spinner" aria-hidden="true"></span>'+esc(tr(language,...phaseText[status.phase]))+(ui.startedAt?' <small>'+Math.max(0,Math.round((now-ui.startedAt)/1000))+' s / '+limit+' s</small>':'')+'</p>'
  :status.reachable?'<p class="openmu-launcher-state" data-state="running"><span class="ops-state" data-state="running">'+l('En marcha','Running')+'</span> '+l('OpenMU responde en 127.0.0.1:','OpenMU answers on 127.0.0.1:')+status.port+'</p>'
  :'<p class="openmu-launcher-state" data-state="stopped"><span class="ops-state" data-state="stopped">'+l('Sin respuesta','Not answering')+'</span> '+l('OpenMU no responde en 127.0.0.1:','OpenMU does not answer on 127.0.0.1:')+status.port+'</p>';
 const finishedAge=status.last?.finishedAt?now-Date.parse(status.last.finishedAt):0;
 const lastFresh=Number.isFinite(finishedAge)&&finishedAge<=(['started','stopped','restarted'].includes(status.last?.outcome)?SUCCESS_NOTE_MS:PROBLEM_NOTE_MS);
 const last=lastFresh&&status.last?.outcome&&outcomeText[status.last.outcome]?'<p class="openmu-launcher-last" data-outcome="'+esc(status.last.outcome)+'">'+esc(tr(language,...outcomeText[status.last.outcome]))+' <small>'+esc(tr(language,...(actionTitle[status.last.action]??['',''])))+' · '+esc(status.last.user)+'</small></p>':'';
 const messageFresh=!ui.messageAt||now-ui.messageAt<MESSAGE_MS;
 const message=ui.error?'<p class="openmu-launcher-error" role="alert">'+esc(ui.error)+'</p>':ui.message&&messageFresh?'<p class="openmu-launcher-message" role="status">'+esc(ui.message)+'</p>':'';
 let actions='';
 if(ui.review){
  const expires=new Date(ui.review.expiresAt);
  actions='<div class="openmu-launcher-review" role="group" aria-label="'+l('Confirmar','Confirm')+'"><strong>'+esc(tr(language,...actionTitle[ui.review.action]))+'</strong><p>'
   +(ui.review.action==='stop'?l('Se ejecutará tu script openMuStop. El Connect Server y todos los canales dejarán de responder hasta que vuelvas a encenderlo.','Your openMuStop script will run. The Connect Server and every channel stop answering until you start OpenMU again.')
    :l('Se ejecutará openMuStop y después openMuStart. Volverá solo Server 0.','openMuStop and then openMuStart will run. Only Server 0 comes back.'))
   +'</p><p>'+l('Jugadores conectados ahora: ','Players online now: ')+'<strong>'+esc(ui.review.online)+'</strong> · '+l('válido hasta ','valid until ')+esc(expires.toLocaleTimeString(language==='en'?'en-US':'es-PE'))+'</p>'
   +'<div class="openmu-launcher-actions"><button type="button" class="button" data-openmu-launcher="cancel">'+l('Cancelar','Cancel')+'</button><button type="button" class="button primary" data-openmu-launcher="confirm" '+(ui.sending?'disabled':'')+'>'+l('Confirmar','Confirm')+'</button></div></div>';
 }else if(!working&&!status.reachable){
  actions=status.configured.start?'<div class="openmu-launcher-actions"><button type="button" class="button primary" data-openmu-launcher="start" '+(status.busy||cooldown||ui.sending?'disabled':'')+'>⏻ '+l('Encender OpenMU','Start OpenMU')+'</button>'+(cooldown?'<small class="muted">'+l('Disponible en ','Available in ')+cooldown+' s</small>':'')+'</div>':configHelp(language,status.problems);
 }else if(!working&&status.reachable){
  actions=status.configured.stop?'<div class="openmu-launcher-actions">'+(status.configured.start?'<button type="button" class="button" data-openmu-launcher="review-restart" '+(status.busy||cooldown||ui.sending?'disabled':'')+'>↻ '+l('Reiniciar OpenMU','Restart OpenMU')+'</button>':'')
   +'<button type="button" class="button openmu-launcher-danger" data-openmu-launcher="review-stop" '+(status.busy||cooldown||ui.sending?'disabled':'')+'>⏻ '+l('Apagar OpenMU','Stop OpenMU')+'</button>'+(cooldown?'<small class="muted">'+l('Disponible en ','Available in ')+cooldown+' s</small>':'')+'</div>':'';
 }
 const progress=working?'<progress class="openmu-launcher-progress" max="'+limit+'" '+(ui.startedAt?'value="'+Math.min(limit,Math.round((now-ui.startedAt)/1000))+'"':'')+'></progress>':'';
 const problems=status.problems.length&&status.configured.start?'<ul class="openmu-launcher-problems" role="alert">'+status.problems.map(p=>'<li>'+esc(p)+'</li>').join('')+'</ul>':'';
 return head+progress+message+last+actions+problems;
}

// One shared state and poller for every view on the page.
const shared=globalThis.__studioOpenMuLauncher??={status:null,ui:{},views:new Set(),timer:null,loading:null};
const redraw=()=>{for(const view of shared.views)view();};

async function requestJson(fetcher,path,init){
 const response=await fetcher(path,{cache:'no-store',credentials:'same-origin',redirect:'error',...init});
 const body=await response.json().catch(()=>({}));
 if(!response.ok){const error=new Error(typeof body?.error==='string'?body.error:'Studio respondió '+response.status);error.status=response.status;throw error;}
 return body;
}

export async function refreshLauncher(fetcher=fetch,{servers=false}={}){
 if(shared.loading)return shared.loading;
 shared.loading=(async()=>{
  try{
   const status=await requestJson(fetcher,'/api/openmu-launcher/status'+(servers?'?servers=refresh':''));
   if(!validLauncherStatus(status))throw new Error('La respuesta de Studio no es válida.');
   const wasWorking=shared.status&&shared.status.phase!=='idle';
   shared.status=status;
   if(status.phase!=='idle')shared.ui.startedAt??=status.last?.startedAt?Date.parse(status.last.startedAt):Date.now();
   if(wasWorking&&status.phase==='idle')await finished(fetcher,status);
   if(status.phase==='idle')shared.ui.startedAt=null;
   if(shared.ui.error&&shared.ui.errorKind==='read')shared.ui.error='';
  }catch(error){
   if(error.status===401)shared.ui.error=document.documentElement.lang==='en'?'Sign in to Studio to start OpenMU.':'Inicia sesión en Studio para encender OpenMU.';
   else shared.ui.error=error.message;
   shared.ui.errorKind='read';
  }finally{shared.loading=null;schedule(fetcher);redraw();}
 })();
 return shared.loading;
}

// After a start, ask /api/openmu-status whether the Administrator session also works.
async function finished(fetcher,status){
 const english=document.documentElement.lang==='en';
 if(!['started','restarted'].includes(status.last?.outcome))return;
 try{
  const session=await requestJson(fetcher,'/api/openmu-status');
  shared.ui.messageAt=Date.now();
  shared.ui.message=session.connected===true?(english?'OpenMU is running and your Administrator session is connected.':'OpenMU está en marcha y tu sesión Administrator está conectada.')
   :(english?'OpenMU is running. Connect your OpenMU session to use every tool.':'OpenMU está en marcha. Conecta tu sesión de OpenMU para usar todas las herramientas.');
  if(session.connected===true)document.dispatchEvent(new CustomEvent('studio-openmu-connected'));
  else globalThis.studioOpenMu?.prompt?.();
 }catch{}
}

function schedule(fetcher){
 clearTimeout(shared.timer);shared.timer=null;
 if(!shared.views.size||!shared.status)return;
 // Fast polling while a script runs; otherwise a slow check, more often while OpenMU is down.
 const delay=shared.status.phase!=='idle'?2000:shared.status.cooldownUntil?5000:shared.status.reachable?60000:15000;
 shared.timer=setTimeout(()=>refreshLauncher(fetcher),delay);
}

async function act(fetcher,action){
 if(action==='refresh-servers'){await refreshLauncher(fetcher,{servers:true});return;}
 if(!['start','review-stop','review-restart','confirm','cancel'].includes(action))return;
 const english=document.documentElement.lang==='en';
 shared.ui.error='';shared.ui.message='';
 if(action==='cancel'){shared.ui.review=null;redraw();return;}
 shared.ui.sending=true;redraw();
 try{
  if(action==='start'){await requestJson(fetcher,'/api/openmu-launcher/start',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});shared.ui.startedAt=Date.now();}
  else if(action==='review-stop'||action==='review-restart'){shared.ui.review=await requestJson(fetcher,'/api/openmu-launcher/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:action.slice(7)})});}
  else if(action==='confirm'&&shared.ui.review){
   const review=shared.ui.review;shared.ui.review=null;
   await requestJson(fetcher,'/api/openmu-launcher/'+review.action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:review.token})});
   shared.ui.startedAt=Date.now();
  }
 }catch(error){shared.ui.error=error.message||(english?'Studio did not answer.':'Studio no respondió.');shared.ui.errorKind='action';if(error.status===428)globalThis.studioOpenMu?.prompt?.(shared.ui.error);}
 finally{shared.ui.sending=false;}
 await refreshLauncher(fetcher);
}

function ensureStyles(doc){
 if(doc.querySelector('link[data-openmu-launcher-css]'))return;
 const link=doc.createElement('link');link.rel='stylesheet';link.href='/studio/openmu-launcher.css';link.dataset.openmuLauncherCss='';doc.head.append(link);
}

function attach(element,fetcher,draw){
 const doc=element.ownerDocument;
 ensureStyles(doc);
 const click=event=>{const button=event.target.closest?.('[data-openmu-launcher]');if(!button||!element.contains(button)||button.disabled)return;act(fetcher,button.dataset.openmuLauncher);};
 element.addEventListener('click',click);
 shared.views.add(draw);doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 draw();
 if(!shared.loading)refreshLauncher(fetcher);
 return ()=>{element.removeEventListener('click',click);shared.views.delete(draw);doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);if(!shared.views.size){clearTimeout(shared.timer);shared.timer=null;}};
}

/** Inicio panel: state, server overview and the start / stop / restart actions. */
export function mountOpenMuLauncher(element,{fetcher=fetch}={}){
 const doc=element.ownerDocument;
 element.dataset.openmuLauncherPanel='';
 const draw=()=>{
  const language=studioLanguage(doc),status=shared.status;
  element.innerHTML='<h2 id="openmu-launcher-title">'+tr(language,'Servidor OpenMU','OpenMU server')+'</h2>'+launcherView(status,language,shared.ui)
   +(validLauncherStatus(status)&&status.reachable&&status.phase==='idle'?serverTable(status.servers,language,status.serversStatus):'');
 };
 return attach(element,fetcher,draw);
}

/** Any page: a banner while OpenMU does not answer; it goes away when OpenMU is back. */
export function watchOpenMuLauncher({doc=globalThis.document,fetcher=fetch}={}){
 if(!doc?.body||doc.querySelector('.openmu-launcher-banner'))return ()=>{};
 const banner=doc.createElement('aside');
 banner.className='openmu-launcher-banner';banner.hidden=true;
 doc.body.append(banner);
 const draw=()=>{
  const language=studioLanguage(doc),status=shared.status;
  // Inicio already shows the full panel.
  const show=validLauncherStatus(status)&&(!status.reachable||status.phase!=='idle'||!!shared.ui.message&&status.last?.action==='start')&&!doc.querySelector('[data-openmu-launcher-panel]');
  banner.hidden=!show;
  banner.setAttribute('aria-label',tr(language,'Estado de OpenMU','OpenMU status'));
  if(show)banner.innerHTML='<button type="button" class="openmu-launcher-close" data-openmu-launcher="dismiss" aria-label="'+tr(language,'Ocultar','Hide')+'">×</button>'+launcherView(status,language,shared.ui);
 };
 const dismiss=event=>{if(event.target.closest?.('[data-openmu-launcher="dismiss"]')){shared.ui.message='';banner.hidden=true;banner.dataset.dismissed='1';}};
 banner.addEventListener('click',dismiss);
 const guardedDraw=()=>{if(banner.dataset.dismissed&&shared.status?.phase==='idle'&&!shared.status.reachable)return;delete banner.dataset.dismissed;draw();};
 return attach(banner,fetcher,guardedDraw);
}
