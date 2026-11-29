import {renderStudioSidebar} from './studio-sidebar.js';
import {bindStudioLanguage,renderStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';

const root=document.getElementById('recovery-root');
const endpoint='/api/operations/recovery';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
let model=null,review=null,error=null,busy=false,timer=null,refreshing=false,focusTarget='';
const language=()=>studioLanguage(document);
const t=(es,en)=>language()==='en'?en:es;
const date=value=>new Date(value).toLocaleString(t('es-PE','en-US'),{dateStyle:'medium',timeStyle:'short'});
const outcome=value=>({
 verified:t('Restauración verificada','Restore verified'),
 failed:t('El ensayo falló','Drill failed'),
 cleanup_required:t('Limpieza pendiente','Cleanup required'),
 check_status:t('Resultado pendiente de comprobar','Outcome awaiting verification'),
 running:t('Ensayo en curso','Drill running'),
})[value];

async function call(action='',body){
 const config={cache:'no-store',credentials:'same-origin'};
 if(body!==undefined)Object.assign(config,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const response=await fetch(endpoint+action,config);
 if(!response.ok){
  const message=({401:t('Inicia sesión en Studio.','Sign in to Studio.'),403:t('Se requiere acceso Administrator de OpenMU.','OpenMU Administrator access is required.'),428:t('Inicia sesión como Administrator en OpenMU para consultar el ensayo.','Sign in as Administrator in OpenMU to view the drill.')})[response.status];
  if(message)throw Object.assign(new Error(message),{status:response.status});
  throw new Error(t('No pudimos completar la solicitud. Actualiza el estado antes de continuar.','The request could not be completed. Refresh the status before continuing.'));
 }
 return response.json();
}

function backupSummary(backup){
 return `<dl class="recovery-facts">
 <div><dt>${t('Archivo','File')}</dt><dd>${esc(backup.name)}</dd></div>
 <div><dt>${t('Tablas esperadas','Expected tables')}</dt><dd>${esc(backup.tableCount)}</dd></div>
 <div><dt>SHA-256</dt><dd><code>${esc(backup.sha256)}</code></dd></div>
 </dl>`;
}

function currentResult(){
 if(model?.active){
  const active=model.active;
  const note=active.outcome==='running'?t('Puedes salir y volver para consultar el resultado.','You can leave and return to check the result.')
   :t('Actualiza el estado. Si continúa pendiente, revisa el registro local del ensayo antes de iniciar otro.','Refresh the status. If it is still pending, inspect the local drill record before starting another.');
  return `<section class="history-card recovery-progress" role="status">
   <h2>${esc(outcome(active.outcome))}</h2><p>${esc(active.backup.name)} · ${esc(note)}</p></section>`;
 }
 return model?.blocked?`<section class="history-card recovery-progress" role="status"><h2>${t('Ya hay un ensayo pendiente','A drill is already pending')}</h2><p>${t('Actualiza cuando el otro ensayo haya terminado.','Refresh after the other drill finishes.')}</p></section>`:'';
}

function history(){
 const runs=model?.history??[];
 if(!runs.length)return `<p>${model?t('Todavía no tienes ensayos guardados.','You have no saved drills yet.'):t('Consulta el estado para ver tus ensayos.','Check the status to view your drills.')}</p>`;
 return `<ol class="recovery-runs">${runs.map(run=>`<li>
 <div><strong>${esc(outcome(run.outcome))}</strong><time datetime="${esc(run.finishedAt)}">${esc(date(run.finishedAt))}</time></div>
 <p>${esc(run.backup.name)}${run.restoredTables?' · '+run.restoredTables+' '+t('tablas restauradas','restored tables'):''}</p>
 <p>${run.cleanupComplete?t('Espacio temporal eliminado','Temporary storage removed'):t('Requiere revisión en la PC','Review on the PC is required')}</p>
 <details data-recovery-receipt="${esc(run.id)}"><summary id="recovery-receipt-${esc(run.id)}">${t('Ver SHA-256 y recibo','View SHA-256 and receipt ID')}</summary>
 <p><code>${esc(run.backup.sha256)}</code></p><p><code>${esc(run.id)}</code></p></details>
 </li>`).join('')}</ol>`;
}

function draw(){
 const hostname=location.hostname==='localhost'?'localhost':'127.0.0.1';
 const previousFocus=document.activeElement;
 const previousDetails=new Set([...root.querySelectorAll('[data-recovery-receipt][open]')].map(item=>item.dataset.recoveryReceipt));
 document.title='Mi MU Studio · '+t('Ensayo de recuperación','Recovery drill');
 root.innerHTML=`<div class="history-shell">
 ${renderStudioSidebar({active:'operations',hostname,language:language(),inert:!!review})}
 <main class="history-main" ${review?'inert':''}>
 <header class="history-topbar"><a id="recovery-operations" href="/studio/?section=operations">${t('← Operación','← Operations')}</a><span>${t('Administración local','Local administration')}</span></header>
 <div class="history-content recovery-content"><header class="history-heading">
 <div><h1>${t('Ensayo de recuperación','Recovery drill')}</h1><p>${t('Comprueba que una copia verificada todavía se puede restaurar.','Check that a verified backup can still be restored.')}</p></div>
 <button class="button" id="recovery-refresh" data-recovery="refresh" aria-disabled="${busy}">${busy&&!review?t('Consultando…','Checking…'):t('Actualizar estado','Refresh status')}</button></header>
 ${error?`<div class="history-notice" role="alert"><p>${esc(error.message)}</p>
 ${error.status===401?`<p><a href="/studio/">${t('Abrir acceso de Studio','Open Studio sign-in')} ↗</a></p>`:''}
 ${error.status===403||error.status===428?`<p><a href="http://${hostname}:8090/login" target="_blank" rel="noopener">${t('Abrir acceso de OpenMU','Open OpenMU sign-in')} ↗</a></p>`:''}
 </div>`:''}
 ${currentResult()}
 <section class="history-card recovery-backup" aria-labelledby="recovery-backup-title">
 <h2 id="recovery-backup-title">${t('Copia verificada','Verified backup')}</h2>
 ${model?.backup?backupSummary(model.backup):`<p>${model?t('No hay una copia con SHA-256 y verificación vigentes.','No backup has a current verification and matching SHA-256.'):t('La copia aún no se ha podido consultar.','The backup could not be checked yet.')}</p>`}
 <p>${t('El ensayo usa un PostgreSQL temporal separado del servidor del juego.','The drill uses a temporary PostgreSQL instance separate from the game server.')}</p>
 <button class="button primary" id="recovery-preview" data-recovery="preview" ${busy||error||!model?.canReview?'disabled':''}>${t('Revisar ensayo','Review drill')}</button>
 </section>
 <section class="history-card" aria-labelledby="recovery-history-title"><h2 id="recovery-history-title" tabindex="-1">${t('Últimos ensayos','Recent drills')}</h2>${history()}</section>
 </div>
 </main>
 ${review?`<dialog id="recovery-review" aria-labelledby="recovery-title">
 <h2 id="recovery-title">${t('Confirmar ensayo de recuperación','Confirm recovery drill')}</h2>
 <p>${t('Se restaurará esta copia en una base temporal y se eliminará al terminar.','This backup will be restored in a temporary database that is removed at the end.')}</p>
 ${backupSummary(review.backup)}
 <div class="review-actions">
 <button class="button" id="recovery-cancel" data-recovery="cancel" autofocus ${busy?'disabled':''}>${t('Cancelar','Cancel')}</button>
 <button class="button primary" id="recovery-apply" data-recovery="apply" ${busy?'disabled':''}>${busy?t('Enviando…','Sending…'):t('Iniciar ensayo','Start drill')}</button></div></dialog>`:''}
 </div>`;
 renderStudioLanguage(document);
 root.querySelectorAll('[data-recovery-receipt]').forEach(item=>item.open=previousDetails.has(item.dataset.recoveryReceipt));
 const dialog=root.querySelector('dialog');
 if(dialog){dialog.showModal();if(!busy)dialog.querySelector('#recovery-cancel')?.focus();}
 else if(focusTarget){root.querySelector(focusTarget)?.focus();focusTarget='';}
 else if(previousFocus?.id)document.getElementById(previousFocus.id)?.focus({preventScroll:true});
 else if(previousFocus?.dataset.studioDestination)root.querySelector('[data-studio-destination="'+previousFocus.dataset.studioDestination+'"]')?.focus({preventScroll:true});
 else if(previousFocus?.dataset.studioLanguage)root.querySelector('[data-studio-language="'+previousFocus.dataset.studioLanguage+'"]')?.focus({preventScroll:true});
}

function schedule(){
 clearTimeout(timer);
 if(model?.active?.outcome==='running'&&!error?.status&&!busy&&!review)timer=setTimeout(()=>void refresh(true),2000);
}

async function refresh(automatic=false){
 if(busy||review||refreshing)return;
 if(!automatic){busy=true;error=null;draw();}
 refreshing=true;
 let changed=!automatic;
 try{
  const updated=await call();
  changed||=JSON.stringify(updated)!==JSON.stringify(model)||error!==null;
  model=updated;
  error=null;
 }catch(failure){
  if(!automatic||failure.status)model=null;
  error=failure;
  changed=true;
 }
 finally{
  refreshing=false;busy=false;
  if(changed)draw();
  schedule();
 }
}

async function action(name){
 if(busy||refreshing)return;
 if(name==='refresh'){await refresh();return;}
 if(name==='preview'&&(!model?.canReview||!model?.backup))return;
 if(name!=='preview'&&!review)return;
 busy=true;error=null;clearTimeout(timer);draw();
 try{
  if(name==='preview')review=await call('/preview',{sha256:model.backup.sha256});
  if(name==='cancel'){
   await call('/cancel',{id:review.id});review=null;
   focusTarget='#recovery-preview';
  }
  if(name==='apply'){
   await call('/apply',{id:review.id});review=null;busy=false;
   focusTarget='#recovery-history-title';
   await refresh();
   return;
  }
 }catch(failure){
  review=null;error=failure;model=null;
  focusTarget='#recovery-refresh';
 }finally{
  busy=false;draw();schedule();
 }
}

if(root){
 bindStudioLanguage(document);
 document.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 root.addEventListener('click',event=>{
  const target=event.target.closest('button[data-recovery]');
  if(target&&!target.disabled)void action(target.dataset.recovery);
 });
 root.addEventListener('cancel',event=>{if(!review)return;event.preventDefault();if(!busy)void action('cancel');},true);
 void refresh();
}
