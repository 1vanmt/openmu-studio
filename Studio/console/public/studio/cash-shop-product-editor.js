import {escapeHistory as esc} from './history-model.js';
import {cashShopProductCommand,verifyCashShopProductChange,MAX_PRODUCT_SECONDS} from './cash-shop-product-model.js';

async function cashRequest(path,body){
 const response=await fetch(path,body===undefined?{cache:'no-store'}:{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',
 });
 if(!response.ok){
  const detail=await response.json().catch(()=>null);
  throw Object.assign(new Error(),{status:response.status,detail:typeof detail?.error==='string'?detail.error:''});
 }
 return response.json();
}

/** Reads the form of a new product; returns an error pair or the values. */
export function readNewProduct(fields,items,isBundle){
 const name=String(fields.get('item')??'').trim();
 const matches=items.filter(item=>item.name===name||'#'+item.group+'/'+item.number===name);
 const number=key=>{const text=String(fields.get(key)??'').trim();return /^[0-9]{1,10}$/.test(text)?Number(text):NaN;};
 if(matches.length!==1)return {error:['Elige un Item existente del catálogo (nombre exacto o #grupo/número).','Choose an existing Item from the catalog (exact name or #group/number).']};
 const hours=Number(String(fields.get('hours')??'0').trim()||'0');
 const value={itemDefinitionId:matches[0].id,itemLevel:number('level'),quantity:number('quantity'),durationSeconds:Math.round(hours*3600),
  productSequence:number('productSequence'),priceSequence:number('priceSequence'),price:isBundle?null:number('price')};
 if(!Number.isInteger(value.itemLevel)||value.itemLevel>matches[0].maxLevel)return {error:['El Level supera el máximo del Item.','The Level exceeds the Item maximum.']};
 if(!Number.isInteger(value.quantity)||value.quantity<1||value.quantity>255)return {error:['La cantidad debe estar entre 1 y 255.','Quantity must be 1 to 255.']};
 if(!Number.isFinite(hours)||hours<0||value.durationSeconds>MAX_PRODUCT_SECONDS)return {error:['La duración debe estar entre 0 (sin límite) y 8760 horas.','Duration must be 0 (unlimited) to 8760 hours.']};
 if(![value.productSequence,value.priceSequence].every(Number.isInteger)||value.productSequence>2147483647||value.priceSequence>2147483647)return {error:['Escribe las secuencias del script del cliente (IBSProduct.txt).','Enter the client script sequences (IBSProduct.txt).']};
 if(!isBundle&&(!Number.isInteger(value.price)||value.price>2147483647))return {error:['Escribe un precio entero de cero o más.','Enter a whole price of zero or more.']};
 return {value};
}

