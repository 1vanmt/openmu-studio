import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {refusedBeforeSending,MAX_RECIPIENTS,COIN_TYPES,parseRecipients,onlineCharacters,onlineAccounts,readReward,compensationRequest,rewardLabel,compensationSummary,liveZenChange,coinRecipients,coinRequest,coinChange,campaignId,ledgerTarget} from './compensation-model.js';

const QUICK_ITEMS=[[14,13],[14,14],[12,15],[14,16],[14,22]];
const STATUS={ready:['Listo','Ready','good'],skipped:['Omitido','Skipped','muted'],pending:['Sin enviar','Not sent','muted'],applied:['Entregado','Delivered','good'],failed:['Revisar','Check','bad'],working:['Enviando…','Sending…','muted']};

export function mountCompensation(root,{fetcher=fetch,doc=root.ownerDocument}={}){
 const lang=()=>studioLanguage(doc),hostname=doc.defaultView.location.hostname,L=(es,en)=>lang()==='en'?en:es;
 // Some messages are kept in both languages, so they follow a later language switch.
 const both=(es,en)=>({es,en}),shown=value=>value&&typeof value==='object'?(lang()==='en'?value.en:value.es):value??'';
 const state={catalog:null,catalogStatus:0,recipients:'',kind:'zen',amount:'',coinType:'WCoinC',itemText:'',level:'',reward:null,rows:[],busy:false,expiresAt:null,error:'',notice:'',signIn:0};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'compensation',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-comp-topbar></span></div><div class="history-content home-content" data-comp-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-comp-content]'),topbar=root.querySelector('[data-comp-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 const items=()=>Array.isArray(state.catalog?.items)?state.catalog.items:[];
 const itemKey=item=>`${item.name} · ${item.group}/${item.number}`;

 function draw(){
  const language=lang(),l=(es,en)=>language==='en'?en:es,title=l('Compensación','Compensation');
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const reviewing=state.rows.length>0,summary=compensationSummary(state.rows),deliverable=summary.ready+summary.pending,locked=state.busy||reviewing,expired=!state.busy&&deliverable>0&&state.expiresAt!==null&&state.expiresAt<=Date.now();
  const quick=QUICK_ITEMS.map(([g,n])=>items().find(i=>i.group===g&&i.number===n)).filter(Boolean);
  const form=`<section class="history-card comp-form"><fieldset ${locked?'disabled':''} aria-label="${title}">
   <label class="comp-field"><span>${state.kind==='coins'?l('Cuentas o personajes','Accounts or characters'):l('Personajes','Characters')} <small>${l(`(uno por línea o separados por comas, hasta ${MAX_RECIPIENTS})`,`(one per line or comma-separated, up to ${MAX_RECIPIENTS})`)}</small></span>
    <textarea data-comp-recipients rows="5" spellcheck="false" autocomplete="off">${esc(state.recipients)}</textarea></label>
   <p class="comp-inline"><button type="button" class="button" data-comp-online>+ ${l('Añadir a todos los conectados','Add everyone online')}</button></p>
   <div class="comp-reward" role="radiogroup" aria-label="${l('Recompensa','Reward')}">
    <label><input type="radio" name="comp-kind" value="zen" ${state.kind==='zen'?'checked':''}> Zen</label>
    <label><input type="radio" name="comp-kind" value="item" ${state.kind==='item'?'checked':''}> Item</label>
    <label><input type="radio" name="comp-kind" value="coins" ${state.kind==='coins'?'checked':''}> WCoin / Goblin Points</label></div>
   ${state.kind==='coins'?`<label class="comp-field"><span>${l('Moneda','Currency')}</span><select data-comp-coin>${Object.entries(COIN_TYPES).map(([value,label])=>`<option value="${value}" ${state.coinType===value?'selected':''}>${esc(label)}</option>`).join('')}</select></label>
    <label class="comp-field"><span>${l('Cantidad que se suma a cada cuenta','Amount added to each account')}</span><input data-comp-amount inputmode="numeric" value="${esc(state.amount)}" placeholder="${l('Escribe la cantidad, p. ej. 500','Type the amount, e.g. 500')}"></label>
    <p class="muted small">${l('WCoin y Goblin Points son de la cuenta: cada cuenta recibe una vez aunque escribas varios de sus personajes. Si un nombre es a la vez cuenta y personaje, se usa la cuenta. Funciona con la cuenta conectada o desconectada.','WCoin and Goblin Points belong to the account: each account receives once even if you list several of its characters. If a name is both an account and a character, the account is used. Works with the account online or offline.')}</p>`
   :state.kind==='zen'?`<label class="comp-field"><span>${l('Zen que se suma a cada personaje','Zen added to each character')}</span><input data-comp-amount inputmode="numeric" value="${esc(state.amount)}" placeholder="${l('Escribe la cantidad, p. ej. 1000000','Type the amount, e.g. 1000000')}"></label>
    <p class="muted small">${l('Se suma al Zen guardado si la cuenta está desconectada, o al Zen en el juego si el personaje está dentro del mapa. En selección de personaje se omite. Nunca pasa del máximo de Zen.','Added to the saved Zen when the account is offline, or to the in-game Zen when the character is on the map. Skipped at character selection. Never above the maximum Zen.')}</p>`
   :`<label class="comp-field"><span>Item</span><input data-comp-item list="comp-items" value="${esc(state.itemText)}" placeholder="Jewel of Bless" autocomplete="off"></label>
    <datalist id="comp-items">${items().map(i=>`<option value="${esc(itemKey(i))}"></option>`).join('')}</datalist>
    ${quick.length?`<p class="comp-inline">${quick.map(i=>`<button type="button" class="activity-chip" data-comp-quick="${esc(itemKey(i))}">${esc(i.name)}</button>`).join('')}</p>`:''}
    <label class="comp-field comp-level"><span>Level</span><input data-comp-level inputmode="numeric" value="${esc(state.level)}" placeholder="0"></label>
    <p class="muted small">${l('Un Item sin Options en el Inventory de cada personaje. Si no hay espacio, OpenMU lo rechaza en la revisión.','One Item without Options in each character’s Inventory. If there is no room, OpenMU refuses it at review.')}</p>`}
   </fieldset></section>`;
  const actions=reviewing
   ?`${expired?`<p class="home-alert" role="alert">${l('Las revisiones vencieron. Pulsa Empezar de nuevo para revisarlas otra vez; no se entregó nada pendiente.','The reviews expired. Select Start over to review again; nothing pending was delivered.')}</p>`:state.expiresAt&&deliverable?`<p class="muted small">${l('Entrega antes de las ','Deliver before ')}${new Date(state.expiresAt).toLocaleTimeString(language,{hour:'2-digit',minute:'2-digit',second:'2-digit'})}.</p>`:''}<p class="comp-actions"><button type="button" class="button primary" data-comp-apply ${state.busy||!deliverable||expired||summary.failed?'disabled':''}>${summary.pending?l(`Entregar a las ${deliverable} que faltan`,`Deliver to the ${deliverable} remaining`):l(`Entregar a ${deliverable}`,`Deliver to ${deliverable}`)}</button> <button type="button" class="button" data-comp-reset ${state.busy?'disabled':''}>${l('Empezar de nuevo','Start over')}</button></p>`
   :`<p class="comp-actions"><button type="button" class="button primary" data-comp-review ${state.busy?'disabled':''}>${l('Revisar','Review')}</button></p>`;
  const table=reviewing?`<section class="history-card"><h2 class="comp-title">${esc(rewardLabel(state.reward))} · ${l(`${summary.ready} listos, ${summary.skipped} omitidos`,`${summary.ready} ready, ${summary.skipped} skipped`)}${summary.applied||summary.failed?` · ${l(`${summary.applied} entregados, ${summary.failed} por revisar`,`${summary.applied} delivered, ${summary.failed} to check`)}`:''}</h2>
   <table class="comp-table"><thead><tr><th>${state.reward?.kind==='coins'?l('Cuenta','Account'):l('Personaje','Character')}</th><th>${l('Cambio','Change')}</th><th>${l('Estado','Status')}</th></tr></thead><tbody>${state.rows.map(row=>{
    const [es,en,tone]=STATUS[row.status];
    const unit=state.reward?.kind==='coins'?COIN_TYPES[state.reward.coinType]:'Zen';
    const change=row.before!==undefined?`${row.before.toLocaleString('es')} → ${row.after.toLocaleString('es')} ${unit}${row.live?l(' (en el juego)',' (in game)'):''}`:row.title??'';
    const link=row.accountId?`/studio/?${new URLSearchParams({account:row.name}).toString()}`:`/studio/activity/?${new URLSearchParams({character:row.name}).toString()}`;
    const via=row.from&&row.from.some(name=>name.toLowerCase()!==row.name.toLowerCase())?` <span class="muted small">(${esc(row.from.join(', '))})</span>`:'';
    return `<tr><td><a class="plain-link" href="${esc(link)}">${esc(row.name)}</a>${via}</td><td>${esc(change)}</td><td><span class="activity-state ${tone}">${language==='en'?en:es}</span>${row.message?` <span class="muted small">${esc(shown(row.message))}</span>`:''}${row.release?` <button type="button" class="button ghost" data-comp-release="${state.rows.indexOf(row)}">${l('Liberar reserva','Release claim')}</button>`:''}</td></tr>`;}).join('')}</tbody></table>
   <p class="muted small">${l('Cada entrega es una operación propia en Actividad e Historial. Las revisiones vencen en 4 minutos; si vencen, empieza de nuevo.','Each delivery is its own operation in Activity and History. Reviews expire after 4 minutes; if they do, start over.')}</p></section>`:'';
  const head=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Zen, Items, WCoin o Goblin Points para muchos jugadores','Zen, Items, WCoin or Goblin Points for many players')}</p><h1>${title}</h1><p>${l('Revisa la lista completa antes de entregar. Studio envía un cambio por personaje (o por cuenta, para WCoin y Goblin Points) y comprueba cada uno.','Review the whole list before delivering. Studio sends one change per character (or per account, for WCoin and Goblin Points) and checks each one.')}</p></div></header>`;
  const notes=(state.signIn?studioSignInNotice(state.signIn,hostname,(es,en)=>l(es,en)):'')
   +(shown(state.error)?`<p class="home-alert" role="alert">${esc(shown(state.error))}</p>`:'')+(shown(state.notice)?`<p class="muted" role="status">${esc(shown(state.notice))}</p>`:'');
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
  if(q('[data-comp-coin]'))state.coinType=q('[data-comp-coin]').value;
 }
 // An exact account name wins; otherwise the account that owns a character with that exact name.
 async function resolveAccount(entry){
  try{const account=await api('/api/account?'+new URLSearchParams({name:entry}));if(account?.id&&account?.loginName)return {entry,account:{id:account.id,loginName:account.loginName},via:'account'};}
  catch(error){if(!/not found|no existe|404/i.test(error.message))return {entry,account:null,error:error.message};}
  try{
   const page=await api('/api/accounts?'+new URLSearchParams({q:entry}));
   for(const candidate of (Array.isArray(page?.items)?page.items:[]).slice(0,5)){
    const account=await api('/api/account?'+new URLSearchParams({name:candidate.loginName}));
    if(Array.isArray(account?.characters)&&account.characters.some(c=>typeof c?.name==='string'&&c.name.toLowerCase()===entry.toLowerCase()))return {entry,account:{id:account.id,loginName:account.loginName},via:'character'};
   }
  }catch(error){return {entry,account:null,error:error.message};}
  return {entry,account:null};
 }
 async function reviewCoins(parsed){
  const label=rewardLabel(state.reward),recent=deliveredRecently(),ledger=await loadLedger();
  state.busy=true;state.expiresAt=null;state.rows=parsed.names.map(name=>({name,status:'working'}));draw();
  const resolved=[];
  for(const name of parsed.names)resolved.push(await resolveAccount(name));
  const {accounts,skipped}=coinRecipients(resolved,lang());
  state.rows=[...accounts.map(account=>({name:account.loginName,accountId:account.accountId,from:account.from,status:'working'})),...skipped.map(row=>({name:row.name,status:'skipped',message:row.message}))];
  draw();
  for(const row of state.rows){
   if(row.status!=='working')continue;
   const earlierAt=earlierDelivery(recent.find(entry=>entry.name.toLowerCase()==='account:'+row.name.toLowerCase()&&entry.reward===label)?.at,ledger.get(ledgerTarget('account',row.name)));
   if(earlierAt){row.status='skipped';row.release=claimedRelease(ledger,ledgerTarget('account',row.name));row.message=L(`Ya recibió ${label} (o se está entregando) a las ${clock(earlierAt)}. Si de verdad corresponde otra vez, ajústalo desde Cash Shop.`,`Already received ${label} (or it is being delivered) at ${clock(earlierAt)}. If it really applies again, adjust it from Cash Shop.`);draw();continue;}
   try{
    row.operationId=doc.defaultView.crypto.randomUUID();
    const preview=await api('/api/studio-cash-shop/coins',coinRequest(state.reward,row,row.operationId));
    const change=coinChange(preview,state.reward,row,lang());
    row.token=preview.confirmationToken;row.before=change.before;row.after=change.after;row.live=change.online;row.status='ready';
    const ends=Date.parse(preview.expiresAt);if(Number.isFinite(ends)&&(!state.expiresAt||ends<state.expiresAt))state.expiresAt=ends;
   }catch(error){row.status='skipped';row.message=error.message;}
   draw();
  }
 }
 async function review(){
  readForm();state.error='';state.notice='';
  try{
   const parsed=parseRecipients(state.recipients);
   if(parsed.invalid.length)throw new Error(L('Nombres no válidos: ','Invalid names: ')+parsed.invalid.slice(0,5).join(', '));
   if(parsed.overLimit)throw new Error(L(`Máximo ${MAX_RECIPIENTS} personajes por entrega.`,`At most ${MAX_RECIPIENTS} characters per delivery.`));
   if(!parsed.names.length)throw new Error(L('Escribe al menos un personaje.','Enter at least one character.'));
   if(parsed.duplicates.length)state.notice=L('Se repetían y se revisan una sola vez: ','Repeated and reviewed only once: ')+parsed.duplicates.slice(0,5).join(', ')+'.';
   const item=items().find(i=>itemKey(i)===state.itemText.trim())??items().find(i=>i.name.toLowerCase()===state.itemText.trim().toLowerCase());
   state.reward=readReward({kind:state.kind,amount:state.amount,itemId:item?.id,level:state.level,coinType:state.coinType},items(),lang());
   if(state.reward.kind==='coins'){await reviewCoins(parsed);state.busy=false;draw();if(state.expiresAt)setTimeout(()=>{if(!state.busy)draw();},Math.max(0,state.expiresAt-Date.now())+500);return;}
   const label=rewardLabel(state.reward),recent=deliveredRecently(),ledger=await loadLedger();
   state.busy=true;state.expiresAt=null;state.rows=parsed.names.map(name=>({name,status:'working'}));draw();
   for(const row of state.rows){
    try{
     const character=await api('/api/character?'+new URLSearchParams({name:row.name}));
     row.name=character?.character?.name??row.name;
     const earlierAt=earlierDelivery(recent.find(entry=>entry.name.toLowerCase()===row.name.toLowerCase()&&entry.reward===label)?.at,ledger.get(ledgerTarget('character',row.name)));
     const plan=earlierAt?{skip:L(`Ya recibió ${label} (o se está entregando) a las ${clock(earlierAt)}. Si de verdad corresponde otra vez, entrégalo desde su ficha.`,`Already received ${label} (or it is being delivered) at ${clock(earlierAt)}. If it really applies again, deliver it from its sheet.`)}:compensationRequest(state.reward,character,lang());
     if(plan.skip){row.status='skipped';row.message=plan.skip;if(earlierAt)row.release=claimedRelease(ledger,ledgerTarget('character',row.name));}
     else{const preview=await api('/api/preview',plan.body);row.id=preview.id;row.title=preview.title;const ends=Date.parse(preview.expiresAt);if(Number.isFinite(ends)&&(!state.expiresAt||ends<state.expiresAt))state.expiresAt=ends;
      const live=plan.live?liveZenChange(preview,state.reward.amount,lang()):null;row.before=live?live.before:plan.before;row.after=live?live.after:plan.after;row.live=!!live;row.status='ready';}
    }catch(error){row.status='skipped';row.message=/not found/i.test(error.message)?L('No existe un personaje con ese nombre.','No character has that name.'):error.message;}
    draw();
   }
  }catch(error){state.error=error.message;state.rows=[];}
  state.busy=false;draw();
  if(state.expiresAt)setTimeout(()=>{if(!state.busy)draw();},Math.max(0,state.expiresAt-Date.now())+500);
 }
 async function apply(){
  state.busy=true;state.error='';
  if(state.expiresAt!==null&&state.expiresAt<=Date.now()){state.busy=false;draw();return;}
  // Rows "not sent" from an earlier run are tried again here; their old note is dropped.
  for(const row of state.rows){if(row.status==='ready')row.status='pending';if(row.status==='pending')row.message='';}
  draw();
  const campaign=campaignId(state.reward);
  for(const row of state.rows){
   if(row.status!=='pending')continue;
   row.status='working';draw();
   const target=ledgerTarget(row.accountId?'account':'character',row.name);
   let claimed=false;
   try{
    // The server keeps a record per reward and target, so another browser cannot send the same delivery.
    try{await api('/api/studio-compensation/claim',{campaign,target});claimed=true;}
    catch(error){
     if(error.status===409){row.status='skipped';row.message=error.message;continue;}
     throw Object.assign(error,{notSent:true});
    }
    if(row.accountId){
     const done=await api('/api/studio-cash-shop/coins',coinRequest(state.reward,row,row.operationId,{apply:true,confirmationToken:row.token}));
     if(done?.status!=='applied')throw new Error(L('OpenMU no confirmó el ajuste. Revisa Auditoría antes de repetir.','OpenMU did not confirm the change. Check Audit before repeating.'));
     row.status='applied';row.message=done.saved===false?L('Aplicado en el juego, pero OpenMU aún no pudo guardarlo: se guardará con el próximo guardado de la cuenta. No lo repitas.','Applied in the game, but OpenMU could not save it yet: the account’s next save stores it. Do not repeat it.')
      :done.historyRecorded===false?L('Aplicado; el movimiento no quedó en la lista de Cash Shop (sí en Auditoría).','Applied; the movement is not in the Cash Shop list (it is in Audit).'):'';
     rememberDelivery('account:'+row.name,rewardLabel(state.reward));
    }else{
     const done=await api('/api/apply',{id:row.id});
     const resolved=done?.operation?.status==='resolved';
     row.status='applied';row.message=done?.notSaved?L('Aplicado en el juego, pero OpenMU aún no pudo guardarlo: se guardará con el próximo guardado del personaje. No lo repitas.','Applied in the game, but OpenMU could not save it yet: the character’s next save stores it. Do not repeat it.')
      :resolved?'':L('Enviado; la lectura de comprobación sigue pendiente en Historial.','Sent; the check read is still pending in History.');
     rememberDelivery(row.name,rewardLabel(state.reward));
    }
    try{await api('/api/studio-compensation/confirm',{campaign,target});}catch{/* the claim already blocks a repeat */}
   }catch(error){
    const release=async()=>{if(claimed)try{await api('/api/studio-compensation/release',{campaign,target});}catch{/* the claim keeps blocking: safe */}};
    if(error.status===401){
     // The session ended before anything reached OpenMU: sign in again and continue with the rest.
     await release();
     row.status='pending';row.message=L('No se envió: tu sesión terminó.','Not sent: your session ended.');
     state.error=L('Tu sesión terminó. Inicia sesión de nuevo y pulsa Entregar para continuar con las que faltan; no se envió nada de lo pendiente.','Your session ended. Sign in again and select Deliver to continue with the remaining ones; nothing pending was sent.');
     break;
    }
    if(row.accountId&&[400,409,428].includes(error.status)){
     // OpenMU refused it without changing the balance; that account can be reviewed again later.
     await release();
     row.status='skipped';row.message=L('No se aplicó: ','Not applied: ')+error.message;continue;
    }
    if(refusedBeforeSending(error)){
     // Refused before anything reached OpenMU: the character keeps its place for a later try.
     await release();
     row.status='pending';row.message=L('No se envió: ','Not sent: ')+error.message;continue;
    }
    // Sent but without a verifiable receipt: stop, because that operation must be checked first. The claim stays.
    row.status='failed';row.message=error.message;
    state.error=L('Se detuvo la entrega. Revisa Historial antes de repetir; los personajes sin enviar no recibieron nada.','Delivery stopped. Check History before repeating; the characters not yet sent received nothing.');
    break;
   }
   draw();
  }
  for(const row of state.rows)if(row.status==='working')row.status='pending';
  state.busy=false;draw();
 }
 // A claim that never became delivered: the send may have happened or not, so releasing it is the admin's decision after checking History.
 const claimedRelease=(ledger,target)=>ledger.claimed?.has(target)?{campaign:campaignId(state.reward),target}:null;
 const clock=at=>new Date(at).toLocaleTimeString(lang()==='en'?'en-US':'es',{hour:'2-digit',minute:'2-digit'});
 const earlierDelivery=(...times)=>times.filter(Number.isFinite).sort((a,b)=>b-a)[0]??null;
 // Rows the server already holds for this reward (another browser, or a delivery still being checked).
 async function loadLedger(){
  try{const data=await api('/api/studio-compensation/ledger?'+new URLSearchParams({campaign:campaignId(state.reward)}));const entries=Array.isArray(data?.entries)?data.entries:[],map=new Map(entries.map(row=>[row.target,row.at]));map.claimed=new Set(entries.filter(row=>row.state==='claimed').map(row=>row.target));return map;}
  catch{return new Map();}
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
 async function releaseClaim(row){
  if(!row?.release||state.busy)return;
  const ask=doc.defaultView.confirm(L(`¿Liberar la reserva de ${row.name}? Hazlo solo después de comprobar en Historial que NO recibió esta entrega; si la recibió, volverá a recibirla. Queda registrado.`,`Release the claim for ${row.name}? Only do this after checking History that it did NOT receive this delivery; if it did, it will receive it again. This is logged.`));
  if(!ask)return;
  try{
   await api('/api/studio-compensation/release',row.release);
   row.release=null;row.message=L('Reserva liberada. Pulsa Empezar de nuevo y revisa otra vez para entregarla.','Claim released. Select Start over and review again to deliver it.');
  }catch(error){state.error=error.message;}
  draw();
 }
 async function addOnline(){
  readForm();state.error='';
  try{
   const page=await api('/api/online'),names=state.kind==='coins'?onlineAccounts(page):onlineCharacters(page);
   const current=parseRecipients(state.recipients).names;
   state.recipients=[...current,...names.filter(n=>!current.some(c=>c.toLowerCase()===n.toLowerCase()))].join('\n');
   state.notice=names.length?L(`${names.length} conectados añadidos.`,`${names.length} online added.`):state.kind==='coins'?L('No hay cuentas conectadas con datos en vivo.','No online accounts with live data.'):L('No hay personajes conectados con datos en vivo.','No online characters with live data.');
  }catch(error){state.error=error.message;}
  draw();
 }
 root.addEventListener('change',event=>{if(event.target.name==='comp-kind'){readForm();state.kind=event.target.value;draw();}});
 root.addEventListener('click',event=>{
  const t=event.target;
  if(t.closest('[data-comp-review]'))void review();
  else if(t.closest('[data-comp-apply]'))void apply();
  else if(t.closest('[data-comp-online]'))void addOnline();
  else if(t.closest('[data-comp-release]'))void releaseClaim(state.rows[Number(t.closest('[data-comp-release]').dataset.compRelease)]);
  else if(t.closest('[data-comp-reset]')){
   // Never offer a second delivery by accident: characters that already received this reward leave the list.
   // For WCoin and Goblin Points, also drop the characters that led to a delivered account.
   const delivered=new Set(state.rows.filter(row=>row.status==='applied').flatMap(row=>[row.name,...(row.from??[])]).map(name=>name.toLowerCase())),unsure=state.rows.filter(row=>row.status==='failed').flatMap(row=>[row.name,...(row.from??[]).filter(name=>name.toLowerCase()!==row.name.toLowerCase())]);
   for(const name of unsure)delivered.add(name.toLowerCase());
   state.recipients=parseRecipients(state.recipients).names.filter(name=>!delivered.has(name.toLowerCase())).join('\n');
   state.notice=(delivered.size>unsure.length?L(`Se quitaron de la lista ${delivered.size-unsure.length} personajes que ya recibieron la entrega. `,`${delivered.size-unsure.length} characters that already received the delivery were removed from the list. `):'')+(unsure.length?L(`También se quitó ${unsure.join(', ')}: comprueba en Historial si recibió algo antes de volver a añadirlo.`,`${unsure.join(', ')} was also removed: check History to see whether it received anything before adding it again.`):'');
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
