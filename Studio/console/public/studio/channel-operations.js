const notices={
 GoldenCenter:['Dorado al centro','Centered gold'],
 BlueNormal:['Mensaje azul','Blue message']
};
const states={
 Started:['En ejecución','Running'],
 Starting:['Iniciando','Starting'],
 Stopped:['Detenido','Stopped'],
 Stopping:['Guardando y deteniendo','Saving and stopping'],
 Timeout:['Sin respuesta','Unresponsive']
};

export function renderChannels({page,loading,error,preview,open=[],announced={}}, {t,esc,originalAdmin}){
 const label=(pair)=>t(...pair);
 const rows=page?.items.map(row=>{
  const listeners=row.listeners?.length?'<ul class="channel-listeners">'+row.listeners.map(listener=>
   '<li><span>TCP '+listener.port+'</span><span class="ops-state" data-state="'+(listener.bound?'running':'stopped')+'">'
   +label(listener.bound?['Escuchando','Listening']:['Cerrado','Closed'])+'</span></li>').join('')+'</ul>':'<p class="muted">'+label(['Sin lectura de puertos.','Listener status unavailable.'])+'</p>';
  const actions=!preview&&!loading?[
   row.canAnnounce&&['announce','Preparar anuncio','Prepare announcement'],
   row.canRestart&&['restart','Reiniciar conexiones','Restart connections'],
   row.canReloadConfiguration&&['reload-configuration','Recargar configuración','Reload configuration'],
   row.canReload&&['reload','Recargar condiciones de Drops','Reload Drop conditions'],
   row.canStart&&['start','Abrir conexiones','Open connections'],
   row.canStop&&['stop','Cerrar conexiones','Close connections'],
  ].filter(Boolean):[];
  const actionButton=([action,es,en])=>'<button type="button" class="button" data-action="channel-'+action
    +'" data-id="'+row.id+'" data-instance="'+esc(action==='start'||action==='stop'?row.powerRevision:row.instanceId)+'">'+t(es,en)+'</button>';
  const announcement=actions.find(([action])=>action==='announce');
  const maintenance=actions.filter(([action])=>action!=='announce');
  return '<li class="channel-row" data-channel-state="'+esc(row.state)+'"><div><h3>'+esc(row.description)+' <small>#'+row.id+'</small></h3>'
   +'<p class="muted">'+esc(label(states[row.state]))+' · '+row.currentConnections+(row.maximumConnections>=2147483647?' / '+label(['sin límite','no limit']):' / '+row.maximumConnections)+' '+label(['conexiones','connections'])+'</p></div>'
   +listeners+(actions.length?'<div class="channel-controls">'+(announcement?actionButton(announcement):'')
    +(announced[row.id]?'<p class="channel-announced" role="status">✓ '+t('Anuncio enviado a las ','Announcement sent at ')+esc(announced[row.id])+'</p>':'')
    +(maintenance.length?'<details data-channel-maintenance="'+row.id+'"'+(open.includes(String(row.id))?' open':'')+'><summary>'+t('Mantenimiento del canal','Channel maintenance')+'</summary>'
     +'<div class="channel-actions">'+maintenance.map(actionButton).join('')+'</div></details>':'')+'</div>':'')+'</li>';
 }).join('');
 return '<section class="ops-panel ops-channels" aria-labelledby="ops-channels-title" aria-busy="'+loading+'">'
  +'<div class="ops-section-head"><h2 id="ops-channels-title">'+label(['Canales del juego','Game channels'])+'</h2>'
  +'<a class="plain-link" href="'+originalAdmin+'/servers">'+label(['Abrir Servers ↗','Open Servers ↗'])+'</a></div>'
  +(loading?'<p role="status">'+label(['Consultando canales…','Loading channels…'])+'</p>':error
    ?'<p role="status">'+esc(error.message)+(error.status===428?' <a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'+label(['Iniciar sesión en OpenMU','Sign in to OpenMU'])+' ↗</a>':'')+'</p>'
    :rows?'<ul class="channel-list">'+rows+'</ul>':'<p class="muted">'+label(['No hay canales de juego en esta consulta.','No game channels in this snapshot.'])+'</p>')
  +(page?.total>page?.items.length?'<p class="muted">'+label(['Mostrando los primeros 100 canales.','Showing the first 100 channels.'])+'</p>':'')+'</section>';
}

