import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {rulesSections} from './rules-model.js';

export function mountRules(root,{fetcher=fetch,doc=root.ownerDocument}={}){
 const lang=()=>studioLanguage(doc),hostname=doc.defaultView.location.hostname;
 const state={loading:true,status:0,value:null,error:''};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'rules',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-rules-topbar></span></div><div class="history-content home-content" data-rules-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-rules-content]'),topbar=root.querySelector('[data-rules-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);

 function draw(){
  const language=lang(),l=(es,en)=>language==='en'?en:es,title=l('Reglas del juego','Game rules');
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const head=`<header class="history-heading studio-cover studio-cover-wizard home-heading"><div><p class="home-eyebrow">${l('Configuración guardada en OpenMU','Saved in OpenMU')}</p><h1>${title}</h1><p>${l('Lo que tus jugadores viven: límites, Party, Zen, Drops, PvP y Reset.','What your players live with: caps, Party, Zen, Drops, PvP and Reset.')}</p></div><button type="button" class="button" data-rules-refresh ${state.loading?'disabled':''}>↻ ${l('Actualizar','Refresh')}</button></header>`;
  if(state.status===401||state.status===428){content.innerHTML=head+studioSignInNotice(state.status,hostname,l);return;}
  if(state.loading){content.innerHTML=head+`<p class="muted" role="status">${l('Consultando OpenMU…','Checking OpenMU…')}</p>`;return;}
  const sections=rulesSections(state.value,language);
  if(!sections){content.innerHTML=head+`<p class="home-alert" role="alert">${esc(state.error||l('OpenMU no devolvió las reglas. Comprueba que está iniciado y actualizado con el parche de Studio.','OpenMU did not return the rules. Make sure it is running with the Studio patch.'))}</p>`;return;}
  content.innerHTML=head+`<div class="rules-grid">${sections.map(section=>`<section class="home-panel rules-card"><h2>${esc(section.title)}</h2><dl>${section.rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${section.hint?`<p class="rules-hint">${esc(section.hint)}${section.link?` <a class="plain-link" href="${esc(section.link)}">${l('Abrir Plugins','Open Plugins')} →</a>`:''}</p>`:''}</section>`).join('')}</div>
   <p class="muted small rules-foot">${l('Solo lectura. Rates, Drops y eventos se editan en Configuración del mundo; el Reset, en Plugins; el resto, por ahora, en el panel de OpenMU.','Read only. Rates, Drops and events are edited in World settings; Reset, in Plugins; the rest, for now, in the OpenMU panel.')}</p>`;
 }
 async function load(){
  state.loading=true;draw();
  try{
   const reply=await fetcher('/api/game-rules',{cache:'no-store',credentials:'same-origin',redirect:'error'});
   state.status=reply.status;const body=await reply.json().catch(()=>null);
   state.value=reply.ok?body:null;state.error=reply.ok?'':body?.error??'';
  }catch{state.status=0;state.value=null;state.error='';}
  state.loading=false;draw();
 }
 root.addEventListener('click',event=>{if(event.target.closest('[data-rules-refresh],[data-studio-recheck]'))void load();});
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 void load();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);};
}

if(typeof document!=='undefined'&&document.getElementById('rules-root'))mountRules(document.getElementById('rules-root'));
