export function openAccountAction({action,loginName,accountId,serverId,generation,characterName,expectedState,targetState,stateLabel,api,esc,t,onSaved,originalAdmin}){
 if(document.getElementById('studio-account-review'))return;
 const labels={disconnectBan:t('Desconectar y bloquear','Disconnect and ban'),create:t('Crear cuenta','Create account'),password:t('Restablecer contraseña','Reset password'),disconnect:t('Cerrar conexión','Disconnect client'),stopOffline:t('Detener Offline Helper','Stop Offline Helper')};
 if(action==='state'||action==='disconnectBan'){const text=targetState==='Banned'?t('Bloquear sin fecha','Ban indefinitely'):targetState==='TemporarilyBanned'?t('Bloqueo temporal','Temporary ban'):t('Reactivar cuenta','Unban account');if(action==='state')labels.state=text;else labels.disconnectBan=targetState==='TemporarilyBanned'?t('Desconectar y bloqueo temporal','Disconnect and temporary ban'):t('Desconectar y bloquear sin fecha','Disconnect and ban indefinitely');}
 const moderation=action==='state'||action==='disconnectBan';
 const temporary=moderation&&targetState==='TemporarilyBanned';
 const banning=moderation&&(targetState==='Banned'||targetState==='TemporarilyBanned');
 const durations=[[1,t('1 hora','1 hour')],[6,t('6 horas','6 hours')],[24,t('1 día','1 day')],[72,t('3 días','3 days')],[168,t('7 días','7 days')],[720,t('30 días','30 days')]];
 const states=action==='state'?{expectedState,targetState}:{};
 // Disconnect and ban: the connection is closed first and the ban is reviewed and applied right after, in this same dialog.
 const composite=action==='disconnectBan';
 const requiresPassword=action==='create'||action==='password';
 const dialog=document.createElement('dialog');
 dialog.id='studio-account-review';
 dialog.className='studio-account-review';
 dialog.setAttribute('aria-labelledby','studio-account-title');
 const nameField=action==='create'?'<label>'+t('Nombre de cuenta','Account name')+'<input name="loginName" required minlength="3" maxlength="10" pattern="[A-Za-z0-9]{3,10}" autocapitalize="none" spellcheck="false" autocomplete="off"></label><small>'+t('De 3 a 10 letras o números.','Use 3–10 letters or numbers.')+'</small>'
  +'<label>'+t('Correo (opcional)','E-mail (optional)')+'<input name="eMail" type="email" maxlength="254" autocomplete="off" spellcheck="false"></label>'
  +'<label>Security Code '+t('(opcional)','(optional)')+'<input name="securityCode" type="password" minlength="3" maxlength="10" pattern="[\\x21-\\x7e]{3,10}" autocomplete="off"></label><small>'+t('El juego lo pide para borrar personajes; sin él, pide la contraseña.','The game asks for it to delete characters; without it, it asks for the password.')+'</small>':'<p><strong>'+esc(loginName)+'</strong>'+(serverId!=null?' · Server '+serverId:'')+(characterName?' · '+esc(characterName):'')+'</p>'
  +(temporary?'<label>'+t('Duración','Duration')+'<select name="banHours">'+durations.map(([hours,label])=>'<option value="'+hours+'"'+(hours===24?' selected':'')+'>'+label+'</option>').join('')+'</select></label><small>'+t('Al vencer, Studio reactiva la cuenta solo y lo deja en Audit History.','When it ends, Studio unbans the account by itself and records it in Audit History.')+'</small>':'')
  +(banning?'<label>'+t('Motivo (opcional)','Reason (optional)')+'<input name="reason" maxlength="120" autocomplete="off" placeholder="'+t('Por ejemplo: uso de hacks en Devias','For example: hacking in Devias')+'"></label><small>'+t('Studio lo guarda y lo muestra en la ficha de la cuenta.','Studio keeps it and shows it on the account card.')+'</small>':'');
 dialog.innerHTML='<form><header><h2 id="studio-account-title">'+labels[action]+'</h2><button type="button" class="button ghost" data-close aria-label="'+t('Cerrar','Close')+'">×</button></header>'
  +'<div data-target>'+nameField+'</div><div data-confirm hidden></div><p class="small" role="status" data-status></p>'
  +'<p class="small" data-original hidden><a href="'+originalAdmin+'/login" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cancelar','Cancel')+'</button><button type="submit" class="button primary">'+t('Revisar','Review')+'</button></footer></form>';
 const form=dialog.querySelector('form'),status=dialog.querySelector('[data-status]'),confirm=dialog.querySelector('[data-confirm]'),target=dialog.querySelector('[data-target]'),submit=form.querySelector('[type=submit]'),original=dialog.querySelector('[data-original]');
 const opener=document.activeElement;
 let operationId=crypto.randomUUID();
 let review=null,busy=false,reason='',stage='disconnect',banReview=null,profile={};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{if(!busy)dialog.close();}));
 function showReview(){
  target.hidden=true;
  confirm.hidden=false;
  const description=action==='stopOffline'
   ?t('OpenMU guardará el progreso y detendrá esta sesión.','OpenMU will save progress and stop this session.')
   :composite
   ?(temporary?t('Se cerrará la conexión del jugador y enseguida se bloqueará la cuenta hasta el ','The player’s connection will close, then the account is banned until ')+new Intl.DateTimeFormat(t('es-PE','en-US'),{dateStyle:'short',timeStyle:'short'}).format(new Date(Date.now()+Number(form.elements.namedItem('banHours').value)*3600_000)).replace(/\.?$/,'.'):t('Se cerrará la conexión del jugador y enseguida se bloqueará la cuenta sin fecha.','The player’s connection will close, then the account is banned indefinitely.'))+' '+t('Si el jugador vuelve a entrar entre los dos pasos, Studio lo avisará y no bloqueará nada a medias.','If the player reconnects between the two steps, Studio tells you and nothing is left half done.')
   :action==='disconnect'
   ?t('Se cerrará esta conexión de juego. Si el jugador se reconecta, revisa la nueva sesión.', 'This game connection will close. Review the new session if the player reconnects.')
   :action==='password'
    ?t('El jugador debe estar desconectado. La próxima vez ingresará con la contraseña nueva.', 'The player must be offline. Their next login uses the new password.')
    :action==='state'
     ?targetState==='Banned'
      ?t('La cuenta quedará bloqueada hasta que un administrador la reactive.','The account will remain banned until an administrator unbans it.')
      :targetState==='TemporarilyBanned'
      ?t('El jugador verá «bloqueo temporal» al entrar. Studio reactivará la cuenta el ','The player sees “temporary block” at login. Studio unbans the account on ')+new Intl.DateTimeFormat(t('es-PE','en-US'),{dateStyle:'short',timeStyle:'short'}).format(new Date(review.until)).replace(/\.?$/,'.')
      :t('La cuenta podrá volver a entrar al juego.','The account will be able to sign in to the game again.')
     :t('La cuenta se creará vacía. El jugador podrá crear un personaje al entrar.', 'The new account is empty. The player can create a character after logging in.');
  confirm.innerHTML='<strong>'+esc(review.loginName)+'</strong>'+(action==='create'&&(profile.eMail||profile.securityCode)?'<p class="small">'+(profile.eMail?t('Correo: ','E-mail: ')+esc(profile.eMail):'')+(profile.eMail&&profile.securityCode?' · ':'')+(profile.securityCode?'Security Code: '+t('definido','set'):'')+'</p>':'')+(review.serverId!=null?' · Server '+review.serverId:'')+(review.characterName?' · '+esc(review.characterName):'')+'<p class="small muted">'+description+'</p>'
   +(action==='state'?'<p>'+esc(stateLabel(review.beforeState))+' → '+esc(stateLabel(review.afterState))+'</p>':composite?'<p>'+t('1. Cerrar conexión · 2. ','1. Disconnect · 2. ')+esc(stateLabel(expectedState))+' → '+esc(stateLabel(targetState))+'</p>':'')
   +(reason?'<p class="small">'+t('Motivo: ','Reason: ')+esc(reason)+'</p>':'')
   +(!requiresPassword?'':'<label>'+t('Contraseña nueva','New password')+'<input name="password" type="password" minlength="3" maxlength="10" autocomplete="new-password" required></label><small>'+t('De 3 a 10 caracteres ASCII imprimibles.','Use 3–10 printable ASCII characters.')+'</small>');
  submit.textContent=labels[action];
  confirm.querySelector('input')?.focus();
 }
 // The ban half of "disconnect and ban": reviewed and applied right after the connection closes.
 async function banAfterDisconnect(){
  stage='ban';
  operationId=crypto.randomUUID();
  const base={action:'state',loginName:review.loginName,accountId:review.accountId,serverId:null,operationId,expectedState,targetState,...(temporary?{banHours:review.banHours}:{}),...(reason?{reason}:{})};
  let banReview;
  try{banReview=await api('studio-accounts/change',{...base,apply:false});}
  catch(error){
   // The connection is already closed: the likely cause is that the player came back before the ban could be reviewed.
   const race=error.status===409||error.status===503;
   throw Object.assign(new Error(t('La conexión se cerró, pero la cuenta no se bloqueó: ','The connection closed, but the account was not banned: ')+(race?t('el jugador pudo volver a entrar antes del bloqueo. Revisa la cuenta y vuelve a pulsar «Desconectar y bloquear».','the player may have reconnected before the ban. Check the account and select “Disconnect and ban” again.'):error.message)),{status:error.status,banReviewFailed:true});
  }
  return api('studio-accounts/change',{...base,apply:true,confirmationToken:banReview.confirmationToken});
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||submit.disabled)return;
  const committing=review!==null;
  let payload;
  const apiAction=composite?'disconnect':action;
  if(committing){
   if(Date.parse(review.expiresAt)<=Date.now()){status.textContent=t('La revisión venció. Cierra y vuelve a abrir el formulario.','Review expired. Close and reopen the form.');submit.disabled=true;return;}
   payload={action:apiAction,loginName:review.loginName,accountId:review.accountId,serverId:review.serverId,apply:true,confirmationToken:review.confirmationToken,operationId,...profile,...(generation?{generation}: {}),...states,...(temporary&&!composite?{banHours:review.banHours}:{}),...(reason&&!composite?{reason}:{})};
   if(requiresPassword){
    const field=form.elements.namedItem('password');
    if(!/^[\x20-\x7e]{3,10}$/.test(field.value)){status.textContent=t('Introduce una contraseña de 3 a 10 caracteres ASCII imprimibles.','Enter 3–10 printable ASCII characters.');return;}
    payload.password=field.value;
    field.value='';
   }
  }else{
   payload={action:apiAction,loginName:loginName??String(form.elements.namedItem('loginName')?.value??''),accountId:accountId??null,serverId:serverId??null,apply:false,operationId,...(generation?{generation}: {}),...states,...(temporary&&!composite?{banHours:Number(form.elements.namedItem('banHours').value)}:{})};
   reason=banning?String(form.elements.namedItem('reason')?.value??'').replace(/\s+/g,' ').trim().slice(0,120):'';
   if(action==='create'){
    // The same e-mail and Security Code must be sent with the review and with the confirmation.
    const eMail=String(form.elements.namedItem('eMail')?.value??'').trim(),securityCode=String(form.elements.namedItem('securityCode')?.value??'');
    if(eMail&&!/^[\x21-\x7e]+@[\x21-\x7e]+$/.test(eMail)){status.textContent=t('Revisa el correo.','Check the e-mail address.');return;}
    if(securityCode&&!/^[\x21-\x7e]{3,10}$/.test(securityCode)){status.textContent=t('El Security Code usa de 3 a 10 caracteres sin espacios.','The Security Code uses 3–10 characters without spaces.');return;}
    profile={...(eMail?{eMail}:{}),...(securityCode?{securityCode}:{})};
    Object.assign(payload,profile);
   }
   if(reason&&!composite)payload.reason=reason;
  }
  busy=true;submit.disabled=true;status.textContent='';
  try{
   const result=await api('studio-accounts/change',payload);
   if(committing&&composite){
    status.textContent=t('Conexión cerrada. Bloqueando la cuenta…','Connection closed. Banning the account…');
    const banned=await banAfterDisconnect();
    busy=false;dialog.close();await onSaved({loginName:review.loginName,accountId:review.accountId,afterState:targetState,until:banned?.until});return;
   }
   if(committing){busy=false;dialog.close();await onSaved(result);return;}
   if(composite&&temporary)result.banHours=Number(form.elements.namedItem('banHours').value);
   review=result;
   for(const field of ['loginName','eMail','securityCode'])if(form.elements.namedItem(field))form.elements.namedItem(field).disabled=true;
   showReview();
  }catch(error){
   status.textContent=error.message;
   original.hidden=error.status!==428;
   if(error.banReviewFailed){
    confirm.hidden=false;
    // Nothing was banned: a fresh review is needed, so the form cannot be submitted again.
    confirm.replaceChildren();submit.hidden=true;
   }else if(error.status===409||error.status===503||committing){
    const recovery=document.createElement('button');
    recovery.type='button';
    recovery.className='button';
    recovery.textContent=t('Comprobar resultado','Check outcome');
    confirm.hidden=false;
    confirm.replaceChildren(recovery);
    recovery.addEventListener('click',async()=>{
     if(busy)return;
     busy=true;recovery.disabled=true;
     try{
      const result=await api('studio-accounts/status',{});
      const exactSuccess=committing&&result.operationId===operationId&&result.outcome==='Succeeded'&&!result.pending;
      status.textContent=result.pending?t('Audit History aún no confirma el resultado.','Audit History has not confirmed the outcome yet.')
       :exactSuccess?(composite&&stage==='disconnect'?t('OpenMU confirma que la conexión se cerró. Vuelve a pulsar «Desconectar y bloquear» para bloquear la cuenta.','OpenMU confirms the connection closed. Select “Disconnect and ban” again to ban the account.'):t('OpenMU confirma que la operación se aplicó.','OpenMU confirms the operation succeeded.'))
       :t('No hay una operación pendiente. Actualiza antes de revisar otra.','There is no pending operation. Refresh before reviewing another.');
      if(!result.pending) {
       recovery.remove();
       // The change did happen, so the page refreshes exactly as if the answer had arrived.
       if(exactSuccess&&!(composite&&stage==='disconnect')){
        dialog.close();
        const created=action==='create'?String(form.elements.namedItem('loginName')?.value??''):loginName;
        await onSaved(action==='state'||composite?{loginName,accountId,afterState:targetState}:{loginName:created,accountId,confirmed:true});
       }
      }
     }catch(failure){status.textContent=failure.message;original.hidden=failure.status!==428;}
     finally{busy=false;recovery.disabled=false;}
    });
   }
  }finally{
   busy=false;
   submit.disabled=committing;
  }
 });
 document.body.append(dialog);
 dialog.showModal();
}
