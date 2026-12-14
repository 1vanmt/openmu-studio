import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {rulesSections} from './rules-model.js';
import {editorBody,gameDataRequest} from './game-data-model.js';
import {readForm,renderReview,renderRulesEditor} from './game-data-view.js';

export function mountRules(root,{fetcher=fetch,doc=root.ownerDocument}={}){
 const lang=()=>studioLanguage(doc),hostname=doc.defaultView.location.hostname;
 const state={loading:true,status:0,value:null,error:'',editor:null,editError:'',busy:false,review:null};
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
  const l2=(es,en)=>l(es,en);
  const editor=state.editor?`<section class="home-panel"><h2>${l('Editar reglas','Edit rules')}</h2>${state.editError?`<p class="home-alert" role="alert">${esc(state.editError)}</p>`:''}${renderReview(state.review,l2)}${state.review?'':renderRulesEditor(state.editor,l2,state.busy)}</section>`
   :`${state.editError?`<p class="home-alert" role="alert">${esc(state.editError)}</p>`:''}<p><button type="button" class="button primary" data-rules-edit ${state.busy?'disabled':''}>${l('Editar reglas','Edit rules')}</button></p>`;
  content.innerHTML=head+editor+`<div class="rules-grid">${sections.map(section=>`<section class="home-panel rules-card"><h2>${esc(section.title)}</h2><dl>${section.rows.map(([label,value])=>`<div><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>${section.hint?`<p class="rules-hint">${esc(section.hint)}${section.link?` <a class="plain-link" href="${esc(section.link)}">${l('Abrir Plugins','Open Plugins')} →</a>`:''}</p>`:''}</section>`).join('')}</div>
   <p class="muted small rules-foot">${l('Rates, Drops y eventos se editan en Configuración del mundo; el Reset, en Plugins; Monsters, Warps y Gates, en Datos del juego.','Rates, Drops and events are edited in World settings; Reset, in Plugins; Monsters, Warps and Gates, in Game data.')}</p>`;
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
 async function api(path,body){
  const reply=await fetcher(path,body===undefined?{cache:'no-store',credentials:'same-origin',redirect:'error'}:{method:'POST',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await reply.json().catch(()=>null);
  if(!reply.ok)throw new Error(data?.error||`HTTP ${reply.status}`);
  return data;
 }
 async function edit(task){
  state.busy=true;state.editError='';draw();
  try{await task();}catch(error){state.editError=error.message;}
  state.busy=false;draw();
 }
 async function openEditor(){
  const access=await api('/api/world/access'),configurationId=String(access.configurationId).toLowerCase();
  state.editor=await api('/api/world/game-data/rules?'+new URLSearchParams({configurationId,targetId:configurationId}));
  if(!state.editor?.state)throw new Error('OpenMU no devolvió las reglas editables. / OpenMU did not return editable rules.');
  state.review=null;
 }
 async function apply(){
  const review=state.review;
  const done=await api('/api/apply',{id:review.preview.id});
  review.result=done?.operation?.status==='resolved'?(lang()==='en'?'Applied and verified in the saved configuration.':'Aplicado y comprobado en la configuración guardada.'):(lang()==='en'?'Applied; the check read is still pending in History.':'Aplicado; la lectura de comprobación sigue pendiente en Historial.');
 }
 root.addEventListener('click',event=>{
  if(state.busy)return;
  if(event.target.closest('[data-rules-refresh],[data-studio-recheck]'))return void load();
  if(event.target.closest('[data-rules-edit]'))return void edit(openEditor);
  if(event.target.closest('[data-rules-cancel]')){state.editor=null;state.review=null;state.editError='';return void draw();}
  const action=event.target.closest('[data-gd-review]')?.dataset.gdReview;
  if(action==='apply')return void edit(apply);
  if(action==='cancel'){state.review=null;return void draw();}
  if(action==='close'){state.editor=null;state.review=null;return void load();}
 });
 root.addEventListener('submit',event=>{
  const form=event.target;if(form.dataset.gdForm!=='worldGameRules')return;
  event.preventDefault();if(state.busy)return;
  const values=readForm(form);
  void edit(async()=>{
   const body=gameDataRequest(editorBody('worldGameRules',state.editor.configurationId,state.editor,values));
   const preview=await api('/api/preview',body);
   state.review={preview:{...preview,title:lang()==='en'?'Game rules':'Reglas del juego'},body,applying:false,result:'',error:''};
  });
 });
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 void load();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);};
}

if(typeof document!=='undefined'&&document.getElementById('rules-root'))mountRules(document.getElementById('rules-root'));
