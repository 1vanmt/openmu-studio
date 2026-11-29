import {checkGuildRankEditor,guildRankCommand,sameGuildRank,verifyGuildRankChange} from './guild-rank-model.js';

const reasons={
 membership:['No se pudo verificar la membresía y su cuenta.','The membership and its account could not be verified.'],
 online:['Desconecta esta cuenta del juego y vuelve a abrir el editor.','Sign this account out of the game and reopen the editor.'],
 guildLoaded:['El servidor conserva esta Guild cargada. Cierra las sesiones de sus miembros y vuelve a consultar. Las Guilds de una alianza pueden seguir cargadas.','The server still holds this Guild in memory. Sign out its members and refresh. Allied Guilds may stay loaded.'],
 rank:['Este cargo se gestiona dentro del juego.','Manage this role in the game.'],
 limits:['La Guild no tiene otro cargo disponible para este miembro. Revisa sus Assistant Master y Battle Masters.','The Guild has no available role for this member. Check its Assistant Master and Battle Masters.'],
};
async function request(path,{body,signal}={}){
 const response=await fetch('/api/'+path,{method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal,
  ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Object.assign(Error('OpenMU'),{status:response.status});
 return response.json();
}

export function openGuildRankEditor({document,guild,member,t,onSaved}){
 if(document.getElementById('studio-guild-rank-editor'))return;
 const opener=document.activeElement,dialog=document.createElement('dialog'),controller=new AbortController();
 const role=rank=>({NormalMember:t('Miembro','Member'),AssistantMaster:'Assistant Master',BattleMaster:'Battle Master'})[rank];
 const operationId=globalThis.crypto.randomUUID();
 dialog.id='studio-guild-rank-editor';dialog.className='studio-account-review community-notice-editor';
 dialog.setAttribute('aria-labelledby','guild-rank-editor-title');
 dialog.innerHTML='<h2 id="guild-rank-editor-title">'+t('Cambiar cargo de Guild','Change Guild role')
  +'</h2><p data-rank-character></p><form method="dialog"><div hidden data-rank-comparison><dl class="community-notice-diff">'
  +'<div><dt>'+t('Cargo actual','Current role')+'</dt><dd data-rank-before></dd></div>'
  +'<div><dt><label for="guild-rank-choice">'+t('Cargo nuevo','New role')+'</label></dt><dd><select id="guild-rank-choice" disabled></select></dd></div>'
  +'</dl></div><p role="status" aria-live="polite" data-rank-status></p><footer><button type="button" class="button" data-rank-close>'
  +t('Cerrar','Close')+'</button><button class="button primary" disabled>'+t('Revisar cambio','Review change')+'</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('button.primary');
 const status=form.querySelector('[data-rank-status]'),comparison=form.querySelector('[data-rank-comparison]');
 const close=form.querySelector('[data-rank-close]');
 const picker=form.querySelector('#guild-rank-choice');
 dialog.querySelector('[data-rank-character]').textContent=member.name+' · '+guild.name;
 let busy=false,pending=false,command=null,preview=null,initial=null;
 function stop(message){command=null;picker.disabled=true;submit.disabled=true;status.textContent=message;}
 function saved(){dialog.close();void onSaved(preview.change.after);}
 function selectRank(){
  const rank=picker.value;
  command=initial?.destinations.includes(rank)?guildRankCommand({guildId:guild.id,characterId:member.id,operationId,
   fingerprint:initial.fingerprint,rank,apply:false}):null;
  submit.disabled=!command;
 }
 picker.addEventListener('change',()=>{if(!busy&&!preview&&!picker.disabled)selectRank();});
 dialog.addEventListener('close',()=>{controller.abort();dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 close.addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||!command)return;
  busy=true;submit.disabled=true;close.disabled=true;picker.disabled=true;status.textContent='';
  try{
   if(pending){
    const outcome=await request('studio-accounts/status',{body:{}});
    if(outcome.operationId===operationId&&outcome.outcome==='Succeeded'&&!outcome.pending){saved();return;}
    if(!outcome.pending){stop(t('Cierra y consulta el cargo guardado.','Close and check the saved role.'));return;}
    status.textContent=t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome.');return;
   }
   if(preview){
    if(Date.parse(preview.expiresAt)<=Date.now()){stop(t('La revisión venció. Cierra y vuelve a prepararla.','The review expired. Close and prepare it again.'));return;}
    const approval=guildRankCommand({...command,apply:true,confirmationToken:preview.confirmationToken});
    const result=verifyGuildRankChange(await request('studio-community/rank',{body:approval}),approval);
    if(!sameGuildRank(result.change.before,preview.change.before)||!sameGuildRank(result.change.after,preview.change.after))throw Error();
    saved();return;
   }
   const result=verifyGuildRankChange(await request('studio-community/rank',{body:command}),command);
   if(!sameGuildRank(result.change.before,initial.state)){stop(t('El cargo guardado cambió. Cierra y actualiza la ficha.','The saved role changed. Close and refresh the profile.'));return;}
   preview=result;
   status.textContent=t('El personaje verá el cargo nuevo al volver a entrar.','The character will see the new role on the next login.');
   submit.textContent=t('Guardar cargo','Save role');
  }catch(error){
   if(!preview){stop(t('No se pudo preparar la revisión. Actualiza la ficha de Guild.','The review could not be prepared. Refresh the Guild profile.'));return;}
   if(error.status===503||!error.status||pending){
    pending=true;
    status.textContent=t('Comprueba el resultado antes de repetir. ID en Auditoría ','Check the result before retrying. Audit ID ')+operationId;
    submit.textContent=t('Comprobar resultado','Check outcome');
   }else stop(t('OpenMU rechazó la revisión. Cierra y actualiza la ficha.','OpenMU rejected the review. Close and refresh the profile.'));
  }finally{
   busy=false;submit.disabled=!command;close.disabled=false;
   if(command&&preview&&dialog.open)submit.focus();
  }
 });
 document.body.append(dialog);dialog.showModal();close.focus();
 status.textContent=t('Comprobando el cargo y la sesión…','Checking the role and session…');
 void load();

 async function load(){
  try{
   const query=new URLSearchParams({guildId:guild.id,characterId:member.id});
   initial=checkGuildRankEditor(await request('studio-community/rank?'+query,{signal:controller.signal}),guild,member);
   if(initial.unavailable){stop(t(...reasons[initial.unavailable]));return;}
   comparison.querySelector('[data-rank-before]').textContent=role(initial.state.rank);
   const options=initial.destinations.length>1?[['',t('Elige un cargo','Choose role')]]:[];
   for(const rank of initial.destinations)options.push([rank,role(rank)]);
   for(const [value,label] of options){
    const option=document.createElement('option');option.value=value;option.textContent=label;picker.append(option);
   }
   comparison.hidden=false;status.textContent='';picker.disabled=false;selectRank();
  }catch(error){
   if(controller.signal.aborted)return;
   stop(error.status===428||error.status===403
    ?t('Inicia sesión como Administrator en OpenMU y vuelve a abrir el editor.','Sign in to OpenMU as an Administrator and reopen the editor.')
    :t('No se pudo verificar el cargo. Actualiza la ficha de Guild.','The role could not be verified. Refresh the Guild profile.'));
  }
 }
}
