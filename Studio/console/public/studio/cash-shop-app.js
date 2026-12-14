import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,renderStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {openCashShopEditor} from './cash-shop-editor.js';
import {openCashShopProductEditor} from './cash-shop-product-editor.js';
import {readCoinAdjustment,coinAdjustmentRequest} from './cash-shop-coins-model.js';

const root=document.querySelector('#cash-shop-root');
const params=new URLSearchParams(location.search);
const account=params.get('account'),accountId=params.get('accountId');
const catalogHref='/studio/cash-shop/';
const balancesHref=catalogHref+'?'+new URLSearchParams({view:'balances',...(account&&accountId?{account,accountId}:{})});
const isBalances=params.get('view')==='balances';
const original='http://'+(location.hostname==='localhost'?'localhost':'127.0.0.1')+':8090';
const t=(es,en)=>studioLanguage(document)==='en'?en:es;
const locale=()=>t('es-PE','en-US');
const coins={WCoinC:'WCoin (C)',WCoinP:'WCoin (P)',GoblinPoints:'Goblin Points'};
const coin=type=>esc(Object.hasOwn(coins,type)?coins[type]:type);
const amount=value=>esc(new Intl.NumberFormat(locale()).format(value));
const when=value=>esc(new Intl.DateTimeFormat(locale(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(value)));
const state={result:null,failure:0,loading:false,query:'',draft:'',sale:'',offset:0,selected:0,preview:true,
 adjust:{coinType:'WCoinC',amount:'',reason:'',request:null,review:null,busy:false,error:'',done:''}};
let readGeneration=0;

function pill(onSale){
 return '<span class="history-badge '+(onSale?'good':'')+'">'+(onSale?t('En venta','On sale'):t('Fuera de venta','Off sale'))+'</span>';
}

/** A negative saved price is how OpenMU marks an option as not offered; it is shown as such, never as a number. */
function price(value,type){return Number.isFinite(value)&&value<0?'<span class="muted">'+t('No se ofrece (precio negativo guardado)','Not offered (negative saved price)')+'</span>':amount(value)+' '+coin(type);}
function packageTitle(item){return esc(item.name||'#'+item.packageSequence);}
function heading(cells){return '<thead><tr>'+cells.map(cell=>'<th scope="col">'+cell+'</th>').join('')+'</tr></thead>';}
function version(value){return '<code>'+esc(value??'—')+'</code>';}
function purchaseSummary(item){
 if(item.isBundle)return price(item.bundlePrice,item.coinType);
 if(item.productTotal===1&&item.products.length===1)return price(item.products[0].price,item.coinType);
 if(item.productTotal===0)return t('Sin opciones','No options');
 return item.productTotal===1?t('Ver precio de la opción','See option price'):amount(item.productTotal)+' '+t('opciones de compra','purchase options');
}

function editButton(productId,label){
 if(state.preview)return '';
 return '<button type="button" class="button" data-cash-edit="'+esc(productId??'')+'">'+label+'</button>';
}

function productDetail(item){
 const duration=seconds=>seconds===0?t('Sin límite','Unlimited'):amount(seconds/3600)+' h';
 const rows=item.products.map(product=>'<tr><td><strong>'+esc(product.itemName??t('Sin Item asociado','No linked Item'))+'</strong>'
  +'<span>'+t('Producto','Product')+' #'+amount(product.productSequence)+' · '+t('Opción','Option')+' #'+amount(product.priceSequence)+'</span></td>'
  +'<td>'+amount(product.quantity)+'</td><td>+'+amount(product.itemLevel)+'</td><td>'+duration(product.durationSeconds)+'</td>'
  +(item.isBundle?'':'<td class="cash-shop-price-cell"><strong>'+price(product.price,item.coinType)+'</strong>'+editButton(product.id,t('Editar opción','Edit option'))+'</td>')
  +'<td>'+(state.preview||item.isForSale?'':'<button type="button" class="button" data-cash-product-delete="'+esc(product.id)+'">'+t('Borrar','Delete')+'</button>')+'</td></tr>').join('');
 return '<article id="cash-shop-details" class="history-card history-ledger cash-shop-card" aria-label="'+t('Detalle del paquete','Package details')+'"><div class="history-section-heading"><div>'
  +'<h2>'+packageTitle(item)+'</h2><p>'+t('Paquete','Package')+' #'+amount(item.packageSequence)+'</p></div><div class="cash-shop-header-links">'+pill(item.isForSale)
  +editButton(null,item.isBundle?t('Editar precio y venta','Edit price and availability'):t('Editar venta','Edit availability'))
  +(state.preview?'':'<button type="button" class="button" data-cash-product-add'+(item.isForSale?' disabled title="'+esc(t('Quita el paquete de la venta para agregar productos.','Take the package off sale to add products.'))+'"':'')+'>'+t('Agregar producto','Add product')+'</button>')+'</div></div>'
  +'<dl class="cash-shop-package-facts"><div><dt>'+(item.isBundle?t('Precio guardado del paquete','Saved bundle price'):t('Compra','Purchase'))+'</dt><dd>'
  +(item.isBundle?purchaseSummary(item):t('Se elige una opción','Choose one option'))+'</dd></div>'
  +'<div><dt>'+t('Moneda','Currency')+'</dt><dd>'+coin(item.coinType)+'</dd></div>'
  +'<div><dt>'+t('Regalos','Gifts')+'</dt><dd>'+(item.isGiftable?t('Permitidos','Enabled'):t('Deshabilitados','Disabled'))+'</dd></div></dl>'
  +(rows?'<div class="cash-shop-scroll"><table>'+heading([t('Producto','Product'),t('Cantidad','Quantity'),t('Nivel','Level'),t('Duración','Duration'),...(!item.isBundle?[t('Precio','Price')]:[]),t('Acción','Action')])
  +'<tbody>'+rows+'</tbody></table></div>':'<div class="history-empty">'+t('Sin productos configurados.','No products configured.')+'</div>')
  +(item.productTotal>item.products.length?'<p class="history-section-heading">'+t('Mostrando los primeros','Showing the first')+' '+amount(item.products.length)+' '+t('de','of')+' '+amount(item.productTotal)+'</p>':'')
  +'</article>';
}

function catalog(){
 const option=(value,label)=>'<option value="'+value+'"'+(value===state.sale?' selected':'')+'>'+label+'</option>';
 const controls='<form class="cash-shop-filters"><label>'+t('Nombre o número de paquete','Package name or number')
  +'<input type="search" name="text" maxlength="100" value="'+esc(state.draft)+'"></label><label>'+t('Estado de venta','Sale status')
  +'<select name="sale">'+option('',t('Todos','All'))+option('true',t('En venta','On sale'))+option('false',t('Fuera de venta','Off sale'))
  +'</select></label><button class="button primary" type="submit">'+t('Buscar','Search')+'</button></form>';
 if(!state.result)return controls;
 const page=state.result;
 const packages=page.packages;
 const items=packages.map((item,index)=>'<li><button class="button cash-shop-row" type="button" data-cash-package="'+index+'" aria-controls="cash-shop-details" aria-pressed="'+(index===state.selected)+'"><span class="cash-shop-row-name"><strong>'
  +packageTitle(item)+'</strong><small>#'+amount(item.packageSequence)+' · '+(item.isBundle?t('Paquete','Bundle'):t('Con opciones','With options'))
  +'</small></span>'+pill(item.isForSale)+'<span class="cash-shop-row-quote" data-cash-quote>'+purchaseSummary(item)+'</span></button></li>').join('');
 const versionLabel='<section class="cash-shop-versions" aria-label="'+t('Versiones guardadas','Saved versions')+'"><div><span>'+t('Versiones guardadas','Saved versions')+'</span>'
  +'<p>'+t('Catálogo','Catalog')+' '+version(page.scriptVersion)+' · '+t('Banner','Banner')+' '+version(page.bannerVersion)+'</p></div>'
  +'<p>'+t('El catálogo que ve el jugador depende de los archivos distribuidos con su cliente.','What players see depends on the catalog files distributed with their client.')+'</p></section>';
 const pagination='<div class="history-pagination"><span>'+amount(page.offset+1)+'–'+amount(page.offset+packages.length)+' / '+amount(page.total)
  +'</span><div><button type="button" class="button" data-cash-page="'+Math.max(0,page.offset-page.limit)+'"'+(page.offset===0?' disabled':'')+'>'+t('Anterior','Previous')
  +'</button><button type="button" class="button" data-cash-page="'+(page.offset+page.limit)+'"'+(page.offset+page.limit>=page.total?' disabled':'')+'>'+t('Siguiente','Next')+'</button></div></div>';
 const content=items?'<div class="cash-shop-layout"><section class="history-card cash-shop-card"><h2>'+t('Paquetes','Packages')+'</h2><ul class="cash-shop-list">'+items+'</ul>'
  +pagination+'</section>'+productDetail(packages[state.selected])+'</div>'
  :'<p class="history-card cash-shop-empty">'+(page.configured?t('No hay paquetes que coincidan con estos filtros.','No packages match these filters.'):t('Este servidor todavía no tiene un Cash Shop configurado.','This server has no Cash Shop configuration yet.'))+'</p>';
 return versionLabel+controls+content;
}

function balances(){
 const accountHref='/studio/?'+new URLSearchParams(account&&accountId?{account,accountId}:{accounts:'1'});
 const choose='<a class="button" href="'+esc(accountHref)+'">'+(account?t('Volver a la cuenta','Back to account'):t('Ir a Cuentas y personajes','Go to Accounts and characters'))+'</a>';
 if(!account||!accountId)return '<section class="history-card cash-shop-card"><h2>'+t('Elige una cuenta','Select an account')+'</h2><p>'
  +t('Abre una cuenta en Studio y selecciona «Ver monedas de Cash Shop».','Open an account in Studio and select “View Cash Shop currencies”.')+'</p>'+choose+'</section>';
 const data=state.result;
 if(!data)return choose;
 const cards=[['WCoinC',data.wCoinC],['WCoinP',data.wCoinP],['GoblinPoints',data.goblinPoints]].map(([type,value])=>'<div><dt>'+coin(type)+'</dt><dd>'+amount(value)+'</dd></div>').join('');
 const rows=data.grants.map(grant=>'<tr><td><time datetime="'+esc(grant.createdAt)+'">'+when(grant.createdAt)+'</time></td><td>'+coin(grant.coinType)
  +'</td><td>'+(grant.amount>0?'+':'')+amount(grant.amount)+'</td><td><span class="history-badge '+(grant.appliedAt?'good':'attention')+'">'
  +(grant.appliedAt?t('Aplicado','Applied'):t('Pendiente','Pending'))+'</span></td><td>'
  +(grant.appliedAt?'<time datetime="'+esc(grant.appliedAt)+'">'+when(grant.appliedAt)+'</time>':'—')+'</td></tr>').join('');
 return '<section class="history-card cash-shop-card"><header class="history-heading"><div><h2>'+esc(data.loginName)+'</h2><p>'
  +t('Saldos guardados por OpenMU','Balances saved by OpenMU')+'</p></div>'+choose+'</header><dl class="cash-shop-summary">'+cards+'</dl>'
  +adjustPanel()
  +'<p>'+t('OpenMU consulta los saldos y movimientos por separado. Si se aplica un movimiento durante la consulta, actualiza para ver el saldo más reciente.','OpenMU reads balances and movements separately. If a movement is applied during the lookup, refresh to see the latest balance.')+'</p></section>'
  +'<section class="history-card history-ledger cash-shop-card cash-shop-movements"><div class="history-section-heading"><div><h2>'
  +t('Movimientos recientes','Recent movements')+'</h2><p>'+t('Hasta los últimos','Up to the latest')+' '+amount(data.grantLimit)+' '
  +t('ajustes registrados por OpenMU.','balance adjustments recorded by OpenMU.')+'</p></div></div>'
  +(rows?'<div class="cash-shop-scroll"><table>'+heading([t('Registrado','Created'),t('Moneda','Currency'),t('Cantidad','Amount'),t('Estado','Status'),t('Aplicado el','Applied at')])
   +'<tbody>'+rows+'</tbody></table></div>':'<div class="history-empty">'+t('No hay movimientos registrados.','No movements have been recorded.')+'</div>')+'</section>';
}

function adjustPanel(){
 if(state.preview)return '';
 const a=state.adjust,options=['WCoinC','WCoinP','GoblinPoints'].map(type=>'<option value="'+type+'"'+(a.coinType===type?' selected':'')+'>'+coin(type)+'</option>').join('');
 const messages={coin:t('Elige la moneda.','Choose the currency.'),amount:t('Escribe una cantidad entera distinta de 0 (negativa para quitar).','Type a whole amount other than 0 (negative to take).'),
  reason:t('El motivo admite hasta 200 caracteres.','The reason allows up to 200 characters.'),range:t('El saldo quedaría por debajo de 0 o por encima del máximo.','The balance would go below 0 or above the maximum.')};
 const error=a.error?'<p class="history-feedback error" role="alert">'+esc(messages[a.error]??a.error)+'</p>':'';
 const done=a.done?'<p class="history-feedback" role="status">'+esc(a.done)+'</p>':'';
 const review=a.review?'<div class="cash-shop-coin-review" role="group" aria-label="'+t('Revisión','Review')+'"><p><strong>'+coin(a.review.before.coinType)+'</strong>: '
  +amount(a.review.before.balance)+' → <strong>'+amount(a.review.after.balance)+'</strong> ('+(a.review.before.online?t('cuenta conectada: se cambia en el juego','account online: changed in the game'):t('cuenta desconectada: se cambia el saldo guardado','account offline: the saved balance changes'))+')</p>'
  +'<p class="history-section-heading">'+t('Si el saldo cambia antes de confirmar, OpenMU rechaza el cambio.','If the balance changes before you confirm, OpenMU refuses the change.')+'</p>'
  +'<button type="button" class="button primary" data-cash-coin-apply'+(a.busy?' disabled':'')+'>'+t('Confirmar','Confirm')+'</button> <button type="button" class="button" data-cash-coin-cancel'+(a.busy?' disabled':'')+'>'+t('Cancelar','Cancel')+'</button></div>':'';
 return '<form class="cash-shop-coin-form" data-cash-coin-form><fieldset'+(a.busy||a.review?' disabled':'')+'><legend>'+t('Ajustar saldo','Adjust balance')+'</legend>'
  +'<label>'+t('Moneda','Currency')+'<select name="coinType">'+options+'</select></label>'
  +'<label>'+t('Cantidad (+ suma, − quita)','Amount (+ adds, − takes)')+'<input name="amount" inputmode="numeric" maxlength="16" value="'+esc(a.amount)+'"></label>'
  +'<label>'+t('Motivo (opcional)','Reason (optional)')+'<input name="reason" maxlength="200" value="'+esc(a.reason)+'"></label>'
  +'<button class="button primary" type="submit">'+t('Revisar','Review')+'</button></fieldset></form>'+error+review+done;
}

async function coinPost(body){
 const response=await fetch('/api/studio-cash-shop/coins',{method:'POST',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>null);
 if(response.status===401||response.status===428)state.failure=response.status;
 if(!response.ok)throw new Error(data?.error||'HTTP '+response.status);
 return data;
}

async function reviewAdjustment(form){
 const a=state.adjust,data=new FormData(form);
 a.coinType=String(data.get('coinType')??'');a.amount=String(data.get('amount')??'');a.reason=String(data.get('reason')??'');a.error='';a.done='';
 let adjustment;
 try{adjustment=readCoinAdjustment(a,state.result);}catch(error){a.error=error.message;render('[data-cash-coin-form] input[name="amount"]');return;}
 a.busy=true;render();
 try{
  a.request=coinAdjustmentRequest({loginName:state.result.loginName,accountId:state.result.accountId},adjustment,crypto.randomUUID());
  const review=await coinPost(a.request);
  if(review?.before?.coinType!==adjustment.coinType||review?.after?.balance!==review.before.balance+adjustment.amount)throw new Error(t('OpenMU no devolvió el saldo exacto.','OpenMU did not return the exact balance.'));
  a.review={...review};
 }catch(error){a.error=error.message;a.request=null;}
 a.busy=false;render('[data-cash-coin-apply]');
}

async function applyAdjustment(){
 const a=state.adjust;if(!a.request||!a.review)return;
 a.busy=true;render();
 try{
  const done=await coinPost({...a.request,apply:true,confirmationToken:a.review.confirmationToken});
  if(done?.status!=='applied')throw new Error(t('OpenMU no confirmó el cambio. Revisa Auditoría antes de repetir.','OpenMU did not confirm the change. Check Audit before repeating.'));
  a.done=t('Aplicado: ','Applied: ')+coins[done.after.coinType]+' '+done.before.balance.toLocaleString(locale())+' → '+done.after.balance.toLocaleString(locale())+'.'
   +(done.saved===false?' '+t('Está en el juego, pero OpenMU aún no pudo guardarlo: se guardará con el próximo guardado de la cuenta. No lo repitas.','It is in the game, but OpenMU could not save it yet: the account’s next save stores it. Do not repeat it.'):'');
  a.amount='';a.reason='';a.review=null;a.request=null;a.busy=false;
  await read();return;
 }catch(error){a.error=error.message;a.review=null;a.request=null;}
 a.busy=false;render();
}

function render(focus=''){
 const description=isBalances?t('Consulta los saldos y movimientos de la cuenta seleccionada.','Review the selected account’s balances and movements.')
  :t('Paquetes, opciones de compra y precios guardados en OpenMU.','Packages, purchase options and prices saved in OpenMU.');
 let availability='';
 if(state.loading)availability=t('Consultando OpenMU…','Loading from OpenMU…');
 const signIn=studioSignInNotice(state.failure,location.hostname,t);
 if(state.failure===404)availability=t('Esta cuenta ya no coincide. Vuelve a seleccionarla.','This account no longer matches. Select it again.');
 if(state.failure&&![401,428,404].includes(state.failure))availability=t('OpenMU no pudo responder a la consulta.','OpenMU could not return this information.');
 const listScroll=root.querySelector('.cash-shop-list')?.scrollTop;
 root.innerHTML='<div class="history-shell">'+renderStudioSidebar({active:'cashShop',hostname:location.hostname,language:studioLanguage(document)})
  +'<main class="history-main"><header class="history-topbar"><span>Studio / Cash Shop</span><span>'+(state.preview?t('Solo lectura','Read only'):isBalances?t('Saldos por cuenta','Account balances'):t('Catálogo guardado','Saved catalog'))+'</span></header>'
  +'<div class="history-content cash-shop-workspace"><header class="history-heading studio-cover studio-cover-economy"><div><h1>Cash Shop</h1><p>'+description+'</p></div><div class="cash-shop-header-links">'
  +'<a class="button" href="'+original+(isBalances?(account?'/accounts/'+encodeURIComponent(account)+'/cash-shop':'/accounts'):'/cash-shop-catalog')+'" target="_blank" rel="noopener">'+t('Abrir en OpenMU','Open in OpenMU')+' ↗</a>'
  +((!isBalances||account&&accountId)?'<button class="button" type="button" data-cash-refresh'+(state.loading?' disabled':'')+'>'+t('Actualizar','Refresh')+'</button>':'')+'</div></header><nav class="cash-shop-tabs" aria-label="Cash Shop"><a class="button" href="'+catalogHref+'"'+(!isBalances?' aria-current="page"':'')+'>'
  +t('Catálogo','Catalog')+'</a><a class="button" href="'+esc(balancesHref)+'"'+(isBalances?' aria-current="page"':'')+'>'+t('Monedas por cuenta','Account currencies')+'</a></nav>'
  +signIn+(availability?'<div class="history-feedback cash-shop-status'+(state.failure?' error':'')+'" role="status">'+availability+'</div>':'')
  +'<div aria-busy="'+state.loading+'">'+(isBalances?balances():catalog())+'</div></div></main></div>';
 renderStudioLanguage(document);
 const list=root.querySelector('.cash-shop-list');
 if(list&&listScroll!==undefined)list.scrollTop=listScroll;
 if(focus)root.querySelector(focus)?.focus({preventScroll:true});
}

let preferredPackage=null;
async function read(focus='',selectedId=null){
 preferredPackage=selectedId;
 if(isBalances&&!(account&&accountId)){render();return;}
 const generation=++readGeneration;
 state.result=null;
 state.loading=true;
 state.failure=0;
 render(focus);
 try{
  const query=isBalances?new URLSearchParams({loginName:account,accountId}):new URLSearchParams({offset:String(state.offset),...(state.query?{text:state.query}:{}),...(state.sale?{onSale:state.sale}:{})});
  const [response,session]=await Promise.all([
   fetch('/api/studio-cash-shop/'+(isBalances?'balances':'catalog')+'?'+query,{cache:'no-store'}),
   fetch('/api/session',{cache:'no-store'}),
  ]);
  const permissions=session?.ok?await session.json():null;
  if(generation===readGeneration)state.preview=permissions?.preview!==false;
  if(generation!==readGeneration)return;
  if(response.ok){const result=await response.json();if(generation!==readGeneration)return;state.result=result;state.selected=Math.max(0,result.packages?.findIndex(item=>item.id===selectedId)??0);}
  else state.failure=response.status;
 }catch{if(generation!==readGeneration)return;state.failure=503;}
 state.loading=false;
 if(!focus||root.contains(document.activeElement)&&document.activeElement.matches(focus))render(focus);
 else if(document.activeElement===document.body)render(focus);
 else render(document.activeElement?.name==='text'?'input[name="text"]':document.activeElement?.name==='sale'?'select[name="sale"]':'');
}

root.addEventListener('submit',event=>{
 if(event.target instanceof HTMLFormElement&&event.target.matches('[data-cash-coin-form]')){event.preventDefault();void reviewAdjustment(event.target);return;}
 if(!(event.target instanceof HTMLFormElement)||!event.target.matches('.cash-shop-filters'))return;
 event.preventDefault();
 const data=new FormData(event.target);
 state.query=String(data.get('text')??'').trim();state.draft=state.query;state.sale=String(data.get('sale')??'');state.offset=0;
 void read('button[type="submit"]');
});
root.addEventListener('input',event=>{if(event.target.matches('.cash-shop-filters input[name="text"]'))state.draft=event.target.value;});
root.addEventListener('change',event=>{if(event.target.matches('.cash-shop-filters select'))event.target.form.requestSubmit();});
root.addEventListener('click',event=>{
 const button=event.target.closest('button');if(!button)return;
 if(button.hasAttribute('data-studio-recheck')){void read('[data-cash-refresh]',preferredPackage);return;}
 if(button.hasAttribute('data-cash-coin-apply')){void applyAdjustment();return;}
 if(button.hasAttribute('data-cash-coin-cancel')){state.adjust.review=null;state.adjust.request=null;render('[data-cash-coin-form] input[name="amount"]');return;}
 if(button.hasAttribute('data-cash-refresh'))void read('[data-cash-refresh]',state.result?.packages?.[state.selected]?.id??preferredPackage);
 if(button.hasAttribute('data-cash-page')){state.offset=Number(button.dataset.cashPage);void read('[data-cash-package="0"]');}
 if(button.hasAttribute('data-cash-package')){state.selected=Number(button.dataset.cashPackage);render('[data-cash-package="'+state.selected+'"]');}
 if((button.hasAttribute('data-cash-product-add')||button.hasAttribute('data-cash-product-delete'))&&!state.preview){
  const item=state.result?.packages?.[state.selected];
  const product=item?.products.find(row=>row.id===button.dataset.cashProductDelete)??null;
  if(item?.id&&state.result.catalogId&&(button.hasAttribute('data-cash-product-add')||product)){
   void openCashShopProductEditor({target:{catalogId:state.result.catalogId,packageId:item.id},kind:product?'delete':'add',product,t,coin,opener:button,onSaved:()=>read('',item.id)});
  }
  return;
 }
 if(button.hasAttribute('data-cash-edit')&&!state.preview){
  const item=state.result?.packages?.[state.selected];
  if(item?.id&&state.result.catalogId){
   const target={catalogId:state.result.catalogId,packageId:item.id,productId:button.dataset.cashEdit||null};
   void openCashShopEditor({target,t,coin,original,opener:button,onSaved:()=>read('',item.id)});
  }
 }
});
bindStudioLanguage(document);
document.addEventListener(STUDIO_LANGUAGE_EVENT,()=>render('[data-studio-language="'+studioLanguage(document)+'"]'));
void read();
