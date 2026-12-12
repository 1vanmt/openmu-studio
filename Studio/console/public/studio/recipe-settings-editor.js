import {recipeSettingsCommand,verifyRecipeSettingsChange} from './recipe-settings-model.js';
import {escapeHistory as escape} from './history-model.js';

const path='studio-definitions/recipe';
async function api(route,body){
 const response=await fetch('/api/'+route,{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 if(!response.ok){const result=await response.json().catch(()=>null);throw Object.assign(Error(result?.error??'OpenMU'),{status:response.status});}
 return response.json();
}

export function openRecipeEditor({document,configurationId,detail,editor,initial,t,onSaved}){
 if(document.getElementById('studio-recipe-editor'))return;
 const dialog=document.createElement('dialog'),opener=document.activeElement;
 dialog.id='studio-recipe-editor';dialog.className='studio-account-review definitions-recipe-editor';
 dialog.setAttribute('aria-labelledby','studio-recipe-edit-title');
 dialog.innerHTML='<h2 id="studio-recipe-edit-title">'+t('Editar Recipe','Edit Recipe')+'</h2><p><strong>'+escape(detail.name)
  +'</strong> · '+escape(detail.owner.name)+'</p><form method="dialog"><fieldset>'
  +'<label>'+t('Zen base','Base Zen')+'<input name="money" type="number" min="0" max="'+editor.maximumMoney+'" step="1" required value="'+initial.money+'"></label>'
  +'<label>'+t('Probabilidad base (%)','Base chance (%)')+'<input name="successPercent" type="number" min="0" max="'+editor.maximumSuccessPercent+'" step="1" required value="'+initial.successPercent+'"></label>'
  +'</fieldset><p class="muted">'+t('El bono del personaje y el impuesto de Castle Siege pueden cambiar los valores finales. Reinicia el servidor para asegurar que el juego use los valores guardados.',
    'The character bonus and Castle Siege tax can change the final values. Restart the server to ensure the game uses the saved values.')
  +'</p><div data-recipe-review></div><p role="status" data-status></p><footer><button type="button" class="button" data-recipe-close>'
  +t('Cerrar','Close')+'</button><button class="button primary">'+t('Revisar cambios','Review changes')+'</button></footer></form>';
 const form=dialog.querySelector('form'),submit=form.querySelector('button.primary');
 const status=form.querySelector('[data-status]'),reviewPanel=form.querySelector('[data-recipe-review]');
 const operationId=globalThis.crypto.randomUUID();
 const scope={configurationId,npcId:detail.owner.id,recipeId:detail.id,operationId,fingerprint:editor.state.fingerprint};
 let busy=false,closed=false,pending=false,command=null,preview=null;
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 form.querySelector('[data-recipe-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 const saved=()=>{dialog.close();void onSaved(preview.change);};
 const closeReview=message=>{closed=true;status.textContent=message;};
 const exact=(a,b)=>a.fingerprint===b.fingerprint&&a.money===b.money&&a.successPercent===b.successPercent;
 const amount=(money,percent)=>escape(new Intl.NumberFormat(t('es-PE','en-US')).format(money))+' Zen · '+percent+'%';
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(busy||closed)return;
  busy=true;submit.disabled=true;status.textContent='';
  try{
   if(pending){
    const outcome=await api('studio-accounts/status',{});
    if(outcome.operationId===operationId&&outcome.outcome==='Succeeded'&&!outcome.pending){saved();return;}
    if(!outcome.pending){closeReview(t('Cierra y consulta la Recipe guardada.','Close and read the saved Recipe.'));return;}
    status.textContent=t('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the result yet.');return;
   }
   if(preview){
    if(!(Date.parse(preview.expiresAt)>Date.now())){closeReview(t('La revisión venció. Cierra y vuelve a prepararla.','The review expired. Close and prepare it again.'));return;}
    const approved={...command,apply:true,confirmationToken:preview.confirmationToken};
    const result=verifyRecipeSettingsChange(await api(path,approved),approved);
    if(!exact(result.change.before,preview.change.before)||!exact(result.change.after,preview.change.after))throw Error();
    saved();return;
   }
   const fields=new FormData(form);
   command=recipeSettingsCommand({...scope,money:Number(fields.get('money')),successPercent:Number(fields.get('successPercent')),apply:false});
   if(command.money===editor.state.money&&command.successPercent===editor.state.successPercent){
    status.textContent=t('Cambia el Zen base o la probabilidad base.','Change the base Zen or base chance.');return;
   }
   const result=verifyRecipeSettingsChange(await api(path,command),command);
   if(!exact(result.change.before,editor.state)){closeReview(t('La Recipe guardada cambió. Cierra y actualiza.','The saved Recipe changed. Close and refresh.'));return;}
   preview=result;
   form.querySelector('fieldset').disabled=true;
   reviewPanel.innerHTML='<dl class="definitions-facts"><div><dt>'+t('Guardado','Saved')+'</dt><dd>'+amount(result.change.before.money,result.change.before.successPercent)
    +'</dd></div><div><dt>'+t('Propuesto','Proposed')+'</dt><dd>'+amount(result.change.after.money,result.change.after.successPercent)+'</dd></div></dl>';
   submit.textContent=t('Guardar Recipe','Save Recipe');
  }catch(error){
   if(!preview){
    // OpenMU's refusal reason (a short English sentence) travels after this marker.
    const reason=[400,409].includes(error.status)&&typeof error.message==='string'?error.message.split('Motivo de OpenMU: ')[1]:undefined;
    status.textContent=t('No se pudo preparar la revisión. Consulta los valores guardados.','The review could not be prepared. Read the saved values.')+(reason?' '+t('Motivo de OpenMU: ','OpenMU reason: ')+reason:'');return;
   }
   if(error.status===503||!error.status){
    pending=true;
    status.textContent=t('Comprueba el resultado antes de repetir. ID en Auditoría ','Check the outcome before retrying. Audit ID ')+operationId;
    submit.textContent=t('Comprobar resultado','Check outcome');
   }else closeReview(t('OpenMU rechazó la revisión. Cierra y vuelve a consultar.','OpenMU rejected the review. Close and read again.'));
  }finally{
   busy=false;submit.disabled=closed;
   if(!closed&&preview&&dialog.open)submit.focus();
  }
 });
 document.body.append(dialog);dialog.showModal();
}
