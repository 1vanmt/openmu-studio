import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,renderStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {openCashShopEditor} from './cash-shop-editor.js';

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
const state={result:null,failure:0,loading:false,query:'',draft:'',sale:'',offset:0,selected:0,preview:true};
let readGeneration=0;

function pill(onSale){
 return '<span class="history-badge '+(onSale?'good':'')+'">'+(onSale?t('En venta','On sale'):t('Fuera de venta','Off sale'))+'</span>';
}

function packageTitle(item){return esc(item.name||'#'+item.packageSequence);}
function heading(cells){return '<thead><tr>'+cells.map(cell=>'<th scope="col">'+cell+'</th>').join('')+'</tr></thead>';}
function version(value){return '<code>'+esc(value??'—')+'</code>';}
function purchaseSummary(item){
 if(item.isBundle)return amount(item.bundlePrice)+' '+coin(item.coinType);
 if(item.productTotal===1&&item.products.length===1)return amount(item.products[0].price)+' '+coin(item.coinType);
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
  +(item.isBundle?'':'<td class="cash-shop-price-cell"><strong>'+amount(product.price)+' '+coin(item.coinType)+'</strong>'+editButton(product.id,t('Editar opción','Edit option'))+'</td>')+'</tr>').join('');
 return '<article id="cash-shop-details" class="history-card history-ledger cash-shop-card" aria-label="'+t('Detalle del paquete','Package details')+'"><div class="history-section-heading"><div>'
  +'<h2>'+packageTitle(item)+'</h2><p>'+t('Paquete','Package')+' #'+amount(item.packageSequence)+'</p></div><div class="cash-shop-header-links">'+pill(item.isForSale)
  +editButton(null,item.isBundle?t('Editar precio y venta','Edit price and availability'):t('Editar venta','Edit availability'))+'</div></div>'
  +'<dl class="cash-shop-package-facts"><div><dt>'+(item.isBundle?t('Precio guardado del paquete','Saved bundle price'):t('Compra','Purchase'))+'</dt><dd>'
  +(item.isBundle?purchaseSummary(item):t('Se elige una opción','Choose one option'))+'</dd></div>'
  +'<div><dt>'+t('Moneda','Currency')+'</dt><dd>'+coin(item.coinType)+'</dd></div>'
  +'<div><dt>'+t('Regalos','Gifts')+'</dt><dd>'+(item.isGiftable?t('Permitidos','Enabled'):t('Deshabilitados','Disabled'))+'</dd></div></dl>'
  +(rows?'<div class="cash-shop-scroll"><table>'+heading([t('Producto','Product'),t('Cantidad','Quantity'),t('Nivel','Level'),t('Duración','Duration'),...(!item.isBundle?[t('Precio','Price')]:[])])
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
  +'<p>'+t('OpenMU consulta los saldos y movimientos por separado. Si se aplica un movimiento durante la consulta, actualiza para ver el saldo más reciente.','OpenMU reads balances and movements separately. If a movement is applied during the lookup, refresh to see the latest balance.')+'</p></section>'
  +'<section class="history-card history-ledger cash-shop-card cash-shop-movements"><div class="history-section-heading"><div><h2>'
  +t('Movimientos recientes','Recent movements')+'</h2><p>'+t('Hasta los últimos','Up to the latest')+' '+amount(data.grantLimit)+' '
  +t('ajustes registrados por OpenMU.','balance adjustments recorded by OpenMU.')+'</p></div></div>'
  +(rows?'<div class="cash-shop-scroll"><table>'+heading([t('Registrado','Created'),t('Moneda','Currency'),t('Cantidad','Amount'),t('Estado','Status'),t('Aplicado el','Applied at')])
   +'<tbody>'+rows+'</tbody></table></div>':'<div class="history-empty">'+t('No hay movimientos registrados.','No movements have been recorded.')+'</div>')+'</section>';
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
  +'<main class="history-main"><header class="history-topbar"><span>Studio / Cash Shop</span><span>'+(isBalances||state.preview?t('Solo lectura','Read only'):t('Catálogo guardado','Saved catalog'))+'</span></header>'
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
   isBalances?null:fetch('/api/session',{cache:'no-store'}),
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
 if(button.hasAttribute('data-cash-refresh'))void read('[data-cash-refresh]',state.result?.packages?.[state.selected]?.id??preferredPackage);
 if(button.hasAttribute('data-cash-page')){state.offset=Number(button.dataset.cashPage);void read('[data-cash-package="0"]');}
 if(button.hasAttribute('data-cash-package')){state.selected=Number(button.dataset.cashPackage);render('[data-cash-package="'+state.selected+'"]');}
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
