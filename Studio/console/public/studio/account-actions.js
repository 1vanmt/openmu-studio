export function openAccountAction({action,loginName,accountId,serverId,generation,characterName,expectedState,targetState,stateLabel,api,esc,t,onSaved,originalAdmin}){
 if(document.getElementById('studio-account-review'))return;
 const labels={create:t('Crear cuenta','Create account'),password:t('Restablecer contraseña','Reset password'),disconnect:t('Cerrar conexión','Disconnect client'),stopOffline:t('Detener Offline Helper','Stop Offline Helper')};
 if(action==='state')labels.state=targetState==='Banned'?t('Bloquear sin fecha','Ban indefinitely'):targetState==='TemporarilyBanned'?t('Bloqueo temporal','Temporary ban'):t('Reactivar cuenta','Unban account');
 const temporary=action==='state'&&targetState==='TemporarilyBanned';
 const banning=action==='state'&&(targetState==='Banned'||targetState==='TemporarilyBanned');
 const durations=[[1,t('1 hora','1 hour')],[6,t('6 horas','6 hours')],[24,t('1 día','1 day')],[72,t('3 días','3 days')],[168,t('7 días','7 days')],[720,t('30 días','30 days')]];
 const states=action==='state'?{expectedState,targetState}:{};
 const requiresPassword=action==='create'||action==='password';
 const dialog=document.createElement('dialog');
 dialog.id='studio-account-review';
 dialog.className='studio-account-review';
 dialog.setAttribute('aria-labelledby','studio-account-title');
 const nameField=action==='create'?'<label>'+t('Nombre de cuenta','Account name')+'<input name="loginName" required minlength="3" maxlength="10" pattern="[A-Za-z0-9]{3,10}" autocapitalize="none" spellcheck="false" autocomplete="off"></label><small>'+t('De 3 a 10 letras o números.','Use 3–10 letters or numbers.')+'</small>':'<p><strong>'+esc(loginName)+'</strong>'+(serverId!=null?' · Server '+serverId:'')+(characterName?' · '+esc(characterName):'')+'</p>'
  +(temporary?'<label>'+t('Duración','Duration')+'<select name="banHours">'+durations.map(([hours,label])=>'<option value="'+hours+'"'+(hours===24?' selected':'')+'>'+label+'</option>').join('')+'</select></label><small>'+t('Al vencer, Studio reactiva la cuenta solo y lo deja en Audit History.','When it ends, Studio unbans the account by itself and records it in Audit History.')+'</small>':'')
  +(banning?'<label>'+t('Motivo (opcional)','Reason (optional)')+'<input name="reason" maxlength="120" autocomplete="off" placeholder="'+t('Por ejemplo: uso de hacks en Devias','For example: hacking in Devias')+'"></label><small>'+t('Studio lo guarda y lo muestra en la ficha de la cuenta.','Studio keeps it and shows it on the account card.')+'</small>':'');
 dialog.innerHTML='<form><header><h2 id="studio-account-title">'+labels[action]+'</h2><button type="button" class="button ghost" data-close aria-label="'+t('Cerrar','Close')+'">×</button></header>'
  +'<div data-target>'+nameField+'</div><div data-confirm hidden></div><p class="small" role="status" data-status></p>'
  +'<p class="small" data-original hidden><a href="'+originalAdmin+'/login" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cancelar','Cancel')+'</button><button type="submit" class="button primary">'+t('Revisar','Review')+'</button></footer></form>';
 const form=dialog.querySelector('form'),status=dialog.querySelector('[data-status]'),confirm=dialog.querySelector('[data-confirm]'),target=dialog.querySelector('[data-target]'),submit=form.querySelector('[type=submit]'),original=dialog.querySelector('[data-original]');
 const opener=document.activeElement;
 const operationId=crypto.randomUUID();
 let review=null,busy=false,reason='';
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{if(!busy)dialog.close();}));
 function showReview(){
  target.hidden=true;
  confirm.hidden=false;
  const description=action==='stopOffline'
   ?t('OpenMU guardará el progreso y detendrá esta sesión.','OpenMU will save progress and stop this session.')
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
  confirm.innerHTML='<strong>'+esc(review.loginName)+'</strong>'+(review.serverId!=null?' · Server '+review.serverId:'')+(review.characterName?' · '+esc(review.characterName):'')+'<p class="small muted">'+description+'</p>'
   +(action==='state'?'<p>'+esc(stateLabel(review.beforeState))+' → '+esc(stateLabel(review.afterState))+'</p>':'')
   +(reason?'<p class="small">'+t('Motivo: ','Reason: ')+esc(reason)+'</p>':'')
   +(!requiresPassword?'':'<label>'+t('Contraseña nueva','New password')+'<input name="password" type="password" minlength="3" maxlength="10" autocomplete="new-password" required></label><small>'+t('De 3 a 10 caracteres ASCII imprimibles.','Use 3–10 printable ASCII characters.')+'</small>');
  submit.textContent=labels[action];
  confirm.querySelector('input')?.focus();
 }
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||submit.disabled)return;
  const committing=review!==null;
  let payload;
  if(committing){
   if(Date.parse(review.expiresAt)<=Date.now()){status.textContent=t('La revisión venció. Cierra y vuelve a abrir el formulario.','Review expired. Close and reopen the form.');submit.disabled=true;return;}
   payload={action,loginName:review.loginName,accountId:review.accountId,serverId:review.serverId,apply:true,confirmationToken:review.confirmationToken,operationId,...(generation?{generation}: {}),...states,...(temporary?{banHours:review.banHours}:{}),...(reason?{reason}:{})};
   if(requiresPassword){
    const field=form.elements.namedItem('password');
    if(!/^[\x20-\x7e]{3,10}$/.test(field.value)){status.textContent=t('Introduce una contraseña de 3 a 10 caracteres ASCII imprimibles.','Enter 3–10 printable ASCII characters.');return;}
    payload.password=field.value;
    field.value='';
   }
  }else{
   payload={action,loginName:loginName??String(form.elements.namedItem('loginName')?.value??''),accountId:accountId??null,serverId:serverId??null,apply:false,operationId,...(generation?{generation}: {}),...states,...(temporary?{banHours:Number(form.elements.namedItem('banHours').value)}:{})};
   reason=banning?String(form.elements.namedItem('reason')?.value??'').replace(/\s+/g,' ').trim().slice(0,120):'';
   if(reason)payload.reason=reason;
  }
  busy=true;submit.disabled=true;status.textContent='';
  try{
   const result=await api('studio-accounts/change',payload);
   if(committing){busy=false;dialog.close();await onSaved(result);return;}
   review=result;
   if(form.elements.namedItem('loginName'))form.elements.namedItem('loginName').disabled=true;
   showReview();
  }catch(error){
   status.textContent=error.message;
   original.hidden=error.status!==428;
   if(error.status===409||error.status===503||committing){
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
       :exactSuccess?t('OpenMU confirma que la operación se aplicó.','OpenMU confirms the operation succeeded.')
       :t('No hay una operación pendiente. Actualiza antes de revisar otra.','There is no pending operation. Refresh before reviewing another.');
      if(!result.pending) {
       recovery.remove();
       if(action==='state'&&exactSuccess){
        dialog.close();
        await onSaved({loginName,accountId,afterState:targetState});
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