export function openChannelAnnouncement({channel,api,t,esc,originalAdmin,onSaved}){
 if(document.getElementById('studio-account-review'))return;
 const dialog=document.createElement('dialog'),opener=document.activeElement;
 dialog.id='studio-account-review';
 dialog.className='studio-account-review';
 dialog.setAttribute('aria-labelledby','channel-notice-title');
 const title=t('Anuncio al canal','Channel announcement');
 dialog.innerHTML='<form><header><h2 id="channel-notice-title">'+title+'</h2><button class="button ghost" type="button" data-close aria-label="'+t('Cerrar','Close')+'">×</button></header>'
  +'<p><strong>'+esc(channel.description)+'</strong> · Server '+channel.id+'</p>'
  +'<div data-draft><label>'+t('Mensaje','Message')+'<input name="message" required maxlength="512" autocomplete="off"></label>'
  +'<label>'+t('Cómo se muestra','Display style')+'<select name="messageType">'+Object.entries(notices).map(([id,name])=>'<option value="'+id+'">'+t(...name)+'</option>').join('')+'</select></label></div>'
  +'<div data-reviewed hidden></div><p role="status" class="small"></p><p class="small" data-login hidden><a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cerrar','Close')+'</button><button class="button primary" type="submit">'+t('Revisar anuncio','Review announcement')+'</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),status=dialog.querySelector('[role=status]'),original=dialog.querySelector('[data-login]');
 const draft=dialog.querySelector('[data-draft]'),reviewed=dialog.querySelector('[data-reviewed]');
 const operationId=crypto.randomUUID(),identity={serverId:channel.id,instanceId:channel.instanceId,operationId};
 let review=null,busy=false,recovery=null;
 const showError=error=>{status.textContent=error.message;original.hidden=error.status!==428;};
 function recover(committing){
  if(recovery)return;
  recovery=document.createElement('button');
  recovery.type='button';
  recovery.className='button';
  recovery.textContent=t('Comprobar resultado','Check outcome');
  reviewed.hidden=false;reviewed.append(recovery);
  recovery.addEventListener('click',async()=>{
   if(busy)return;
   busy=true;recovery.disabled=true;
   try{
    const receipt=await api('studio-accounts/status',{});
    if(committing&&receipt.operationId===operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){
     eventDone();
    }else if(receipt.pending)status.textContent=t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome yet.');
    else {
     recovery.remove();recovery=null;
     status.textContent=t('Actualiza el canal antes de volver a revisar.','Refresh the channel before requesting another review.');
    }
   }catch(error){showError(error);}
   finally{busy=false;if(recovery)recovery.disabled=false;}
  });
 }
 function eventDone(){dialog.close();void onSaved();}
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();opener?.isConnected&&opener.focus({preventScroll:true});});
 dialog.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{if(!busy)dialog.close();}));
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||submit.disabled)return;
  const committing=review!==null,fields=new FormData(form);
  const messageType=committing?review.messageType:fields.get('messageType');
  const text=committing?review.message:fields.get('message');
  if(typeof text!=='string'||!text.trim()||!Object.hasOwn(notices,messageType))return;
  if(committing&&Date.parse(review.expiresAt)<=Date.now()){
   status.textContent=t('La revisión venció. Vuelve a abrir el formulario.','This review expired. Reopen the form.');
   submit.disabled=true;return;
  }
  busy=true;submit.disabled=true;status.textContent='';original.hidden=true;
  try{
   const result=await api('studio-accounts/announce',{...identity,message:text,messageType,apply:committing,...(committing?{confirmationToken:review.confirmationToken}:{})});
   if(result.serverId!==identity.serverId||result.instanceId!==identity.instanceId||result.description!==channel.description)
    throw Error(t('OpenMU devolvió otro canal.','OpenMU returned a different channel.'));
   if(committing){
    if(result.status!=='applied')throw Error(t('OpenMU aún no confirma el anuncio.','OpenMU has not confirmed the announcement.'));
    eventDone();return;
   }
   if(result.message!==text||result.messageType!==messageType||Date.parse(result.expiresAt)<=Date.now()
    ||typeof result.confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(result.confirmationToken))throw Error(t('La revisión no coincide con este anuncio.','The review does not match this announcement.'));
   review=result;draft.hidden=true;reviewed.hidden=false;
   reviewed.innerHTML='<p class="muted">'+t(...notices[messageType])+'</p><p class="channel-notice-message">'+esc(text)+'</p>';
   submit.textContent=t('Enviar al juego','Send to game');submit.focus();
  }catch(error){showError(error);if(committing||error.status===409||error.status===503)recover(committing);}
  finally{busy=false;submit.disabled=committing;}
 });
 document.body.append(dialog);
 dialog.showModal();
}

const channelGuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const exactConfiguration=value=>typeof value==='string'&&channelGuid.test(value)&&value!=='00000000-0000-0000-0000-000000000000';

export function openChannelRestart({channel,api,t,esc,originalAdmin,onSaved,action='restart'}){
 const fullReload=action==='reload-configuration';
 const reload=action==='reload'||fullReload;
 const power=action==='start'||action==='stop';
 const powerCopy=action==='start'?{
  title:t('Abrir conexiones del canal','Open channel connections'),
  explanation:t('Se abren los puertos de juego y se reanudan las tareas periódicas con la configuración que ya está cargada.',
   'Game ports open and periodic tasks resume with the configuration already loaded.'),
  review:t('Revisar apertura','Review opening'),
  confirm:t('Abrir conexiones','Open connections'),
  instructions:t('Confirma para abrir ambos puertos de juego de este canal.','Confirm to open both game ports on this channel.'),
  uncertain:t('OpenMU aún no confirma que se abrieron las conexiones.','OpenMU has not confirmed that the connections opened.'),
 }:{
  title:t('Cerrar conexiones del canal','Close channel connections'),
  explanation:t('El canal debe estar vacío. Se cierran sus puertos y se pausan las tareas periódicas. Los mapas y eventos que ya arrancaron siguen en memoria.',
   'The channel must be empty. Its ports close and periodic tasks pause. Loaded maps and events that already started stay in memory.'),
  review:t('Revisar cierre','Review closure'),
  confirm:t('Cerrar conexiones','Close connections'),
  instructions:t('Confirma para que este canal deje de aceptar conexiones.','Confirm to stop accepting connections on this channel.'),
  uncertain:t('OpenMU aún no confirma que se cerraron las conexiones.','OpenMU has not confirmed that the connections closed.'),
 };
 const copy=power?powerCopy:fullReload?{
  title:t('Recargar configuración del canal','Reload channel configuration'),
  explanation:t('El canal debe estar vacío y sin eventos en curso. OpenMU vuelve a abrir las conexiones y recrea los mapas con la configuración guardada. Usa esta opción para aplicar cambios guardados en Studio que piden recarga. Los plugins, clientes y ajustes globales del proceso se cargan por separado.',
   'The channel must be empty and have no events in progress. OpenMU reopens the connections and recreates maps from saved configuration. Use this option to apply Studio changes that require a reload. Plugins, clients and global process settings load separately.'),
  review:t('Revisar configuración','Review configuration'),
  confirm:t('Confirmar recarga','Confirm reload'),
  instructions:t('Confirma para aplicar la configuración guardada que OpenMU acaba de verificar.','Confirm to apply the saved configuration OpenMU just checked.'),
  uncertain:t('OpenMU aún no confirma la recarga de configuración.','OpenMU has not confirmed the configuration reload.'),
 }:reload?{
  title:t('Recargar condiciones de Drops','Reload Drop conditions'),
  explanation:t('El canal debe estar vacío. Se cargan las condiciones y el nivel de Item guardados para los Drops compartidos de mapas. Los puertos, mapas y eventos activos conservan su estado.',
   'The channel must be empty. This loads the saved conditions and Item Level for shared map Drops. Ports, maps and active events keep their current state.'),
  review:t('Revisar recarga','Review reload'),
  confirm:t('Confirmar recarga','Confirm reload'),
  instructions:t('Confirma para cargar las condiciones guardadas de Drops en este canal.','Confirm to load the saved Drop conditions on this channel.'),
  uncertain:t('OpenMU aún no confirma la recarga de Drops.','OpenMU has not confirmed the Drop conditions reload.'),
 }:{
  title:t('Reiniciar conexiones del canal','Restart channel connections'),
  explanation:t('El canal debe estar vacío. Sus eventos, mapas y configuración cargada se conservan.',
   'The channel must be empty. Running events, maps and loaded configuration stay in place.'),
  review:t('Revisar reinicio','Review restart'),
  confirm:t('Confirmar reinicio','Confirm restart'),
  instructions:t('Confirma para volver a abrir los puertos del canal.','Confirm to close and reopen the channel ports.'),
  uncertain:t('OpenMU aún no confirma el reinicio.','OpenMU has not confirmed the restart.'),
 };
 if(document.getElementById('studio-account-review'))return;
 const dialog=document.createElement('dialog'),opener=document.activeElement;
 dialog.id='studio-account-review';
 dialog.className='studio-account-review';
 dialog.setAttribute('aria-labelledby','channel-restart-title');
 dialog.innerHTML='<form><header><h2 id="channel-restart-title">'+copy.title+'</h2></header>'
  +'<p><strong>'+esc(channel.description)+'</strong> · Server '+channel.id+'</p>'
  +'<p>'+copy.explanation+'</p>'
  +'<p role="status" class="small"></p><p data-help hidden><a href="'+originalAdmin+'/servers" target="_blank" rel="noopener">'
  +t('Ver estado en OpenMU ↗','Check status in OpenMU ↗')+'</a></p>'
  +'<p data-sign-in hidden><a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'
  +t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cerrar','Close')+'</button>'
  +'<button type="submit" class="button primary">'+copy.review+'</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]');
 const status=dialog.querySelector('[role=status]'),help=dialog.querySelector('[data-help]'),signIn=dialog.querySelector('[data-sign-in]');
 const identity={serverId:channel.id,instanceId:power?channel.powerRevision:channel.instanceId,operationId:crypto.randomUUID()};
 let review=null,busy=false,verify=false;
 function finish(){dialog.close();void onSaved();}
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 form.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  busy=true;submit.disabled=true;status.textContent='';help.hidden=true;signIn.hidden=true;
  try{
   if(verify){
    const receipt=await api('studio-accounts/status',{});
    if(receipt.operationId===identity.operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){finish();return;}
    status.textContent=receipt.pending?t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome yet.')
     :t('Comprueba el estado del canal antes de repetir.','Check the channel status before retrying.');
    help.hidden=false;return;
   }
   if(review&&!(Date.parse(review.expiresAt)>Date.now())){
    status.textContent=t('La revisión venció. Vuelve a abrir el formulario.','This review expired. Reopen the form.');
    return;
   }
   const result=await api('studio-accounts/'+action,{...identity,apply:review!==null,...(review?{confirmationToken:review.confirmationToken}:{})});
   if(result.serverId!==identity.serverId||result.instanceId!==identity.instanceId||result.description!==channel.description)
    throw Error(t('OpenMU devolvió otro canal.','OpenMU returned a different channel.'));
   if(review){
    if(result.status!=='applied'||!result.newInstanceId||result.newInstanceId===identity.instanceId
      ||(reload&&result.configurationId!==review.configurationId))throw Error(copy.uncertain);
    finish();return;
   }
   if(typeof result.confirmationToken!=='string'||!/^[0-9a-f]{64}$/i.test(result.confirmationToken)||!(Date.parse(result.expiresAt)>Date.now())
    ||(reload&&!exactConfiguration(result.configurationId)))
    throw Error(t('OpenMU devolvió una revisión inválida.','OpenMU returned an invalid review.'));
   review=result;
   status.textContent=copy.instructions;
   submit.textContent=copy.confirm;
   submit.focus();
  }catch(error){
   status.textContent=error.message;
   help.hidden=error.status===428;
   signIn.hidden=error.status!==428;
   if(review){
    verify=true;
    submit.textContent=t('Comprobar resultado','Check outcome');
   }
  }finally{busy=false;submit.disabled=!verify&&review!==null&&!(Date.parse(review.expiresAt)>Date.now());}
 });
 document.body.append(dialog);
 dialog.showModal();
}
