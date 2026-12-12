// A Studio session lasts a fixed time. This warns shortly before it ends so unsaved work is not lost.
export const SESSION_WARNING_MS=10*60000;

/** What to tell the admin now. `expiresAt` is epoch milliseconds from /api/session; anything else shows nothing. */
export function sessionExpiryState(expiresAt,now=Date.now(),warningMs=SESSION_WARNING_MS){
 if(!Number.isFinite(expiresAt))return {phase:'none',minutes:0};
 const left=expiresAt-now;
 if(left<=0)return {phase:'expired',minutes:0};
 if(left<=warningMs)return {phase:'warning',minutes:Math.max(1,Math.ceil(left/60000))};
 return {phase:'none',minutes:0};
}

const escapeText=value=>String(value).replace(/[&<>"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[char]);

/** Markup of the notice, or an empty string while there is nothing to say. */
export function sessionExpiryMarkup(state,t){
 if(state.phase==='none')return '';
 const message=state.phase==='expired'
  ?t('Tu sesión de Studio venció. Vuelve a entrar para seguir.','Your Studio session has ended. Sign in again to continue.')
  :t('Tu sesión de Studio vence en '+state.minutes+(state.minutes===1?' minuto':' minutos')+'. Termina lo que estés haciendo y vuelve a entrar.',
   'Your Studio session ends in '+state.minutes+(state.minutes===1?' minute':' minutes')+'. Finish what you are doing and sign in again.');
 return '<p role="alert">'+escapeText(message)+'</p><button type="button" class="button" data-session-reenter>'+escapeText(t('Volver a entrar','Sign in again'))+'</button>';
}

let watching=false;
/** Shows the notice on the page once the session is close to its end. Browser only. */
export function watchSessionExpiry(expiresAt,doc=globalThis.document){
 if(!doc?.body||watching||!Number.isFinite(expiresAt))return;
 watching=true;
 const t=(es,en)=>doc.documentElement.lang==='en'?en:es;
 let box=null,last='';
 const draw=()=>{
  const html=sessionExpiryMarkup(sessionExpiryState(expiresAt),t);
  if(html===last)return;
  last=html;
  if(!html){box?.remove();box=null;return;}
  if(!box){
   box=doc.createElement('aside');
   box.className='studio-session-notice';
   box.setAttribute('aria-label',t('Sesión de Studio','Studio session'));
   box.addEventListener('click',async event=>{
    if(!event.target.closest('[data-session-reenter]'))return;
    // Ending the session first, so the sign-in page really asks for the password again.
    try{await fetch('/api/logout',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});}catch{}
    doc.defaultView.location.assign('/studio/');
   });
   doc.body.append(box);
  }
  box.innerHTML=html;
 };
 draw();
 setInterval(draw,30000);
}