export async function openCashShopProductEditor({target,kind,product=null,t,coin,onSaved,opener}){
 if(document.querySelector('#cash-product-dialog'))return;
 const dialog=document.createElement('dialog');
 dialog.id='cash-product-dialog';
 dialog.className='studio-account-review cash-edit-dialog';
 dialog.setAttribute('aria-labelledby','cash-product-title');
 dialog.innerHTML='<form><h2 id="cash-product-title">'+(kind==='add'?t('Agregar producto','Add product'):t('Borrar producto','Delete product'))+'</h2>'
  +'<div data-product-inputs hidden></div><div data-product-review hidden></div>'
  +'<p class="cash-edit-note">'+t('Las secuencias deben existir en el script del cliente (IBSProduct.txt); si no, el cliente no muestra el producto. El paquete debe estar fuera de venta. OpenMU aplica el catálogo guardado al reiniciar el servicio.',
   'The sequences must exist in the client script (IBSProduct.txt); otherwise the client does not show the product. The package must be off sale. OpenMU applies the saved catalog after the service restarts.')+'</p>'
  +'<p role="status" data-product-message>'+t('Consultando el paquete guardado…','Loading the saved package…')+'</p>'
  +'<footer><button type="button" class="button" data-close>'+t('Cerrar','Close')+'</button>'
  +'<button class="button primary" type="submit" disabled>'+t('Revisar cambio','Review change')+'</button></footer></form>';
 const form=dialog.querySelector('form'),inputs=dialog.querySelector('[data-product-inputs]'),reviewed=dialog.querySelector('[data-product-review]');
 const message=dialog.querySelector('[data-product-message]'),submit=form.querySelector('[type=submit]'),operationId=crypto.randomUUID();
 let state=null,items=[],review=null,command=null,busy=false,verify=false,stopped=false;
 const say=(es,en)=>message.textContent=t(es,en);
 function fail(error){
  if(error.status===428)say('Inicia sesión como Administrator en OpenMU.','Sign in as an Administrator in OpenMU.');
  else if(error.status===409)message.textContent=t('El paquete cambió, sigue en venta o el producto está en uso.','The package changed, is still on sale or the product is in use.')+(error.detail?' '+error.detail:'');
  else if(error.status===400)say('OpenMU rechazó los valores. Revisa el Item, el Level, la cantidad y las secuencias.','OpenMU rejected the values. Check the Item, Level, quantity and sequences.');
  else say('OpenMU no confirmó el resultado. Comprueba Auditoría antes de repetir.','OpenMU did not confirm the outcome. Check Audit before repeating.');
 }
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 form.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!state||busy||stopped)return;
  message.textContent='';
  if(review&&!verify&&!(Date.parse(review.expiresAt)>Date.now())){say('La revisión venció. Cierra y vuelve a abrirla.','The review expired. Close and reopen it.');submit.disabled=true;return;}
  const applying=Boolean(review)&&!verify;
  busy=true;submit.disabled=true;
  try{
   if(verify){
    const receipt=await cashRequest('/api/studio-accounts/status',{});
    if(receipt.operationId===operationId&&receipt.outcome==='Succeeded'&&!receipt.pending){dialog.close();void onSaved();return;}
    say(receipt.pending?'OpenMU aún no confirma el resultado.':'Consulta el paquete y Auditoría antes de repetir.',receipt.pending?'OpenMU has not confirmed the outcome yet.':'Inspect the package and Audit before repeating.');
    return;
   }
   if(applying){
    const approval=cashShopProductCommand({...command,apply:true,confirmationToken:review.confirmationToken});
    verifyCashShopProductChange(await cashRequest('/api/studio-cash-shop/product',approval),approval);
    dialog.close();void onSaved();return;
   }
   let values=null;
   if(kind==='add'){
    const read=readNewProduct(new FormData(form),items,state.isBundle);
    if(read.error){say(...read.error);return;}
    values=read.value;
   }
   command=cashShopProductCommand({kind,catalogId:target.catalogId,packageId:target.packageId,operationId,fingerprint:state.fingerprint,apply:false,
    ...(kind==='add'?{product:values}:{productId:product.id})});
   review=verifyCashShopProductChange(await cashRequest('/api/studio-cash-shop/product',command),command);
   const row=kind==='add'?review.change.after.added:review.change.after.removed;
   inputs.hidden=true;reviewed.hidden=false;
   reviewed.innerHTML='<dl class="history-review-values"><div><dt>Item</dt><dd>'+esc(row.itemName??'—')+' +'+esc(row.itemLevel)+' × '+esc(row.quantity)+'</dd></div>'
    +'<div><dt>'+t('Secuencias','Sequences')+'</dt><dd>'+t('Producto','Product')+' #'+esc(row.productSequence)+' · '+t('Opción','Option')+' #'+esc(row.priceSequence)+'</dd></div>'
    +(row.price===null?'':'<div><dt>'+t('Precio','Price')+'</dt><dd>'+esc(row.price)+' '+coin(state.coinType)+'</dd></div>')
    +'<div><dt>'+t('Productos del paquete','Package products')+'</dt><dd>'+esc(review.change.before.products.length)+' → '+esc(review.change.after.productCount)+'</dd></div></dl>';
   submit.textContent=kind==='add'?t('Agregar producto','Add product'):t('Borrar producto','Delete product');
  }catch(error){
   fail(error);
   // A definite refusal saved nothing: close the review instead of checking an outcome.
   if(applying&&(error.status===400||error.status===409||error.status===428)){stopped=true;}
   else if(applying){verify=true;submit.textContent=t('Comprobar resultado','Check outcome');}
   else if(!review)command=null;
  }finally{
   busy=false;submit.disabled=stopped;
  }
 });
 document.body.append(dialog);
 dialog.showModal();
 try{
  const query=new URLSearchParams({catalogId:target.catalogId,packageId:target.packageId});
  [state,items]=await Promise.all([cashRequest('/api/studio-cash-shop/edit?'+query),kind==='add'?cashRequest('/api/catalog').then(value=>value.items??[]):[]]);
  if(!dialog.isConnected)return;
  if(state.isForSale){say('Quita el paquete de la venta antes de agregar o borrar productos.','Take the package off sale before adding or deleting products.');return;}
  if(kind==='add'){
   const list=items.slice(0,4000).map(item=>'<option value="#'+esc(item.group)+'/'+esc(item.number)+'">'+esc(item.name)+'</option>').join('');
   inputs.innerHTML='<label>Item · '+t('nombre exacto o #grupo/número','exact name or #group/number')+'<input name="item" list="cash-product-items" required maxlength="80" autocomplete="off"></label><datalist id="cash-product-items">'+list+'</datalist>'
    +'<label>Level<input name="level" type="number" min="0" max="15" step="1" value="0" required></label>'
    +'<label>'+t('Cantidad o Durability','Quantity or Durability')+'<input name="quantity" type="number" min="1" max="255" step="1" value="1" required></label>'
    +'<label>'+t('Duración en horas (0 = sin límite)','Duration in hours (0 = unlimited)')+'<input name="hours" type="number" min="0" max="8760" step="1" value="0" required></label>'
    +'<label>'+t('Secuencia de producto','Product sequence')+'<input name="productSequence" type="number" min="0" step="1" required></label>'
    +'<label>'+t('Secuencia de opción (precio)','Option (price) sequence')+'<input name="priceSequence" type="number" min="0" step="1" required></label>'
    +(state.isBundle?'':'<label>'+t('Precio','Price')+' · '+coin(state.coinType)+'<input name="price" type="number" min="0" max="2147483647" step="1" required></label>');
  }else{
   inputs.innerHTML='<p><strong>'+esc(product.itemName??'—')+'</strong> · '+t('Producto','Product')+' #'+esc(product.productSequence)+' · '+t('Opción','Option')+' #'+esc(product.priceSequence)+'</p>'
    +'<p class="cash-edit-note">'+t('OpenMU rechaza el borrado si algún jugador tiene este producto en su almacén de Cash Shop.','OpenMU refuses the deletion if any player holds this product in the Cash Shop storage.')+'</p>';
  }
  inputs.hidden=false;message.textContent='';submit.disabled=false;
 }catch(error){
  if(dialog.isConnected)fail(error);
 }
}
