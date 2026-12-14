import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {JEWELS,trend,seriesChart,holderRows,formatAmount,formatChange,totalZenReader,vaultZen,jewelReader} from './economy-model.js';

export function mountEconomy(root,{fetcher=fetch,doc=root.ownerDocument,now=()=>new Date()}={}){
 const lang=()=>studioLanguage(doc),win=doc.defaultView,hostname=win.location.hostname;
 const state={loading:true,status:null,samples:[],catalog:null,itemText:'',itemId:new URLSearchParams(win.location.search).get('item')??'',holders:null,holdersError:'',error:'',signIn:0,polling:null};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'economy',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-eco-topbar></span></div><div class="history-content home-content" data-eco-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-eco-content]'),topbar=root.querySelector('[data-eco-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 const items=()=>Array.isArray(state.catalog?.items)?state.catalog.items:[];
 const itemKey=item=>`${item.name} · ${item.group}/${item.number}`;

 function draw(){
  const language=lang(),l=(es,en)=>language==='en'?en:es,title=l('Economía','Economy'),fmt=value=>formatAmount(value,language);
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const s=state.status,when=s?.at?new Date(s.at).toLocaleString(language,{dateStyle:'short',timeStyle:'short'}):null;
  const head=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Zen, Jewels e Items en todos los personajes','Zen, Jewels and Items across all characters')}</p><h1>${title}</h1>
   <p>${when?l(`Censo del ${when}: ${fmt(s.accounts)} cuentas y ${fmt(s.characters)} personajes, leídos en ${Math.round((s.durationMs??0)/1000)} s.`,`Census of ${when}: ${fmt(s.accounts)} accounts and ${fmt(s.characters)} characters, read in ${Math.round((s.durationMs??0)/1000)} s.`):l('Todavía no hay censo.','No census yet.')}
   ${l(' Studio lo repite cada 6 horas y solo lee: no cambia nada en el juego.',' Studio repeats it every 6 hours and only reads: nothing in the game changes.')}${s?.accounts!=null?(()=>{const minutes=Math.max(1,Math.ceil(((s.accounts??0)+(s.characters??0))*3/60));return l(` Va despacio para no frenar el panel: unos ${minutes} min.`,` It runs slowly so the panel stays responsive: about ${minutes} min.`);})():''}</p></div>
   <button type="button" class="button" data-eco-refresh ${s?.running||state.loading?'disabled':''}>${s?.running?l('Leyendo personajes…','Reading characters…'):'↻ '+l('Actualizar censo','Refresh census')}</button></header>`;
  const notes=(state.signIn?studioSignInNotice(state.signIn,hostname,(es,en)=>l(es,en)):'')+(state.error?`<p class="home-alert" role="alert">${esc(state.error)}</p>`:'')
   +(s?.error?`<p class="home-alert" role="alert">${l('El último censo falló: ','The last census failed: ')}${esc(s.error)}</p>`:'')
   +(s?.partial?.length?`<p class="home-alert">${l(`Censo incompleto (${s.partialCount??s.partial.length} avisos): `,`Incomplete census (${s.partialCount??s.partial.length} notes): `)}${esc(s.partial.slice(0,3).join(' · '))}${s.partial.length>3?' …':''}</p>`:'');
  if(state.loading){content.innerHTML=head+notes+`<p class="muted" role="status">${l('Consultando…','Loading…')}</p>`;return;}
  const totalZen=totalZenReader(state.samples),zen=trend(state.samples,totalZen,{now:now()}),vault=trend(state.samples,vaultZen,{now:now()}),chart=seriesChart(state.samples,totalZen,{now:now()});
  const tile=(label,value)=>`<div class="home-tile"><span class="home-tile-label">${esc(label)}</span><strong class="home-tile-value${fmt(value.latest).length>9?' long':''}">${fmt(value.latest)}</strong><span class="home-tile-note">${value.change===null?l('Sin comparación todavía','No comparison yet'):esc(formatChange(value.change,language))+l(' en 7 días',' in 7 days')}</span></div>`;
  const tiles=`<div class="home-tiles">${tile(l('Zen total (personajes + Vault)','Total Zen (characters + Vault)'),zen)}${tile(l('Zen en Vault','Zen in Vaults'),vault)}${JEWELS.map(name=>tile(name,trend(state.samples,jewelReader(state.samples,name),{now:now()}))).join('')}</div>`;
  const zenPanel=`<section class="home-panel"><h2>${l('Zen total · 30 días','Total Zen · 30 days')}</h2>${chart.samples>1
   ?`<svg class="home-chart" viewBox="0 0 320 72" preserveAspectRatio="none" role="img" aria-label="${l('Zen entre ','Zen between ')}${fmt(chart.min)} ${l('y','and')} ${fmt(chart.max)}"><polyline points="${chart.points}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><p class="home-chart-note">${l('Mín. ','Min ')}<strong>${fmt(chart.min)}</strong> · ${l('máx. ','max ')}<strong>${fmt(chart.max)}</strong> · ${chart.samples} ${l('censos','censuses')}</p>`
   :`<p class="muted">${l('La gráfica aparece desde el segundo censo (una muestra por hora como máximo).','The chart appears from the second census (at most one sample per hour).')}</p>`}
   <p class="muted small">${l('El Zen total suma el Inventory de cada personaje y el Vault de cada cuenta una sola vez.','Total Zen adds every character’s Inventory and each account’s Vault once.')}</p>
   <p class="muted small">${l('Jewels cuenta los sueltos y el contenido de los paquetes (Bundle +0 = 10, +1 = 20, +2 = 30) en Equipment, Inventory y Vault. Los censos anteriores a este cambio no contaban paquetes y no se comparan.','Jewels count single Jewels plus the contents of bundles (Bundle +0 = 10, +1 = 20, +2 = 30) in Equipment, Inventory and Vault. Censuses from before this change did not count bundles and are not compared.')}</p></section>`;
  content.innerHTML=head+notes+tiles+zenPanel+holdersSection(l,language);
 }
 function holdersSection(l,language){
  const r=state.holders,rows=holderRows(r);
  const form=`<form class="eco-item-form" data-eco-item-form><label class="comp-field"><span>Item</span><input data-eco-item list="eco-items" value="${esc(state.itemText)}" placeholder="Jewel of Bless" autocomplete="off"></label>
   <datalist id="eco-items">${items().map(i=>`<option value="${esc(itemKey(i))}"></option>`).join('')}</datalist><button class="button primary" type="submit">${l('Buscar','Search')}</button></form>`;
  let body='';
  if(state.holdersError)body=`<p class="home-alert" role="alert">${esc(state.holdersError)}</p>`;
  else if(r){
   const sameCount=(r.sameId??[]).length,identicalCount=(r.identical??[]).length,movedCount=(r.moved??[]).length;
   const warn=(sameCount?`<p class="home-alert" role="alert"><strong>${l('Mismo Item en dos sitios.','Same Item in two places.')}</strong> ${l(`${sameCount} Items siguen apareciendo con el mismo identificador en más de un lugar tras volver a leerlos. Puede ser un duplicado o datos guardados a medias: revísalo antes de tocarlo.`,`${sameCount} Items still show the same identifier in more than one place after a fresh read. It may be a duplicate or half-saved data: check before changing it.`)}</p>`:'')
    +(movedCount?`<p class="muted small">${l(`${movedCount} Items se movieron mientras se hacía el censo (por ejemplo, del Inventory al Vault); no son duplicados.`,`${movedCount} Items moved while the census ran (for example, from Inventory to Vault); they are not duplicates.`)}</p>`:'')
    +(identicalCount?`<p class="home-alert">${l(`${identicalCount} grupos de Items raros idénticos (mismas Options) en personajes distintos. Puede ser casualidad; revísalo si son Items poco comunes.`,`${identicalCount} groups of identical rare Items (same Options) on different characters. It may be chance; check them if the Items are uncommon.`)}</p>`:'');
   body=`<p class="muted">${l(`${r.total} en ${r.accounts} cuentas · censo del `,`${r.total} in ${r.accounts} accounts · census of `)}${esc(new Date(r.at).toLocaleString(language,{dateStyle:'short',timeStyle:'short'}))}</p>${warn}`
    +(rows.length?`<table class="comp-table"><thead><tr><th>${l('Cuenta','Account')}</th><th>${l('Personaje','Character')}</th><th>${l('Lugar','Place')}</th><th>Level</th><th>Options</th><th></th></tr></thead><tbody>${rows.map(row=>`<tr${row.flag?` class="eco-flag-${row.flag}"`:''}>
     <td><a class="plain-link" href="/studio/?${esc(new URLSearchParams({account:row.account}).toString())}">${esc(row.account)}</a></td>
     <td>${row.character?`<a class="plain-link" href="/studio/character/?${esc(new URLSearchParams({account:row.account,name:row.character}).toString())}">${esc(row.character)}</a>`:`<span class="muted">${l('Vault de la cuenta','Account Vault')}</span>`}</td>
     <td>${esc(row.place)}</td><td>+${row.level}</td><td>${esc(row.traits.join(', '))}</td>
     <td>${row.flag==='same'?`<span class="activity-state bad">${l('Mismo Item','Same Item')}</span>`:row.flag==='identical'?`<span class="activity-state warn">${l('Idéntico','Identical')}</span>`:''}</td></tr>`).join('')}</tbody></table>`
     :`<p class="history-empty">${l('Nadie tiene este Item guardado.','Nobody has this Item saved.')}</p>`);
  }
  return `<section class="home-panel eco-holders"><h2>${l('¿Quién tiene este Item?','Who has this Item?')}</h2>${form}${body}</section>`;
 }
 async function api(path,init){
  // A network failure becomes an error result, so the page never stays on "Loading".
  let reply;
  try{reply=await fetcher(path,{cache:'no-store',credentials:'same-origin',redirect:'error',...init});}
  catch{return {ok:false,status:0,data:{error:lang()==='en'?'Studio could not be reached. Check that it is running and try again.':'No se pudo conectar con Studio. Comprueba que esté en marcha e inténtalo de nuevo.'}};}
  const data=await reply.json().catch(()=>null);
  if(reply.status===401||reply.status===428)state.signIn=reply.status;
  return {ok:reply.ok,status:reply.status,data};
 }
 async function load(){
  state.loading=true;state.error='';draw();
  const [economy,catalog]=await Promise.all([api('/api/economy'),api('/api/catalog')]);
  if(economy.ok){state.status=economy.data?.status??null;state.samples=economy.data?.samples??[];state.signIn=0;}else if(!state.signIn)state.error=economy.data?.error??`HTTP ${economy.status}`;
  if(catalog.ok)state.catalog=catalog.data;
  const preset=items().find(i=>i.id===state.itemId||`${i.group}/${i.number}`===state.itemId);if(preset)state.itemText=itemKey(preset);
  state.loading=false;draw();
  if(state.status?.running)poll();
  if(preset)await lookup(preset.id);
 }
 async function lookup(id){
  state.holdersError='';state.holders=null;
  const reply=await api('/api/census/item?'+new URLSearchParams({id}));
  if(reply.ok)state.holders=reply.data;else state.holdersError=reply.data?.error??`HTTP ${reply.status}`;
  draw();
 }
 function poll(){
  if(state.polling)return;
  state.polling=win.setInterval(async()=>{
   const reply=await api('/api/census');
   if(!reply.ok||!reply.data?.running){win.clearInterval(state.polling);state.polling=null;await load();return;}
   state.status=reply.data;draw();
  },2000);
 }
 root.addEventListener('submit',event=>{
  if(!event.target.closest('[data-eco-item-form]'))return;
  event.preventDefault();
  state.itemText=root.querySelector('[data-eco-item]').value.trim();
  const item=items().find(i=>itemKey(i)===state.itemText)??items().find(i=>i.name.toLowerCase()===state.itemText.toLowerCase());
  if(!item){state.holdersError=lang()==='en'?'Choose an Item from the catalog.':'Elige un Item del catálogo.';state.holders=null;draw();return;}
  state.itemId=item.id;win.history.replaceState(null,'','?'+new URLSearchParams({item:item.id}));
  void lookup(item.id);
 });
 root.addEventListener('click',async event=>{
  if(event.target.closest('[data-studio-recheck]')){void load();return;}
  if(!event.target.closest('[data-eco-refresh]'))return;
  state.error='';
  const reply=await api('/api/census/refresh',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
  if(reply.data)state.status={...state.status,...reply.data};
  if(!reply.ok&&reply.status!==429)state.error=reply.data?.error??`HTTP ${reply.status}`;
  else if(reply.status===429)state.error=reply.data?.error??'';
  draw();if(state.status?.running)poll();
 });
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 void load();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);if(state.polling)win.clearInterval(state.polling);};
}

if(typeof document!=='undefined'&&document.getElementById('economy-root'))mountEconomy(document.getElementById('economy-root'));
