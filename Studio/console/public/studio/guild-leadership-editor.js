import {checkGuildLeadershipEditor,guildLeadershipCommand,sameGuildLeadership,verifyGuildLeadershipChange} from './guild-leadership-model.js';

const reasons={
 guildLoaded:['Esta Guild sigue cargada. Cierra las sesiones de sus miembros y actualiza. Las Guilds de una alianza pueden seguir cargadas.','This Guild is still loaded. Sign out its members and refresh. Allied Guilds can stay loaded.'],
 online:['Cierra la sesión de las dos cuentas en el juego y vuelve a abrir la transferencia.','Sign both accounts out of the game and reopen the transfer.'],
 level:['El sucesor necesita Level 100 o más.','The successor needs Level 100 or higher.'],
 limits:['Revisa los cargos y los límites de Assistant Master y Battle Master de la Guild.','Check the Guild roles and the Assistant Master and Battle Master limits.'],
};

export async function guildLeadershipRequest(fetcher,path,{body,signal}={}){
 const response=await fetcher('/api/'+path,{
  method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal,
  ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),
 });
 if(!response.ok)throw Object.assign(Error('OpenMU'),{status:response.status});
 return response.json();
}

export function openGuildLeadershipEditor({document,guild,successor,fetcher=fetch,t,onSaved}){
 if(document.getElementById('studio-guild-leadership-editor'))return;
 const opener=document.activeElement,dialog=document.createElement('dialog'),controller=new AbortController();
 const operationId=globalThis.crypto.randomUUID();
 const role=rank=>({
  NormalMember:t('Miembro','Member'),GuildMaster:'Guild Master',AssistantMaster:'Assistant Master',BattleMaster:'Battle Master',
 })[rank];
 const request=(path,options)=>guildLeadershipRequest(fetcher,path,options);
 dialog.id='studio-guild-leadership-editor';
 dialog.className='studio-account-review community-notice-editor';
 dialog.setAttribute('aria-labelledby','guild-leadership-title');
 dialog.innerHTML='<h2 id="guild-leadership-title">'+t('Transferir Guild Master','Transfer Guild Master')
  +'</h2><p data-leadership-guild></p><form method="dialog">'
  +'<div hidden data-leadership-comparison><table class="community-table community-leadership-table"><thead><tr><th scope="col">'
  +t('Personaje','Character')+'</th><th scope="col">'+t('Cargo actual','Current role')+'</th><th scope="col">'+t('Nuevo cargo','New role')
  +'</th></tr></thead><tbody><tr><th scope="row" data-leadership-name></th><td data-leadership-before></td><td data-leadership-after></td></tr>'
  +'<tr><th scope="row" data-leadership-name></th><td data-leadership-before></td><td data-leadership-after></td></tr></tbody></table></div>'
  +'<p role="status" aria-live="polite" data-leadership-status></p>'
  +'<footer><button type="button" class="button" data-leadership-close>'+t('Cerrar','Close')
  +'</button><button class="button primary" disabled>'+t('Confirmar transferencia','Confirm transfer')+'</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('button.primary'),close=form.querySelector('[data-leadership-close]');
 const status=form.querySelector('[data-leadership-status]'),comparison=form.querySelector('[data-leadership-comparison]');
 dialog.querySelector('[data-leadership-guild]').textContent=guild.name;
 let busy=false,pending=false,command=null,preview=null;

 function stop(message){
  command=null;submit.disabled=true;status.textContent=message;
 }
 function saved(){
  dialog.close();
  void onSaved(preview.change.after);
 }
 function showComparison({before,after}){
  const rows=comparison.querySelectorAll('tbody tr');
  for(const [index,key] of ['formerMaster','successor'].entries()){
   rows[index].querySelector('[data-leadership-name]').textContent=before[key].characterName;
   rows[index].querySelector('[data-leadership-before]').textContent=role(before[key].rank);
   rows[index].querySelector('[data-leadership-after]').textContent=role(after[key].rank);
  }
  comparison.hidden=false;
 }
 dialog.addEventListener('close',()=>{controller.abort();dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 close.addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!command||!preview)return;
  busy=true;submit.disabled=true;close.disabled=true;status.textContent='';
  try{
   if(pending){
    const outcome=await request('studio-accounts/status',{body:{}});
    if(outcome.operationId===operationId&&outcome.outcome==='Succeeded'&&!outcome.pending){saved();return;}
    if(!outcome.pending){
     stop(t('Actualiza la ficha para comprobar los dos cargos guardados. ID en Auditoría ','Refresh the profile to check both saved roles. Audit ID ')+operationId);
     return;
    }
    status.textContent=t('OpenMU sigue comprobando el resultado. ID en Auditoría ','OpenMU is still checking the outcome. Audit ID ')+operationId;
    return;
   }
   if(Date.parse(preview.expiresAt)<=Date.now()){
    stop(t('La revisión venció. Cierra y vuelve a abrir la transferencia.','The review expired. Close and reopen the transfer.'));
    return;
   }
   const approval=guildLeadershipCommand({...command,apply:true,confirmationToken:preview.confirmationToken});
   const result=verifyGuildLeadershipChange(await request('studio-community/leadership',{body:approval}),approval);
   if(!sameGuildLeadership(result.change.before,preview.change.before)||!sameGuildLeadership(result.change.after,preview.change.after))throw Error();
   saved();
  }catch(error){
   if(error.status===503||!error.status||pending){
    pending=true;
    status.textContent=t('Resultado por comprobar. ID en Auditoría ','Outcome needs checking. Audit ID ')+operationId;
    submit.textContent=t('Comprobar resultado','Check outcome');
   }else{
    stop(t('OpenMU rechazó la transferencia. Cierra y actualiza la ficha de Guild.','OpenMU rejected the transfer. Close and refresh the Guild profile.'));
   }
  }finally{
   busy=false;submit.disabled=!command;close.disabled=false;
   if(dialog.open)(command?submit:close).focus({preventScroll:true});
  }
 });
 document.body.append(dialog);dialog.showModal();close.focus();
 status.textContent=t('Comprobando los cargos y las sesiones…','Checking roles and sessions…');
 void prepare();

 async function prepare(){
  try{
   const query=new URLSearchParams({guildId:guild.id,successorId:successor.id});
   const initial=checkGuildLeadershipEditor(await request('studio-community/leadership?'+query,{signal:controller.signal}),guild,successor);
   if(initial.unavailable){stop(t(...reasons[initial.unavailable]));return;}
   const review=guildLeadershipCommand({guildId:guild.id,successorId:successor.id,operationId,fingerprint:initial.fingerprint,apply:false});
   const result=verifyGuildLeadershipChange(await request('studio-community/leadership',{body:review,signal:controller.signal}),review);
   if(controller.signal.aborted)return;
   if(!sameGuildLeadership(result.change.before,initial.state)){
    stop(t('Los cargos guardados cambiaron. Cierra y actualiza la ficha.','The saved roles changed. Close and refresh the profile.'));
    return;
   }
   command=review;preview=result;showComparison(result.change);submit.disabled=false;
   status.textContent=t('El Guild Master actual quedará como miembro. Ambos verán el cambio al volver a entrar.','The current Guild Master will become a member. Both will see the change at their next login.');
  }catch(error){
   if(controller.signal.aborted)return;
   stop(error.status===428||error.status===403
    ?t('Inicia sesión como Administrator en OpenMU y vuelve a abrir la transferencia.','Sign in to OpenMU as an Administrator and reopen the transfer.')
    :t('No se pudo preparar la transferencia. Actualiza la ficha de Guild.','The transfer could not be prepared. Refresh the Guild profile.'));
  }
 }
}
