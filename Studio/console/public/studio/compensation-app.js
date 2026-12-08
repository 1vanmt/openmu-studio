import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {MAX_RECIPIENTS,parseRecipients,onlineCharacters,readReward,compensationRequest,rewardLabel,compensationSummary} from './compensation-model.js';

const QUICK_ITEMS=[[14,13],[14,14],[12,15],[14,16],[14,22]];
const STATUS={ready:['Listo','Ready','good'],skipped:['Omitido','Skipped','muted'],pending:['Sin enviar','Not sent','muted'],applied:['Entregado','Delivered','good'],failed:['Revisar','Check','bad'],working:['Enviando…','Sending…','muted']};

export function mountCompensation(root,{fetcher=fetch,doc=root.ownerDocument}={}){
 const lang=()=>studioLanguage(doc),hostname=doc.defaultView.location.hostname;
 const state={catalog:null,catalogStatus:0,recipients:'',kind:'zen',amount:'',itemText:'',level:'',reward:null,rows:[],busy:false,expiresAt:null,error:'',notice:'',signIn:0};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'compensation',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-comp-topbar></span></div><div class="history-content home-content" data-comp-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-comp-content]'),topbar=root.querySelector('[data-comp-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 const items=()=>Array.isArray(state.catalog?.items)?state.catalog.items:[];
 const itemKey=item=>`${item.name} · ${item.group}/${item.number}`;

 function draw(){
  const language=lang(),l=(es,en)=>language==='en'?en:es,title=l('Compensación','Compensation');
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const reviewing=state.rows.length>0,summary=compensationSummary(state.rows),locked=state.busy||reviewing,expired=!state.busy&&summary.ready>0&&state.expiresAt!==null&&state.expiresAt<=Date.now();
  const quick=QUICK_ITEMS.map(([g,n])=>items().find(i=>i.group===g&&i.number===n)).filter(Boolean);
  const form=`<section class="history-card comp-form"><fieldset ${locked?'disabled':''} aria-label="${title}">
   <label class="comp-field"><span>${l('Personajes','Characters')} <small>${l(`(uno por línea o separados por comas, hasta ${MAX_RECIPIENTS})`,`(one per line or comma-separated, up to ${MAX_RECIPIENTS})`)}</small></span>
    <textarea data-comp-recipients rows="5" spellcheck="false" autocomplete="off">${esc(state.recipients)}</textarea></label>
   ${state.kind==='item'?`<p class="comp-inline"><button type="button" class="button" data-comp-online>+ ${l('Añadir a todos los conectados','Add everyone online')}</button></p>`:''}
   <div class="comp-reward" role="radiogroup" aria-label="${l('Recompensa','Reward')}">
    <label><input type="radio" name="comp-kind" value="zen" ${state.kind==='zen'?'checked':''}> Zen</label>
    <label><input type="radio" name="comp-kind" value="item" ${state.kind==='item'?'checked':''}> Item</label></div>
   ${state.kind==='zen'?`<label class="comp-field"><span>${l('Zen que se suma a cada personaje','Zen added to each character')}</span><input data-comp-amount inputmode="numeric" value="${esc(state.amount)}" placeholder="${l('Escribe la cantidad, p. ej. 1000000','Type the amount, e.g. 1000000')}"></label>
    <p class="muted small">${l('El Zen se escribe con la cuenta desconectada. Los personajes conectados se omiten: para ellos usa Item.','Zen is written while the account is offline. Online characters are skipped: use Item for them.')}</p>`
   :`<label class="comp-field"><span>Item</span><input data-comp-item list="comp-items" value="${esc(state.itemText)}" placeholder="Jewel of Bless" autocomplete="off"></label>
    <datalist id="comp-items">${items().map(i=>`<option value="${esc(itemKey(i))}"></option>`).join('')}</datalist>
    ${quick.length?`<p class="comp-inline">${quick.map(i=>`<button type="button" class="activity-chip" data-comp-quick="${esc(itemKey(i))}">${esc(i.name)}</button>`).join('')}</p>`:''}
    <label class="comp-field comp-level"><span>Level</span><input data-comp-level inputmode="numeric" value="${esc(state.level)}" placeholder="0"></label>
    <p class="muted small">${l('Un Item sin Options en el Inventory de cada personaje. Si no hay espacio, OpenMU lo rechaza en la revisión.','One Item without Options in each character’s Inventory. If there is no room, OpenMU refuses it at review.')}</p>`}
   </fieldset></section>`;
  const actions=reviewing
   ?`${expired?`<p class="home-alert" role="alert">${l('Las revisiones vencieron. Pulsa Empezar de nuevo para revisarlas otra vez; no se entregó nada pendiente.','The reviews expired. Select Start over to review again; nothing pending was delivered.')}</p>`:state.expiresAt&&summary.ready?`<p class="muted small">${l('Entrega antes de las ','Deliver before ')}${new Date(state.expiresAt).toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit',second:'2-digit'})}.</p>`:''}<p class="comp-actions"><button type="button" class="button primary" data-comp-apply ${state.busy||!summary.ready||expired?'disabled':''}>${l(`Entregar a ${summary.ready}`,`Deliver to ${summary.ready}`)}</button> <button type="button" class="button" data-comp-reset ${state.busy?'disabled':''}>${l('Empezar de nuevo','Start over')}</button></p>`
   :`<p class="comp-actions"><button type="button" class="button primary" data-comp-review ${state.busy?'disabled':''}>${l('Revisar','Review')}</button></p>`;
  const table=reviewing?`<section class="history-card"><h2 class="comp-title">${esc(rewardLabel(state.reward))} · ${l(`${summary.ready} listos, ${summary.skipped} omitidos`,`${summary.ready} ready, ${summary.skipped} skipped`)}${summary.applied||summary.failed?` · ${l(`${summary.applied} entregados, ${summary.failed} por revisar`,`${summary.applied} delivered, ${summary.failed} to check`)}`:''}</h2>
   <table class="comp-table"><thead><tr><th>${l('Personaje','Character')}</th><th>${l('Cambio','Change')}</th><th>${l('Estado','Status')}</th></tr></thead><tbody>${state.rows.map(row=>{
    const [es,en,tone]=STATUS[row.status];
    const change=row.before!==undefined?`${row.before.toLocaleString('es')} → ${row.after.toLocaleString('es')} Zen`:row.title??'';
    return `<tr><td><a class="plain-link" href="/studio/activity/?${esc(new URLSearchParams({character:row.name}).toString())}">${esc(row.name)}</a></td><td>${esc(change)}</td><td><span class="activity-state ${tone}">${language==='en'?en:es}</span>${row.message?` <span class="muted small">${esc(row.message)}</span>`:''}</td></tr>`;}).join('')}</tbody></table>
   <p class="muted small">${l('Cada entrega es una operación propia en Actividad e Historial. Las revisiones vencen en 4 minutos; si vencen, empieza de nuevo.','Each delivery is its own operation in Activity and History. Reviews expire after 4 minutes; if they do, start over.')}</p></section>`:'';
  const head=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Zen o Items para muchos personajes','Zen or Items for many characters')}</p><h1>${title}</h1><p>${l('Revisa la lista completa antes de entregar. Studio envía un cambio por personaje y comprueba cada uno.','Review the whole list before delivering. Studio sends one change per character and checks each one.')}</p></div></header>`;
  const notes=(state.signIn?studioSignInNotice(state.signIn,hostname,(es,en)=>l(es,en)):'')
   +(state.error?`<p class="home-alert" role="alert">${esc(state.error)}</p>`:'')+(state.notice?`<p class="muted" role="status">${esc(state.notice)}</p>`:'');
  content.innerHTML=head+notes+form+actions+table;
 }
 async function api(path,body){
  const reply=await fetcher(path,body===undefined?{cache:'no-store',credentials:'same-origin',redirect:'error'}:{method:'POST',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await reply.json().catch(()=>null);
  if(reply.status===401||reply.status===428)state.signIn=reply.status;
  if(!reply.ok)throw Object.assign(new Error(data?.error||`HTTP ${reply.status}`),{status:reply.status,notSent:data?.notSent===true});
  return data;
 }
 function readForm(){
  const q=selector=>root.querySelector(selector);
  if(q('[data-comp-recipients]'))state.recipients=q('[data-comp-recipients]').value;
  if(q('[data-comp-amount]'))state.amount=q('[data-comp-amount]').value.replace(/[.\s_]/g,'');
  if(q('[data-comp-item]'))state.itemText=q('[data-comp-item]').value;
  if(q('[data-comp-level]'))state.level=q('[data-comp-level]').value.trim();
 }
 async function review(){
  readForm();state.error='';state.notice='';
  try{
   const parsed=parseRecipients(state.recipients);
   if(parsed.invalid.length)throw new Error('Nombres no válidos: '+parsed.invalid.slice(0,5).join(', '));
   if(parsed.overLimit)throw new Error(`Máximo ${MAX_RECIPIENTS} personajes por entrega.`);
   if(!parsed.names.length)throw new Error('Escribe al menos un personaje.');
   if(parsed.duplicates.length)state.notice='Se repetían y se revisan una sola vez: '+parsed.duplicates.slice(0,5).join(', ')+'.';
   const item=items().find(i=>itemKey(i)===state.itemText.trim())??items().find(i=>i.name.toLowerCase()===state.itemText.trim().toLowerCase());
   state.reward=readReward({kind:state.kind,amount:state.amount,itemId:item?.id,level:state.level},items());
   const label=rewardLabel(state.reward),recent=deliveredRecently();
   state.busy=true;state.expiresAt=null;state.rows=parsed.names.map(name=>({name,status:'working'}));draw();
   for(const row of state.rows){
    try{
     const character=await api('/api/character?'+new URLSearchParams({name:row.name}));
     row.name=character?.character?.name??row.name;
     const earlier=recent.find(entry=>entry.name.toLowerCase()===row.name.toLowerCase()&&entry.reward===label);
     const plan=earlier?{skip:`Ya recibió ${label} desde esta pantalla a las ${new Date(earlier.at).toLocaleTimeString('es',{hour:'2-digit',minute:'2-digit'})}. Si de verdad corresponde otra vez, entrégalo desde su ficha.`}:compensationRequest(state.reward,character);
     if(plan.skip){row.status='skipped';row.message=plan.skip;}
     else{const preview=await api('/api/preview',plan.body);row.id=preview.id;row.title=preview.title;const ends=Date.parse(preview.expiresAt);if(Number.isFinite(ends)&&(!state.expiresAt||ends<state.expiresAt))state.expiresAt=ends;row.before=plan.before;row.after=plan.after;row.status='ready';}
    }catch(error){row.status='skipped';row.message=/not found/i.test(error.message)?'No existe un personaje con ese nombre.':error.message;}
    draw();
   }
  }catch(error){state.error=error.message;state.rows=[];}
  state.busy=false;draw();
  if(state.expiresAt)setTimeout(()=>{if(!state.busy)draw();},Math.max(0,state.expiresAt-Date.now())+500);
 }
 async function apply(){
  state.busy=true;state.error='';
  if(state.expiresAt!==null&&state.expiresAt<=Date.now()){state.busy=false;draw();return;}
  for(const row of state.rows)if(row.status==='ready')row.status='pending';
  draw();
  for(const row of state.rows){
   if(row.status!=='pending')continue;
   row.status='working';draw();
   try{
    const done=await api('/api/apply',{id:row.id});
    const resolved=done?.operation?.status==='resolved';
    row.status='applied';row.message=resolved?'':'Enviado; la lectura de comprobación sigue pendiente en Historial.';
    rememberDelivery(row.name,rewardLabel(state.reward));
   }catch(error){
    if(error.notSent){
     // Refused before anything reached OpenMU: the character keeps its place for a later try.
     row.status='pending';row.message='No se envió: '+error.message;continue;
    }
    // Sent but without a verifiable receipt: stop, because that operation must be checked first.
    row.status='failed';row.message=error.message;
    state.error='Se detuvo la entrega. Revisa Historial antes de repetir; los personajes sin enviar no recibieron nada.';
    break;
   }
   draw();
  }
  for(const row of state.rows)if(row.status==='working')row.status='pending';
  state.busy=false;draw();
 }
 // Deliveries made from this browser in the last 24 hours, so a reload or a pasted list cannot pay twice by accident.
 const STORE='studio-compensation-delivered';
 function deliveredRecently(){
  try{const rows=JSON.parse(doc.defaultView.localStorage.getItem(STORE)??'[]');return Array.isArray(rows)?rows.filter(row=>typeof row?.name==='string'&&typeof row?.reward==='string'&&Date.now()-row.at<86400_000):[];}
  catch{return [];}
 }
 function rememberDelivery(name,reward){
  try{doc.defaultView.localStorage.setItem(STORE,JSON.stringify([...deliveredRecently(),{name,reward,at:Date.now()}].slice(-500)));}catch{}
 }
 doc.defaultView.addEventListener('beforeunload',event=>{if(state.busy&&state.rows.some(row=>row.status==='working'||row.status==='pending')){event.preventDefault();event.returnValue='';}});
 async function addOnline(){
  readForm();state.error='';
  try{
   const names=onlineCharacters(await api('/api/online'));
   const current=parseRecipients(state.recipients).names;
   state.recipients=[...current,...names.filter(n=>!current.some(c=>c.toLowerCase()===n.toLowerCase()))].join('\n');
   state.notice=names.length?`${names.length} conectados añadidos.`:'No hay personajes conectados con datos en vivo.';
  }catch(error){state.error=error.message;}
  draw();
 }
 root.addEventListener('change',event=>{if(event.target.name==='comp-kind'){readForm();state.kind=event.target.value;draw();}});
 root.addEventListener('click',event=>{
  const t=event.target;
  if(t.closest('[data-comp-review]'))void review();
  else if(t.closest('[data-comp-apply]'))void apply();
  else if(t.closest('[data-comp-online]'))void addOnline();
  else if(t.closest('[data-comp-reset]')){
   // Never offer a second delivery by accident: characters that already received this reward leave the list.
   const delivered=new Set(state.rows.filter(row=>row.status==='applied').map(row=>row.name.toLowerCase())),unsure=state.rows.filter(row=>row.status==='failed').map(row=>row.name);
   for(const name of unsure)delivered.add(name.toLowerCase());
   state.recipients=parseRecipients(state.recipients).names.filter(name=>!delivered.has(name.toLowerCase())).join('\n');
   state.notice=(delivered.size>unsure.length?`Se quitaron de la lista ${delivered.size-unsure.length} personajes que ya recibieron la entrega. `:'')+(unsure.length?`También se quitó ${unsure.join(', ')}: comprueba en Historial si recibió algo antes de volver a añadirlo.`:'');
   state.rows=[];state.reward=null;state.error='';draw();}
  else if(t.closest('[data-comp-quick]')){readForm();state.itemText=t.closest('[data-comp-quick]').dataset.compQuick;draw();}
  else if(t.closest('[data-studio-recheck]'))void loadCatalog();
 });
 async function loadCatalog(){
  try{state.catalog=await api('/api/catalog');state.signIn=0;}catch(error){if(!state.signIn)state.error=error.message;}
  draw();
 }
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 draw();void loadCatalog();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);};
}

if(typeof document!=='undefined'&&document.getElementById('compensation-root'))mountCompensation(document.getElementById('compensation-root'));
