import {guildMembershipCommand,verifyGuildMembershipChange} from './guild-membership-model.js';

async function request(path,body){
 const response=await fetch('/api/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Object.assign(Error('OpenMU'),{status:response.status});
 return response.json();
}

/** Describes a membership change in both languages. */
export function membershipCaption(kind,roster,member,t){
 if(kind==='Kick')return [t('Expulsar a ','Kick ')+member.name,t('El personaje deja la Guild. Si está conectado, OpenMU no permite el cambio.','The character leaves the Guild. OpenMU refuses the change while it is online.')];
 if(kind==='Disband')return [t('Disolver la Guild ','Disband the Guild ')+roster.guildName,
  t('Se borran la Guild y sus '+roster.members.length+' membresías. Sale de su alianza (si es la Guild líder, la alianza se disuelve) y termina su rivalidad.',
   'The Guild and its '+roster.members.length+' memberships are deleted. It leaves its alliance (a lead Guild disbands the alliance) and ends its rivalry.')];
 if(kind==='LeaveAlliance')return [roster.allianceMaster?.id===roster.guildId?t('Disolver la alianza','Disband the alliance'):t('Salir de la alianza','Leave the alliance'),
  roster.allianceMaster?.id===roster.guildId
   ?t('Es la Guild líder: todas las Guilds quedan sin alianza, como en el juego.','It is the lead Guild: every Guild leaves the alliance, like in the game.')
   :t('La Guild deja la alianza de '+roster.allianceMaster?.name+'. Una alianza con menos de dos Guilds se disuelve.','The Guild leaves the alliance of '+roster.allianceMaster?.name+'. An alliance of fewer than two Guilds is dissolved.')];
 return [t('Terminar rivalidad','End rivalry'),t('La rivalidad termina en ambas direcciones.','The rivalry ends in both directions.')];
}

export function openGuildMembershipEditor({document,roster,kind,member=null,t,onSaved}){
 if(document.getElementById('studio-guild-membership-editor'))return;
 const opener=document.activeElement,dialog=document.createElement('dialog');
 const operationId=globalThis.crypto.randomUUID();
 const [title,detail]=membershipCaption(kind,roster,member,t);
 dialog.id='studio-guild-membership-editor';dialog.className='studio-account-review community-notice-editor';
 dialog.setAttribute('aria-labelledby','guild-membership-title');
 dialog.innerHTML='<h2 id="guild-membership-title"></h2><p data-membership-detail></p><form method="dialog">'
  +(kind==='Disband'?'<label for="guild-membership-name">'+t('Escribe el nombre exacto de la Guild para confirmar','Type the exact Guild name to confirm')
   +'</label><input id="guild-membership-name" maxlength="8" autocomplete="off" spellcheck="false">':'')
  +'<p role="status" aria-live="polite" data-membership-status></p><footer><button type="button" class="button" data-membership-close>'
  +t('Cerrar','Close')+'</button><button class="button primary">'+t('Revisar cambio','Review change')+'</button></footer></form>';
 dialog.querySelector('#guild-membership-title').textContent=title;
 dialog.querySelector('[data-membership-detail]').textContent=detail;
 const form=dialog.querySelector('form'),submit=form.querySelector('button.primary'),close=form.querySelector('[data-membership-close]');
 const status=form.querySelector('[data-membership-status]'),nameInput=form.querySelector('#guild-membership-name');
 let busy=false,pending=false,preview=null,command=null,stopped=false;
 const stop=message=>{stopped=true;command=null;submit.disabled=true;status.textContent=message;};
 const saved=()=>{dialog.close();void onSaved({guildId:roster.guildId,kind});};
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 close.addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy)return;
  busy=true;submit.disabled=true;close.disabled=true;status.textContent='';
  try{
   if(pending){
    const outcome=await request('studio-accounts/status',{});
    if(outcome.operationId===operationId&&outcome.outcome==='Succeeded'&&!outcome.pending){saved();return;}
    if(!outcome.pending){stop(t('Cierra y actualiza la ficha de Guild.','Close and refresh the Guild profile.'));return;}
    status.textContent=t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome.');return;
   }
   if(preview){
    if(Date.parse(preview.expiresAt)<=Date.now()){stop(t('La revisión venció. Cierra y vuelve a prepararla.','The review expired. Close and prepare it again.'));return;}
    const approval=guildMembershipCommand({...command,apply:true,confirmationToken:preview.confirmationToken});
    verifyGuildMembershipChange(await request('studio-community/membership',approval),approval);
    saved();return;
   }
   if(kind==='Disband'&&nameInput.value!==roster.guildName){
    status.textContent=t('El nombre no coincide exactamente.','The name does not match exactly.');return;
   }
   command=guildMembershipCommand({guildId:roster.guildId,kind,operationId,fingerprint:roster.fingerprint,apply:false,
    ...(kind==='Kick'?{characterId:member.characterId}:{}),...(kind==='Disband'?{confirmName:nameInput.value}:{})});
   preview=verifyGuildMembershipChange(await request('studio-community/membership',command),command);
   if(nameInput)nameInput.disabled=true;
   status.textContent=t('Revisión lista. Guarda para aplicar el cambio; no se puede deshacer desde Studio.','Review ready. Save to apply the change; Studio cannot undo it.');
   submit.textContent=kind==='Disband'?t('Disolver Guild','Disband Guild'):t('Guardar cambio','Save change');
  }catch(error){
   if(!preview){
    stop(error.status===409
     ?t('La Guild, sus miembros conectados o sus relaciones cambiaron. Cierra y actualiza la ficha.','The Guild, its online members or its relationships changed. Close and refresh the profile.')
     :t('No se pudo preparar la revisión. Actualiza la ficha de Guild.','The review could not be prepared. Refresh the Guild profile.'));
    return;
   }
   if(error.status===503||!error.status||pending){
    pending=true;
    status.textContent=t('Comprueba el resultado antes de repetir. ID en Auditoría ','Check the result before retrying. Audit ID ')+operationId;
    submit.textContent=t('Comprobar resultado','Check outcome');
   }else stop(t('OpenMU rechazó el cambio. Cierra y actualiza la ficha.','OpenMU rejected the change. Close and refresh the profile.'));
  }finally{
   busy=false;close.disabled=false;submit.disabled=stopped;
  }
 });
 document.body.append(dialog);dialog.showModal();(nameInput??close).focus();
}
