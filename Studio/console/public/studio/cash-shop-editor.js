import {escapeHistory as esc} from './history-model.js';

const endpoint='/api/studio-cash-shop/edit';
const signIn=(original,t)=>'<a class="plain-link" href="'+original+'/login?returnUrl=cash-shop-catalog" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a>';

async function cashRequest(path,body){
 const response=await fetch(path,body===undefined?{cache:'no-store'}:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',
 });
 if(!response.ok)throw Object.assign(new Error(),{status:response.status});
 return response.json();
}

export async function openCashShopEditor({target,t,coin,original,onSaved,opener}){
 if(document.querySelector('#cash-edit-dialog'))return;
 const dialog=document.createElement('dialog');
 dialog.id='cash-edit-dialog';
 dialog.className='studio-account-review cash-edit-dialog';
 dialog.setAttribute('aria-labelledby','cash-edit-title');
 dialog.innerHTML='<form><h2 id="cash-edit-title">'+t('Editar precio y venta','Edit price and availability')+'</h2>'
  +'<div data-cash-target></div><div data-cash-inputs hidden></div><div data-cash-review hidden></div>'
  +'<p class="cash-edit-note">'+t('OpenMU cobra el precio guardado y aplica la disponibilidad al reiniciar el servicio. El cliente usa su propio catálogo y puede seguir mostrando el precio o la disponibilidad anterior.',
   'OpenMU charges the saved price and applies availability after the service restarts. The game client uses its own catalog and may still show the old price or availability.')+'</p>'
  +'<p role="status" data-cash-message>'+t('Consultando la entrada guardada…','Loading the saved entry…')+'</p><p data-cash-login hidden>'+signIn(original,t)+'</p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cerrar','Close')+'</button>'
  +'<button class="button primary" type="submit" disabled>'+t('Revisar cambio','Review change')+'</button></footer></form>';
 const form=dialog.querySelector('form'),title=dialog.querySelector('[data-cash-target]');
 const inputs=dialog.querySelector('[data-cash-inputs]'),reviewed=dialog.querySelector('[data-cash-review]');
 const message=dialog.querySelector('[data-cash-message]'),login=dialog.querySelector('[data-cash-login]');
 const submit=form.querySelector('[type=submit]'),operationId=crypto.randomUUID();
 let state=null,review=null,command=null,busy=false,verify=false;
 const say=(es,en)=>message.textContent=t(es,en);
 function fail(error){
  login.hidden=error.status!==428;
  if(error.status===428)say('Inicia sesión como Administrator en OpenMU.','Sign in as an Administrator in OpenMU.');
  else if(error.status===409)say('La entrada cambió o la operación sigue pendiente. Vuelve a consultar antes de preparar otra revisión.','The entry changed or the operation is pending. Refresh before preparing another review.');
  else if(error.status===400)say('Revisa el precio o la disponibilidad. OpenMU debe poder entregar el Item.','Check the price or availability. OpenMU must be able to deliver the Item.');
  else say('OpenMU no confirmó el resultado. Comprueba Auditoría antes de repetir.','OpenMU did not confirm the outcome. Check Audit before repeating.');
 }
 function done(){
  dialog.close();
  void onSaved();
 }
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if(opener?.isConnected)opener.focus({preventScroll:true});
 });
 form.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!state||busy)return;
  login.hidden=true;
  message.textContent='';
  if(review&&!verify&&!(Date.parse(review.expiresAt)>Date.now())){
   say('La revisión venció. Cierra y vuelve a abrir la entrada.','The review expired. Close and reopen the entry.');
   submit.disabled=true;return;
  }
  const applying=Boolean(review)&&!verify;
  busy=true;submit.disabled=true;
  try{
   if(verify){
    const receipt=await cashRequest('/api/studio-accounts/status',{});
    if(receipt.operationId===operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){done();return;}
    if(receipt.pending)say('OpenMU aún no confirma el resultado.','OpenMU has not confirmed the outcome yet.');
    else say('Consulta la entrada y Auditoría antes de abrir otra revisión.','Inspect the saved entry and Audit before opening another review.');
    return;
   }
   if(applying){
    const result=await cashRequest(endpoint,{...command,apply:true,confirmationToken:review.confirmationToken});
    if(result.status!=='applied'||result.after?.fingerprint!==review.after.fingerprint)throw Error();
    done();return;
   }
   const fields=new FormData(form);
   const price=state.price===null?null:Number(fields.get('price')),isForSale=fields.get('forSale')==='on';
   if(price!==null&&(!fields.get('price')||!Number.isInteger(price)||price<0||price>2147483647)){
    say('Escribe un precio entero de cero o más.','Enter a whole price of zero or more.');return;
   }
   if(price===state.price&&isForSale===state.isForSale){
    say('Cambia algún valor para preparar la revisión.','Change a value to prepare the review.');return;
   }
   command={...target,operationId,fingerprint:state.fingerprint,price,isForSale,apply:false};
   const result=await cashRequest(endpoint,command);
   if(result.before.fingerprint!==state.fingerprint||result.after.price!==price||result.after.isForSale!==isForSale)throw Error();
   review=result;
   inputs.hidden=true;reviewed.hidden=false;
   const arrow=(before,after)=>esc(before)+' → '+esc(after);
   const sale=value=>value?t('En venta','On sale'):t('Fuera de venta','Off sale');
   reviewed.innerHTML='<dl class="history-review-values"><div><dt>'+t('Disponibilidad del paquete','Package availability')+'</dt><dd>'+arrow(sale(state.isForSale),sale(isForSale))+'</dd></div>'
    +(price===null?'':'<div><dt>'+t('Precio','Price')+' · '+coin(state.coinType)+'</dt><dd>'+arrow(state.price,price)+'</dd></div>')+'</dl>';
   submit.textContent=t('Guardar cambio','Save change');
  }catch(error){
   fail(error);
   if(applying){verify=true;submit.textContent=t('Comprobar resultado','Check outcome');}
  }finally{
   busy=false;
   submit.disabled=false;
   if(dialog.isConnected&&review)submit.focus({preventScroll:true});
  }
 });
 document.body.append(dialog);
 dialog.showModal();
 try{
  const query=new URLSearchParams({catalogId:target.catalogId,packageId:target.packageId,...(target.productId?{productId:target.productId}:{})});
  state=await cashRequest(endpoint+'?'+query);
  if(!dialog.isConnected)return;
  title.innerHTML='<p><strong>'+esc(state.name||'#'+state.packageSequence)+'</strong> · '+t('Paquete','Package')+' #'+state.packageSequence
   +(state.productId?' · '+t('Opción','Option')+' #'+state.priceSequence:'')+'</p>';
  inputs.innerHTML='<label><input type="checkbox" name="forSale"'+(state.isForSale?' checked':'')+'> '+t('Poner el paquete en venta','Put the package on sale')+'</label>'
   +(state.price===null?'':'<label>'+t(state.isBundle?'Precio del paquete':'Precio de la opción',state.isBundle?'Bundle price':'Option price')+' · '+coin(state.coinType)
    +'<input type="number" name="price" step="1" min="0" max="2147483647" required value="'+(state.price<0?'':esc(state.price))+'"></label>'
    +(state.price<0?'<p class="cash-edit-note">'+t('El precio guardado es negativo, así que OpenMU no ofrece esta opción. Escribe un precio de cero o más para ofrecerla.','The saved price is negative, so OpenMU does not offer this option. Enter a price of zero or more to offer it.')+'</p>':''));
  inputs.hidden=false;
  message.textContent='';
  submit.disabled=false;
 }catch(error){
  if(dialog.isConnected)fail(error);
 }
}
