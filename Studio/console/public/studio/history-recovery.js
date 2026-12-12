// Administrator-only ways out of a blocked Studio: manual resolution of a journal receipt, closing a stale
// Pending OpenMU audit entry, and clearing the account dispatch marker. Every write is review -> token -> apply.
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const guid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const hex64=value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
export const manualBlocking=row=>['dispatched','uncertain','applied'].includes(row?.status);
export const validNote=value=>typeof value==='string'&&value.trim().length>=4&&value.trim().length<=200&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value);
const fail=message=>{throw new Error(message);};

export function createRecoveryTools({api,state,draw,language=()=>'es',afterResolve=async()=>{},uuid=()=>crypto.randomUUID()}){
 const t=(es,en)=>language()==='en'?en:es;
 state.fields??={};
 const busy=async(phase,action)=>{
  if(state.phase!=='idle')fail(t('Espera a que termine la consulta actual.','Wait for the current request to finish.'));
  state.phase=phase;state.error=null;draw();
  try{return await action();}catch(error){state.error=error?.message??String(error);}finally{state.phase='idle';draw();}
 };
 async function manualReview(){
  const selected=state.selected;if(!selected||!manualBlocking(selected))fail(t('Selecciona una operación pendiente.','Select a pending operation.'));
  await busy('resolving',async()=>{
   const response=await api('operations/manual/preview',{id:selected.id}),review=response?.review;
   if(!plain(review)||review.id!==selected.id||!hex64(review.token)||review.status!==selected.status)fail(t('La revisión no corresponde a esta operación.','The review does not match this operation.'));
   state.manual=review;state.fields.manualOutcome='';state.fields.manualNote='';
  });
 }
 async function manualCancel(){
  const review=state.manual;state.manual=null;draw();
  if(review)try{await api('operations/manual/cancel',{token:review.token});}catch{}
 }
 async function manualApply(){
  const review=state.manual,outcome=state.fields.manualOutcome,note=(state.fields.manualNote??'').trim();
  if(!review)fail(t('Revisa la operación primero.','Review the operation first.'));
  if(!['applied','not_applied'].includes(outcome))fail(t('Elige si el cambio se aplicó o no.','Choose whether the change was applied.'));
  if(!validNote(note))fail(t('Escribe una nota de 4 a 200 caracteres.','Write a note of 4 to 200 characters.'));
  await busy('resolving',async()=>{
   try{
    const response=await api('operations/manual/apply',{token:review.token,id:review.id,outcome,note});
    if(response?.operation?.id!==review.id||response.operation.resolution!=='manual')fail(t('Studio no confirmó la resolución. Consulta la operación de nuevo.','Studio did not confirm the resolution. Check the operation again.'));
    state.message=t('Resolución manual registrada. La operación ya no bloquea Studio.','Manual resolution saved. The operation no longer blocks Studio.');
   }finally{state.manual=null;}
  });
  if(!state.error)await afterResolve(review.id);
 }
 async function markerCheck(){
  await busy('resolving',async()=>{
   const value=await api('studio-accounts/dispatch/preview',{});
   if(!plain(value)||typeof value.pending!=='boolean')fail(t('Respuesta del marcador no válida.','Invalid marker response.'));
   state.dispatch=value;state.closeReview=null;
   if(value.pending&&guid(value.operationId))state.fields.closeAuditId??=value.operationId;
  });
 }
 async function markerStatus(){
  await busy('resolving',async()=>{
   const value=await api('studio-accounts/status',{});
   state.message=value?.pending===false?t('Auditoría confirmó el resultado. El marcador se liberó.','Audit History confirmed the outcome. The marker was cleared.'):t('La operación sigue sin resultado en Auditoría.','Audit History still has no outcome for this operation.');
  });
  await markerCheck();
 }
 async function markerClear(){
  const value=state.dispatch;if(!value?.clearable||!hex64(value.confirmationToken))fail(t('Comprueba el marcador primero.','Check the marker first.'));
  await busy('resolving',async()=>{
   try{
    const result=await api('studio-accounts/dispatch/clear',{operationId:value.operationId,confirmationToken:value.confirmationToken});
    if(result?.cleared!==true)fail(t('El marcador no se liberó.','The marker was not cleared.'));
    state.dispatch={pending:false};state.message=t('Marcador liberado. Studio puede volver a editar Cuentas.','Marker cleared. Studio can edit accounts again.');
   }finally{if(state.dispatch?.pending)state.dispatch={...state.dispatch,clearable:false,confirmationToken:null};}
  });
 }
 async function closeReview(){
  const auditId=(state.fields.closeAuditId??'').trim().toLowerCase(),decision=state.fields.closeDecision,note=(state.fields.closeNote??'').trim();
  if(!guid(auditId))fail(t('Indica el ID exacto del registro de Auditoría.','Enter the exact Audit History entry ID.'));
  if(!['applied','not_applied'].includes(decision))fail(t('Elige si el cambio se aplicó o no.','Choose whether the change was applied.'));
  if(!validNote(note))fail(t('Escribe una nota de 4 a 200 caracteres.','Write a note of 4 to 200 characters.'));
  await busy('resolving',async()=>{
   const operationId=uuid(),review=await api('studio-accounts/close-pending',{auditId,decision,note,operationId,apply:false});
   if(review?.auditId!==auditId||!hex64(review.confirmationToken))fail(t('OpenMU no devolvió una revisión válida.','OpenMU did not return a valid review.'));
   state.closeReview={...review,operationId};
  });
 }
 async function closeApply(){
  const review=state.closeReview;if(!review)fail(t('Revisa el cierre primero.','Review the closure first.'));
  await busy('resolving',async()=>{
   try{
    const result=await api('studio-accounts/close-pending',{auditId:review.auditId,decision:review.decision,note:review.note,operationId:review.operationId,apply:true,confirmationToken:review.confirmationToken});
    if(result?.status!=='applied'||result.auditId!==review.auditId)fail(t('OpenMU no confirmó el cierre. Consulta Auditoría.','OpenMU did not confirm the closure. Check Audit History.'));
    state.message=t('Registro de Auditoría cerrado como '+result.outcome+'. Comprueba ahora el marcador.','Audit History entry closed as '+result.outcome+'. Check the marker now.');
   }finally{state.closeReview=null;}
  });
  if(!state.error)await markerCheck();
 }
 return {manualReview,manualCancel,manualApply,markerCheck,markerStatus,markerClear,closeReview,closeApply,closeCancel(){state.closeReview=null;draw();}};
}

