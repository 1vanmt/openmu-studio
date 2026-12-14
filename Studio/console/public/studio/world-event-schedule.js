export const invasionEventNames=Object.freeze({
 GoldenInvasionPlugIn:'Golden Invasion',RedDragonInvasionPlugIn:'Red Dragon Invasion',WhiteWizardInvasionPlugIn:'White Wizard Invasion',
});
/** Periodic plugins whose timetable Studio edits; their multiplier and durations stay in Plugins. */
export const periodicEventNames=Object.freeze({HappyHourPlugIn:'Happy Hour',WanderingMerchantsPlugIn:'Wandering Merchant'});
const miniGameEventNames={BloodCastle:'Blood Castle',ChaosCastle:'Chaos Castle',DevilSquare:'Devil Square',Kanturu:'Kanturu'};
const eventNames={...miniGameEventNames,...invasionEventNames,...periodicEventNames};
export const editableEventSchedule=eventType=>Object.hasOwn(eventNames,eventType);
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const fingerprint=value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
const channelId=value=>Number.isInteger(value)&&value>=0&&value<=255;
const trimTime=value=>/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(value)?(value.length===5?value+':00':value):null;
const unique=values=>new Set(values).size===values.length;
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const stateMatches=(left,right)=>JSON.stringify(left.timetable)===JSON.stringify(right.timetable)&&JSON.stringify(left.allowedServerIds)===JSON.stringify(right.allowedServerIds);
const validState=state=>Array.isArray(state?.timetable)&&state.timetable.length<=96
 && state.timetable.every(time=>typeof time==='string'&&trimTime(time)===time)&&unique(state.timetable)
 && Array.isArray(state.allowedServerIds)&&state.allowedServerIds.length<=256
 && state.allowedServerIds.every(channelId)&&unique(state.allowedServerIds);

export function readEventScheduleRequest(query){
 const configurationId=query.get('configurationId'),eventType=query.get('eventType');
 if(query.size!==2||!guid(configurationId)||!editableEventSchedule(eventType))throw Error('Elige un evento con horario editable.');
 return {configurationId:configurationId.toLowerCase(),eventType};
}

export function verifyEventSchedule(data,scope){
 if(data?.configurationId!==scope.configurationId||data.eventType!==scope.eventType||!fingerprint(data.fingerprint)||typeof data.schedulerActive!=='boolean'
    ||!validState(data.state)||!Array.isArray(data.channels)||data.channels.length>256
    ||!data.channels.every(row=>channelId(row?.id)&&typeof row.description==='string')||!unique(data.channels.map(row=>row.id)))
  throw Error('OpenMU no confirmó el horario del evento.');
 return data;
}

export function eventScheduleRequest(body){
 const keys=['configurationId','eventType','operationId','fingerprint','timetable','allowedServerIds','apply','confirmationToken'];
 const refuse=()=>new Error('Revisa los horarios diarios y la selección de canales.');
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!keys.includes(key)))throw refuse();
 const {configurationId,eventType,operationId,fingerprint:source,timetable,allowedServerIds,apply,confirmationToken=null}=body;
 if(!guid(configurationId)||!editableEventSchedule(eventType)||!guid(operationId)||!fingerprint(source)||typeof apply!=='boolean'
    ||(apply?!fingerprint(confirmationToken):confirmationToken!==null)
    ||!Array.isArray(timetable)||timetable.length>96||!timetable.every(time=>typeof time==='string'&&trimTime(time))
    ||!Array.isArray(allowedServerIds)||allowedServerIds.length>256||!allowedServerIds.every(channelId)||!unique(allowedServerIds))throw refuse();
 const times=timetable.map(trimTime).sort();
 if(!unique(times))throw refuse();
 return {configurationId:configurationId.toLowerCase(),eventType,operationId:operationId.toLowerCase(),fingerprint:source.toUpperCase(),
  timetable:times,allowedServerIds:[...allowedServerIds].sort((a,b)=>a-b),apply,confirmationToken};
}

export function verifyEventScheduleChange(result,command){
 const change=result?.change;
 if(change?.configurationId!==command.configurationId||change.eventType!==command.eventType||change.operationId!==command.operationId
    ||!validState(change.before)||!validState(change.after)||!stateMatches(change.after,command)
    ||(command.apply?result.status!=='applied'||typeof result.runtimeVerified!=='boolean'
     :!fingerprint(result.confirmationToken)||Date.parse(result.expiresAt)<=Date.now()||!Number.isFinite(Date.parse(result.expiresAt))))
  throw Error('OpenMU no confirmó el cambio de horario.');
 return result;
}

