// Operations page: Connect Server and Chat Server power, and one announcement to every running game channel.
import {ANNOUNCEMENT_MAX,MESSAGE_BYTES,NOTICE_TYPES,announcementProblem,messageParts} from './services-model.js';

const states={
 Started:['En ejecución','Running'],Starting:['Iniciando','Starting'],Stopped:['Detenido','Stopped'],Stopping:['Deteniendo','Stopping'],Timeout:['Sin respuesta','Unresponsive']
};
const typeNames={ConnectServer:['Connect Server','Connect Server'],ChatServer:['Chat Server','Chat Server']};
const notices={GoldenCenter:['Dorado al centro','Centered gold'],BlueNormal:['Mensaje azul','Blue message']};
const actionNames={start:['Iniciar','Start'],stop:['Detener','Stop'],restart:['Reiniciar','Restart']};

/** What the action does to players, per service. */
export function serviceWarning(type,action,t){
 if(action==='start')return type==='ConnectServer'
  ?t('El Connect Server vuelve a escuchar: los jugadores verán la lista de servidores y podrán entrar.','The Connect Server listens again: players see the server list and can join.')
  :t('El Chat Server vuelve a escuchar: los chats privados entre amigos funcionarán de nuevo.','The Chat Server listens again: private chats between friends work again.');
 const what=type==='ConnectServer'
  ?t('Mientras esté detenido, nadie puede ver la lista de servidores ni entrar al juego. Los jugadores que ya están dentro siguen conectados.','While it is stopped, nobody can see the server list or join the game. Players already in game stay connected.')
  :t('Mientras esté detenido, los chats privados entre amigos no funcionan y se cierran las salas abiertas. El juego y los canales siguen funcionando.','While it is stopped, private chats between friends do not work and open rooms close. The game and channels keep running.');
 return action==='restart'?t('Se detiene y se vuelve a iniciar enseguida. ','It stops and starts again right away. ')+what:what;
}

export function renderServices({page,loading,error,preview},{t,esc,originalAdmin}){
 const rows=page?.items.map(row=>{
  const actions=!preview&&!loading?[row.canStart&&'start',row.canStop&&'stop',row.canRestart&&'restart'].filter(Boolean):[];
  return '<li class="channel-row" data-service-state="'+esc(row.state)+'"><div><h3>'+esc(row.description)+' <small>'+esc(t(...typeNames[row.type]))+' #'+row.id+'</small></h3>'
   +'<p class="muted">'+esc(t(...states[row.state]))+' · '+row.currentConnections+(row.maximumConnections>=2147483647?' / '+t('sin límite','no limit'):' / '+row.maximumConnections)+' '+t('conexiones','connections')+'</p></div>'
   +(actions.length?'<div class="channel-actions">'+actions.map(action=>'<button type="button" class="button" data-action="service-'+action+'" data-type="'+esc(row.type)
    +'" data-id="'+row.id+'" data-configuration="'+esc(row.configurationId)+'">'+t(...actionNames[action])+'</button>').join('')+'</div>':'')+'</li>';
 }).join('');
 return '<section class="ops-panel ops-channels" aria-labelledby="ops-services-title" aria-busy="'+loading+'">'
  +'<div class="ops-section-head"><h2 id="ops-services-title">'+t('Connect Server y Chat Server','Connect Server and Chat Server')+'</h2>'
  +'<a class="plain-link" href="'+originalAdmin+'/servers">'+t('Abrir Servers ↗','Open Servers ↗')+'</a></div>'
  +(loading?'<p role="status">'+t('Consultando servicios…','Loading services…')+'</p>':error
    ?'<p role="status">'+esc(error.message)+(error.status===428?' <a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a>':'')+'</p>'
    :rows?'<ul class="channel-list">'+rows+'</ul>':'<p class="muted">'+t('No hay Connect Server ni Chat Server en esta consulta.','No Connect Server or Chat Server in this snapshot.')+'</p>')
  +(!loading&&!error&&page&&!page.items.some(row=>row.type==='ChatServer')?'<p class="small muted">'+t('Esta versión de OpenMU no ofrece el Chat Server para gestionarlo: arranca y se detiene con OpenMU.','This OpenMU version does not offer the Chat Server for management: it starts and stops with OpenMU.')+'</p>':'')
  +'<p class="small muted">'+t('Studio no ofrece «reiniciar todo»: en OpenMU también abriría los demás canales configurados. Los canales de juego se gestionan uno a uno arriba.',
   'Studio does not offer "restart all": in OpenMU it would also open the other configured channels. Game channels are handled one by one above.')+'</p></section>';
}