const disabled=state=>state.phase!=='idle'||state.session?.preview===true?'disabled':'';
const radio=(name,value,current,label)=>`<label class="history-choice"><input type="radio" name="${name}" value="${value}" data-history-field="${name}" ${current===value?'checked':''}> ${label}</label>`;
const pre=value=>`<pre>${esc(JSON.stringify(value??null,null,2))}</pre>`;
function auditRows(rows,t){
 if(!Array.isArray(rows))return '<p>'+t('No se pudo consultar Auditoría de OpenMU.','OpenMU Audit History could not be read.')+'</p>';
 if(!rows.length)return '<p>'+t('No hay registros de Auditoría cerca de esta operación.','No Audit History entries near this operation.')+'</p>';
 return '<ul class="history-audit-list">'+rows.map(row=>`<li><code>${esc(row.id)}</code> · ${esc(row.operation)} · <strong>${esc(row.outcome)}</strong> · ${esc(row.startedAt)}</li>`).join('')+'</ul>';
}
export function renderManualResolution(state,language='es'){
 const t=(es,en)=>language==='en'?en:es,selected=state.selected;
 if(!manualBlocking(selected))return '';
 const review=state.manual?.id===selected.id?state.manual:null,f=state.fields??{};
 if(!review)return `<div class="history-manual"><h3>${t('Resolución manual','Manual resolution')}</h3><p>${t('Si la comprobación no puede acreditar el resultado (por ejemplo, el jugador ya siguió jugando o OpenMU no respondió), un Administrator puede registrar qué ocurrió. No se envía nada al juego.','If the check cannot verify the outcome (for example, the player kept playing or OpenMU did not respond), an Administrator can record what happened. Nothing is sent to the game.')}</p><button class="button" data-history-action="manual-review" ${disabled(state)}>${state.phase==='resolving'?t('Consultando…','Loading…'):t('Revisar para resolver manualmente','Review for manual resolution')}</button></div>`;
 const check={matches:t('Los valores guardados coinciden con el cambio.','The saved values match the change.'),not_confirmed:t('Los valores guardados ya no coinciden o no se pudieron leer.','The saved values no longer match or could not be read.'),not_applicable:t('Sin recibo de éxito: compara tú los valores.','No success receipt: compare the values yourself.')}[review.savedCheck]??'';
 return `<div class="history-manual" aria-labelledby="history-manual-heading"><h3 id="history-manual-heading">${t('Resolución manual','Manual resolution')} · ${esc(review.status)}</h3><p>${esc(check)}</p>
 <div class="history-detail-grid"><details open><summary>${t('Qué se quería hacer','Intended change')}</summary>${pre(review.intended)}</details><details open><summary>${t('Estado guardado actual','Current saved state')}</summary>${review.saved===null?'<p>'+t('No disponible para esta operación. Abre la pantalla de origen.','Not available for this operation. Open the source page.')+'</p>':pre(review.saved)}</details></div>
 <details><summary>${t('Auditoría de OpenMU cercana','Nearby OpenMU Audit History')}</summary>${auditRows(review.audit,t)}</details>
 <fieldset class="history-manual-form"><legend>${t('Resultado comprobado','Checked outcome')}</legend>${radio('manualOutcome','applied',f.manualOutcome,t('Se aplicó','It was applied'))}${radio('manualOutcome','not_applied',f.manualOutcome,t('No se aplicó','It was not applied'))}
 <label for="history-manual-note">${t('Nota (4–200 caracteres)','Note (4–200 characters)')}</label><input id="history-manual-note" maxlength="200" data-history-field="manualNote" value="${esc(f.manualNote??'')}"></fieldset>
 <p class="removal-warning" data-history-double-apply>${t('Si eliges «No se aplicó» y repites el cambio mientras el original aún podría estar en curso, puede aplicarse dos veces. Studio sólo lo permite 10 minutos después y sin registros Pending en Auditoría.','If you choose “It was not applied” and repeat the change while the original may still be running, it can apply twice. Studio only allows this after 10 minutes and with no Pending Audit entries.')}</p>
 <p>${t('La confirmación se usa una sola vez y queda en el registro con tu Administrator y la hora.','The confirmation can be used once and is recorded with your Administrator and the time.')}</p>
 <div class="history-operation-actions"><button class="button" data-history-action="manual-cancel" ${state.phase!=='idle'?'disabled':''}>${t('Cancelar','Cancel')}</button><button class="button primary" data-history-action="manual-apply" ${disabled(state)}>${state.phase==='resolving'?t('Registrando…','Saving…'):t('Confirmar resolución','Confirm resolution')}</button></div></div>`;
}
export function renderDispatchMarker(state,language='es'){
 const t=(es,en)=>language==='en'?en:es,value=state.dispatch,f=state.fields??{},close=state.closeReview;
 let body='<p>'+t('Las acciones de Cuentas, canales, Guild y Cash Shop dejan un marcador mientras OpenMU responde. Si quedó, Studio no permite otras ediciones.','Account, channel, Guild and Cash Shop actions leave a marker while OpenMU responds. If it remains, Studio blocks other edits.')+'</p>';
 if(value&&!value.pending)body+='<p><strong>'+t('No hay marcador pendiente.','No pending marker.')+'</strong></p>';
 if(value?.pending){
  const entry=value.entry;
  body+=`<p>${t('Marcador','Marker')} <code>${esc(value.operationId)}</code></p><p>${entry?`${esc(entry.operation)} · <strong>${esc(entry.outcome)}</strong> · ${esc(entry.startedAt)}`:t('Auditoría no tiene este registro: OpenMU no lo recibió.','Audit History has no such entry: OpenMU never received it.')}</p>`;
  const late=value.lateCompletion;
  if(late)body+=`<p class="home-alert" role="alert" data-history-late>${t('La operación original terminó después del cierre manual. Resultado real','The original operation finished after the manual closure. Real outcome')}: <strong>${esc(late.outcome)}</strong>${late.completedAt?' · '+esc(late.completedAt):''}. ${t('Si la repetiste, puede haberse aplicado dos veces: comprueba el saldo o el estado antes de seguir.','If you repeated it, it may have applied twice: check the balance or state before going on.')}</p>`;
  if(value.clearable)body+=`<button class="button primary" data-history-action="marker-clear" ${disabled(state)}>${t('Liberar marcador','Clear marker')}</button>`;
  else if(!entry)body+=`<button class="button primary" data-history-action="marker-status" ${disabled(state)}>${t('Cerrar como no enviada','Close as not sent')}</button>`;
 }
 if(value?.pending&&value.entry?.outcome==='Pending'){
  body+=`<fieldset class="history-manual-form"><legend>${t('Cerrar registro Pending de OpenMU','Close a Pending OpenMU entry')}</legend><p>${t('Sólo si OpenMU se detuvo durante la operación y pasaron al menos 10 minutos. Comprueba antes el resultado en el juego.','Only if OpenMU stopped during the operation and at least 10 minutes have passed. Check the result in the game first.')}</p>
  <p class="removal-warning" data-history-double-apply>${t('Atención: si eliges «No se aplicó» y luego repites el cambio mientras la operación original aún podría estar en curso, puede aplicarse dos veces (por ejemplo, WCoin entregados dos veces). Si la original termina después, Auditoría muestra su resultado real como audit_late_completion.','Warning: if you choose “It was not applied” and then repeat the change while the original may still be running, it can apply twice (for example, WCoin granted twice). If the original finishes later, Audit shows its real outcome as audit_late_completion.')}</p>
  <label for="history-close-audit">${t('ID de Auditoría','Audit entry ID')}</label><input id="history-close-audit" data-history-field="closeAuditId" value="${esc(f.closeAuditId??'')}">
  ${radio('closeDecision','applied',f.closeDecision,t('Se aplicó','It was applied'))}${radio('closeDecision','not_applied',f.closeDecision,t('No se aplicó','It was not applied'))}
  <label for="history-close-note">${t('Nota (4–200 caracteres)','Note (4–200 characters)')}</label><input id="history-close-note" maxlength="200" data-history-field="closeNote" value="${esc(f.closeNote??'')}">
  ${close?`<dl class="history-review-values"><div><dt>${t('Operación','Operation')}</dt><dd>${esc(close.operation)}</dd></div><div><dt>${t('Administrator original','Original Administrator')}</dt><dd>${esc(close.principalName)}</dd></div><div><dt>${t('Inicio','Started')}</dt><dd>${esc(close.startedAt)}</dd></div><div><dt>${t('Se registrará como','Will be recorded as')}</dt><dd>${esc(close.outcome)}</dd></div></dl>
  <div class="history-operation-actions"><button class="button" data-history-action="marker-close-cancel" ${state.phase!=='idle'?'disabled':''}>${t('Cancelar','Cancel')}</button><button class="button primary" data-history-action="marker-close-apply" ${disabled(state)}>${t('Confirmar cierre','Confirm closure')}</button></div>`
  :`<button class="button" data-history-action="marker-close-review" ${disabled(state)}>${t('Revisar cierre','Review closure')}</button>`}</fieldset>`;
 }
 return `<section class="history-card history-marker"><p class="eyebrow">${t('ACCIONES DE OPENMU','OPENMU ACTIONS')}</p><h2>${t('Marcador de envío','Dispatch marker')}</h2>${body}<button class="button" data-history-action="marker-check" ${state.phase!=='idle'||!state.owner?'disabled':''}>${state.phase==='resolving'?t('Consultando…','Loading…'):t('Comprobar marcador','Check marker')}</button></section>`;
}