export function renderEventScheduleEditor({data,language,disabled=false},t){
 const allowed=new Set(data.state.allowedServerIds);
 return '<form class="world-event-editor" method="dialog" data-event-schedule-form>'
  +'<p>'+t('Horario diario en la zona del servidor. Deja el horario vacío para pausar los inicios programados.','Daily times use the server time zone. Clear the timetable to pause scheduled starts.')+'</p>'
  +(!data.schedulerActive?'<p role="status">'+t('El plugin está desactivado. Puedes guardar cambios para usar después.','The plugin is inactive. You can save this schedule for later.')+'</p>':'')
  +'<label>'+t('Horas de inicio','Start times')+'<textarea name="timetable" rows="5" maxlength="900" spellcheck="false" '+(disabled?'disabled':'')+'>'
  +esc(data.state.timetable.map(time=>time.endsWith(':00')?time.slice(0,5):time).join('\n'))+'</textarea></label>'
  +'<small>'+t('Una hora por línea, en formato 24 h. Ejemplos: 09:00 y 18:30:15.','One time per line in 24-hour format. Examples: 09:00 and 18:30:15.')+'</small>'
  +'<fieldset><legend>'+t('Canales autorizados','Allowed channels')+'</legend>'
  +'<p>'+t('Deja todos sin marcar para permitir el evento en todos los canales.','Leave all unchecked to allow the event on every channel.')+'</p>'
  +data.channels.map(channel=>'<label><input type="checkbox" name="allowedServerIds" value="'+channel.id+'" '+(allowed.has(channel.id)?'checked ':'')+(disabled?'disabled':'')+'>'
    +t('Canal','Channel')+' '+channel.id+(channel.description?' · '+esc(channel.description):'')+'</label>').join('')
  +'</fieldset><p role="status" data-event-schedule-status></p><footer>'
  +'<button type="button" class="button" data-event-schedule-close>'+t('Cerrar','Close')+'</button>'
  +'<button type="submit" class="button primary" '+(disabled?'disabled':'')+'>'+t('Revisar horario','Review schedule')+'</button></footer></form>';
}

function reviewState(state,t){
 return '<p>'+t('Horas','Times')+' · '+esc(state.timetable.join(', ')||t('Sin inicios diarios','No daily starts'))+'</p>'
  +'<p>'+t('Canales','Channels')+' · '+esc(state.allowedServerIds.join(', ')||t('Todos','All'))+'</p>';
}

export async function openEventSchedule({api,configurationId,eventType,language,document,onSaved,onError}){
 if(!editableEventSchedule(eventType)||document.getElementById('studio-event-schedule'))return;
 const t=(es,en)=>language==='en'?en:es;
 const dialog=document.createElement('dialog'),opener=document.activeElement;
 dialog.id='studio-event-schedule';dialog.className='studio-account-review';
 dialog.setAttribute('aria-labelledby','studio-event-schedule-title');
 dialog.innerHTML='<h2 id="studio-event-schedule-title">'+eventNames[eventType]+' · '+t('Horario','Schedule')+'</h2><p role="status">'+t('Consultando…','Loading…')+'</p>';
 let busy=false,review=null,command=null,pending=false,closedReview=false;
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 document.body.append(dialog);dialog.showModal();

 try{
  const scope={configurationId,eventType},path='world/events/schedule';
  const data=verifyEventSchedule(await api(path+'?'+new URLSearchParams(scope)),scope);
  if(!dialog.open)return;
  dialog.querySelector('[role=status]').remove();
  dialog.insertAdjacentHTML('beforeend',renderEventScheduleEditor({data,language},t));
  const form=dialog.querySelector('form'),status=form.querySelector('[data-event-schedule-status]');
  const submit=form.querySelector('[type=submit]'),operationId=crypto.randomUUID();
  form.querySelector('[data-event-schedule-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
  const saved=result=>{dialog.close();void onSaved(result);};
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   if(busy)return;
   busy=true;submit.disabled=true;status.textContent='';
   try{
    if(pending){
     const receipt=await api('studio-accounts/status',{});
     if(receipt.operationId===operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){saved({runtimeVerified:false});return;}
     if(!receipt.pending){closedReview=true;status.textContent=t('Cierra y vuelve a consultar el horario.','Close and read the schedule again.');return;}
     status.textContent=t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the result yet.');return;
    }
    if(review){
     if(Date.parse(review.expiresAt)<=Date.now()){closedReview=true;status.textContent=t('La revisión venció. Cierra y consulta otra vez.','The review expired. Close and read again.');return;}
     const approved={...command,apply:true,confirmationToken:review.confirmationToken};
     const result=verifyEventScheduleChange(await api(path,approved),approved);
     if(!stateMatches(result.change.before,review.change.before)||!stateMatches(result.change.after,review.change.after))throw Error(t('OpenMU devolvió otro horario. Comprueba Auditoría.','OpenMU returned a different schedule. Check Audit History.'));
     saved(result);return;
    }
    const fields=new FormData(form);
    command=eventScheduleRequest({...scope,operationId,fingerprint:data.fingerprint,
     timetable:String(fields.get('timetable')??'').trim().split(/\s+/).filter(Boolean),
     allowedServerIds:fields.getAll('allowedServerIds').map(Number),apply:false});
    const result=verifyEventScheduleChange(await api(path,command),command);
    if(!stateMatches(result.change.before,data.state))throw Error(t('El horario guardado cambió. Cierra y consulta otra vez.','The saved schedule changed. Close and read again.'));
    review=result;
    form.querySelectorAll('textarea,fieldset').forEach(control=>{control.disabled=true;});
    status.insertAdjacentHTML('beforebegin','<section data-event-schedule-review><h3>'+t('Horario guardado','Saved schedule')+'</h3>'+reviewState(review.change.before,t)
     +'<h3>'+t('Horario propuesto','Proposed schedule')+'</h3>'+reviewState(review.change.after,t)+'</section>');
    submit.textContent=t('Guardar horario','Save schedule');
    submit.focus();
   }catch(error){
    status.textContent=error.message;
    if(review){
     pending=error.status===503||!error.status;
     closedReview=!pending;
     submit.textContent=pending?t('Comprobar resultado','Check outcome'):t('Cierra y vuelve a consultar','Close and read again');
    }
   }finally{busy=false;submit.disabled=closedReview;}
  });
 }catch(error){
  if(dialog.open)dialog.close();
  onError(error);
 }
}