function dialogShell(id,title,inner){
 const dialog=document.createElement('dialog');
 dialog.id='studio-account-review';dialog.className='studio-account-review';dialog.setAttribute('aria-labelledby',id);
 dialog.innerHTML='<form><header><h2 id="'+id+'">'+title+'</h2></header>'+inner+'</form>';
 return dialog;
}

/** Review, confirm and, if the answer is lost, check the recorded outcome of one service transition. */
export function openServicePower({service,action,api,t,esc,originalAdmin,onSaved}){
 if(document.getElementById('studio-account-review'))return;
 const opener=document.activeElement;
 const title=t(...actionNames[action])+' · '+t(...typeNames[service.type]);
 const dialog=dialogShell('service-power-title',esc(title),
  '<p><strong>'+esc(service.description)+'</strong> · '+esc(t(...typeNames[service.type]))+' #'+service.id+'</p>'
  +'<p class="admins-warning">'+esc(serviceWarning(service.type,action,t))+'</p>'
  +'<p role="status" class="small"></p><p data-sign-in hidden><a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cerrar','Close')+'</button><button type="submit" class="button primary">'+t('Revisar','Review')+'</button></footer>');
 const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),status=dialog.querySelector('[role=status]'),signIn=dialog.querySelector('[data-sign-in]');
 const identity={type:service.type,serverId:service.id,configurationId:service.configurationId,action,expectedState:action==='start'?'Stopped':'Started',operationId:crypto.randomUUID()};
 let review=null,busy=false,verify=false;
 const finish=state=>{dialog.close();void onSaved(state);};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 form.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  busy=true;submit.disabled=true;status.textContent='';signIn.hidden=true;
  try{
   if(verify){
    const receipt=await api('studio-accounts/status',{});
    if(receipt.operationId===identity.operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){finish(null);return;}
    status.textContent=receipt.pending?t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome yet.'):t('Comprueba el estado antes de repetir.','Check the status before retrying.');
    return;
   }
   if(review&&!(Date.parse(review.expiresAt)>Date.now())){status.textContent=t('La revisión venció. Vuelve a abrir el formulario.','This review expired. Reopen the form.');return;}
   const result=await api('studio-services/power',{...identity,apply:review!==null,...(review?{confirmationToken:review.confirmationToken}:{})});
   if(result.type!==identity.type||result.serverId!==identity.serverId||result.action!==action)throw Error(t('OpenMU devolvió otro servicio.','OpenMU returned a different service.'));
   if(review){finish(result.state);return;}
   review=result;
   status.textContent=t('Confirma para aplicar exactamente esta acción.','Confirm to apply exactly this action.');
   submit.textContent=t('Confirmar','Confirm')+' · '+t(...actionNames[action]);submit.className='button '+(action==='start'?'primary':'danger');submit.focus();
  }catch(error){
   status.textContent=error.message;signIn.hidden=error.status!==428;
   if(review&&error.status!==400&&error.status!==409){verify=true;submit.textContent=t('Comprobar resultado','Check outcome');}
  }finally{busy=false;submit.disabled=false;}
 });
 document.body.append(dialog);
 dialog.showModal();
}

/** The counter under the announcement text: characters and the number of messages players receive. */
export function announcementCounter(message,t){
 const parts=messageParts(message);
 return message.length+' / '+ANNOUNCEMENT_MAX+' · '+(parts===1?t('1 mensaje en el juego','1 message in game'):t(parts+' mensajes en el juego (hasta '+MESSAGE_BYTES+' bytes cada uno)',parts+' messages in game (up to '+MESSAGE_BYTES+' bytes each)'));
}

