import {checkGuildNoticeEditor,guildNoticeCommand,sameGuildNotice,verifyGuildNoticeChange} from './guild-notice-model.js';
import {escapeHistory as escape} from './history-model.js';

async function post(path,body){
 const response=await fetch('/api/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok)throw Object.assign(Error('OpenMU'),{status:response.status});
 return response.json();
}

export function openGuildNoticeEditor({document,guild,t,onSaved}){
 if(document.getElementById('studio-guild-notice-editor'))return;
 const {state,maximumLength}=checkGuildNoticeEditor(guild.noticeEditor,guild);
 const opener=document.activeElement,dialog=document.createElement('dialog');
 dialog.id='studio-guild-notice-editor';dialog.className='studio-account-review community-notice-editor';
 dialog.setAttribute('aria-labelledby','guild-notice-editor-title');
 dialog.innerHTML='<h2 id="guild-notice-editor-title">'+t('Editar aviso de Guild','Edit guild notice')+'</h2><p><strong>'+escape(state.name)
  +'</strong></p><form method="dialog"><fieldset><label for="studio-guild-notice-text">'+t('Aviso de la ficha','Profile notice')
  +'</label><textarea id="studio-guild-notice-text" name="notice" rows="3" maxlength="'+maximumLength+'" aria-describedby="guild-notice-hint">'
  +escape(state.notice??'')+'</textarea><p id="guild-notice-hint" class="muted">'
  +t('Usa una línea de hasta 160 caracteres. Deja el campo vacío para quitar el aviso.','Use one line of up to 160 characters. Clear the field to remove the notice.')
  +'</p></fieldset><div data-guild-notice-review></div><p role="status" data-guild-status></p><footer><button type="button" class="button" data-guild-close>'
  +t('Cerrar','Close')+'</button><button class="button primary">'+t('Revisar cambio','Review change')+'</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('button.primary');
 const status=form.querySelector('[data-guild-status]'),review=form.querySelector('[data-guild-notice-review]');
 const operationId=globalThis.crypto.randomUUID();
 const scope={guildId:state.guildId,operationId,fingerprint:state.fingerprint};
 const saved=()=>{dialog.close();void onSaved(preview.change.after);};
 const show=value=>escape(value??t('Sin aviso','No notice'));
 let busy=false,closed=false,pending=false,command=null,preview=null;
 function stopReview(message){closed=true;status.textContent=message;}
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 form.querySelector('[data-guild-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||closed)return;
  busy=true;submit.disabled=true;status.textContent='';
  try{
   if(pending){
    const outcome=await post('studio-accounts/status',{});
    if(outcome.operationId===operationId&&outcome.outcome==='Succeeded'&&!outcome.pending){saved();return;}
    if(!outcome.pending){stopReview(t('Cierra y consulta el aviso guardado.','Close and read the saved notice.'));return;}
    status.textContent=t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome.');return;
   }
   if(preview){
    if(Date.parse(preview.expiresAt)<=Date.now()){stopReview(t('La revisión venció. Cierra y vuelve a prepararla.','The review expired. Close and prepare it again.'));return;}
    const approval=guildNoticeCommand({...command,apply:true,confirmationToken:preview.confirmationToken});
    const result=verifyGuildNoticeChange(await post('studio-community/notice',approval),approval);
    if(!sameGuildNotice(result.change.before,preview.change.before)||!sameGuildNotice(result.change.after,preview.change.after))throw Error();
    saved();return;
   }
   const value=String(new FormData(form).get('notice'));
   try{command=guildNoticeCommand({...scope,notice:value.trim()===''?null:value,apply:false});}
   catch{status.textContent=t('Escribe un aviso de una línea y hasta 160 caracteres.','Enter a one-line notice up to 160 characters.');return;}
   if(command.notice===state.notice){
    status.textContent=t('Cambia el aviso antes de preparar la revisión.','Change the notice before reviewing it.');return;
   }
   const result=verifyGuildNoticeChange(await post('studio-community/notice',command),command);
   if(!sameGuildNotice(result.change.before,state)){stopReview(t('El aviso guardado cambió. Cierra y actualiza.','The saved notice changed. Close and refresh.'));return;}
   preview=result;
   form.querySelector('fieldset').disabled=true;
   review.innerHTML='<dl class="community-notice-diff"><div><dt>'+t('Guardado','Saved')+'</dt><dd>'+show(result.change.before.notice)
    +'</dd></div><div><dt>'+t('Propuesto','Proposed')+'</dt><dd>'+show(result.change.after.notice)+'</dd></div></dl>';
   submit.textContent=t('Guardar aviso','Save notice');
  }catch(error){
   if(!preview){status.textContent=t('No se pudo preparar la revisión. Actualiza la ficha de Guild.','The review could not be prepared. Refresh the Guild profile.');return;}
   if(error.status===503||!error.status){
    pending=true;
    status.textContent=t('Comprueba el resultado antes de repetir. ID en Auditoría ','Check the result before retrying. Audit ID ')+operationId;
    submit.textContent=t('Comprobar resultado','Check outcome');
   }else stopReview(t('OpenMU rechazó la revisión. Cierra y vuelve a consultar.','OpenMU rejected the review. Close and refresh.'));
  }finally{
   busy=false;submit.disabled=closed;
   if(!closed&&preview&&dialog.open)submit.focus();
  }
 });
 document.body.append(dialog);dialog.showModal();
}