/** One announcement to every running channel: OpenMU lists the exact channels in the review and sends only to them. */
export function openAnnounceAll({api,t,esc,originalAdmin,onSaved}){
 if(document.getElementById('studio-account-review'))return;
 const opener=document.activeElement;
 const dialog=dialogShell('announce-all-title',t('Anuncio a todos los canales','Announcement to all channels'),
  '<div data-draft><label>'+t('Mensaje','Message')+'<textarea name="message" required maxlength="'+ANNOUNCEMENT_MAX+'" rows="3" autocomplete="off"></textarea></label>'
  +'<p class="small muted" data-counter>'+esc(announcementCounter('',t))+'</p>'
  +'<label>'+t('Cómo se muestra','Display style')+'<select name="messageType">'+NOTICE_TYPES.map(id=>'<option value="'+id+'">'+t(...notices[id])+'</option>').join('')+'</select></label></div>'
  +'<div data-reviewed hidden></div><p role="status" class="small"></p><p data-sign-in hidden><a href="'+originalAdmin+'/login?returnUrl=servers" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cerrar','Close')+'</button><button class="button primary" type="submit">'+t('Revisar anuncio','Review announcement')+'</button></footer>');
 const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),status=dialog.querySelector('[role=status]'),signIn=dialog.querySelector('[data-sign-in]');
 const draft=dialog.querySelector('[data-draft]'),reviewed=dialog.querySelector('[data-reviewed]'),counter=dialog.querySelector('[data-counter]');
 const operationId=crypto.randomUUID();
 let review=null,busy=false,verify=false;
 form.elements.message.addEventListener('input',()=>{counter.textContent=announcementCounter(form.elements.message.value,t);});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 form.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  const message=review?review.message:form.elements.message.value,messageType=review?review.messageType:form.elements.messageType.value;
  const problem=announcementProblem(message);
  if(problem){status.textContent=problem==='control'?t('El texto contiene caracteres no válidos.','The text contains invalid characters.'):t('Escribe un mensaje de 1 a '+ANNOUNCEMENT_MAX+' caracteres.','Write a message of 1 to '+ANNOUNCEMENT_MAX+' characters.');return;}
  busy=true;submit.disabled=true;status.textContent='';signIn.hidden=true;
  try{
   if(verify){
    const receipt=await api('studio-accounts/status',{});
    if(receipt.operationId===operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){dialog.close();void onSaved(null);return;}
    status.textContent=receipt.pending?t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome yet.'):t('Comprueba los canales antes de repetir.','Check the channels before retrying.');
    return;
   }
   if(review&&!(Date.parse(review.expiresAt)>Date.now())){status.textContent=t('La revisión venció. Vuelve a abrir el formulario.','This review expired. Reopen the form.');return;}
   const result=await api('studio-services/announce-all',{message,messageType,operationId,apply:review!==null,...(review?{confirmationToken:review.confirmationToken}:{})});
   if(review){dialog.close();void onSaved(result);return;}
   review=result;draft.hidden=true;reviewed.hidden=false;
   reviewed.innerHTML='<p class="muted">'+t(...notices[messageType])+' · '+esc(announcementCounter(message,t))+'</p><p class="channel-notice-message">'+esc(message)+'</p>'
    +'<p>'+t('Se enviará a estos canales en ejecución:','It will be sent to these running channels:')+'</p><ul>'+result.channels.map(row=>'<li>'+esc(row.description)+' · Server '+row.serverId+'</li>').join('')+'</ul>';
   status.textContent=t('Si un canal se detiene o reinicia antes del envío, no lo recibe y se indica después.','If a channel stops or restarts before sending, it does not receive it and this is shown afterwards.');
   submit.textContent=t('Enviar a todos','Send to all');submit.focus();
  }catch(error){
   status.textContent=error.message;signIn.hidden=error.status!==428;
   if(review&&error.status!==400&&error.status!==409){verify=true;submit.textContent=t('Comprobar resultado','Check outcome');}
  }finally{busy=false;submit.disabled=false;}
 });
 document.body.append(dialog);
 dialog.showModal();
}
