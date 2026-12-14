import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {editorBody,gameDataRequest} from './game-data-model.js';
import {esc,gameDataTabs,readForm,renderDrops,renderGates,renderMonsters,renderReview,renderWarps,reviewTitle} from './game-data-view.js';

export function mountGameData(root,{fetcher=fetch,doc=root.ownerDocument,uuid=()=>crypto.randomUUID()}={}){
 const lang=()=>studioLanguage(doc),hostname=doc.defaultView.location.hostname;
 const state={tab:'monsters',access:null,status:0,error:'',busy:false,query:{monsters:'',warps:'',drops:''},offset:{monsters:0,warps:0,drops:0},
  monsters:null,monster:null,warps:null,warp:null,maps:null,gateMap:'',enterGates:null,exitGates:{},exitMap:{},enterGate:null,exitGate:null,drops:null,dropGroup:null,itemDropLevel:null,
  review:null,hostname,mapNames:{},monsterNames:{}};
 root.innerHTML=`<div class="history-shell home-shell">${renderStudioSidebar({active:'gameData',hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-gd-topbar></span></div><div class="history-content home-content" data-gd-content aria-live="polite"></div></main></div>`;
 const content=root.querySelector('[data-gd-content]'),topbar=root.querySelector('[data-gd-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 const t=(es,en)=>lang()==='en'?en:es;

 async function api(path,body){
  const reply=await fetcher(path,body===undefined?{cache:'no-store',credentials:'same-origin',redirect:'error'}:{method:'POST',credentials:'same-origin',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const data=await reply.json().catch(()=>null);
  if(reply.status===401||reply.status===428)state.status=reply.status;
  if(!reply.ok)throw Object.assign(new Error(data?.error||`HTTP ${reply.status}`),{status:reply.status});
  return data;
 }
 const world=(section,params)=>api('/api/world/'+section+'?'+new URLSearchParams({configurationId:state.access.configurationId,...params}));
 const read=(kind,targetId)=>world('game-data/'+kind,{targetId});

 function draw(){
  const title=t('Datos del juego','Game data');
  topbar.textContent='Studio / '+title;doc.title='Mi MU Studio · '+title;
  const head=`<header class="history-heading studio-cover home-heading"><div><p class="home-eyebrow">${t('Configuración guardada en OpenMU','Saved in OpenMU')}</p><h1>${title}</h1><p>${t('Monsters, Warps, Gates y grupos de Drop. Cada cambio se revisa, se aplica una vez y queda auditado.','Monsters, Warps, Gates and Drop groups. Every change is reviewed, applied once and audited.')}</p></div></header>`;
  if(state.status===401||state.status===428){content.innerHTML=head+studioSignInNotice(state.status,hostname,t);return;}
  if(!state.access){content.innerHTML=head+(state.error?`<p class="home-alert" role="alert">${esc(state.error)}</p>`:`<p class="muted" role="status">${t('Consultando OpenMU…','Checking OpenMU…')}</p>`);return;}
  const tabs=`<nav class="tabs" aria-label="${t('Secciones','Sections')}">${gameDataTabs.map(([key,label])=>`<button type="button" data-gd-tab="${key}" aria-pressed="${state.tab===key}">${esc(t(...label))}</button>`).join('')}</nav>`;
  const body=state.tab==='monsters'?renderMonsters(state,t):state.tab==='warps'?renderWarps(state,t):state.tab==='gates'?renderGates(state,t):renderDrops(state,t);
  content.innerHTML=head+tabs+(state.error?`<p class="home-alert" role="alert">${esc(state.error)}</p>`:'')+renderReview(state.review,t)+body;
 }
 async function guarded(task){
  state.busy=true;state.error='';draw();
  try{await task();}catch(error){state.error=error.message;}
  state.busy=false;draw();
 }
 async function loadMaps(){
  if(state.maps)return;
  const page=await world('catalog',{kind:'maps',offset:'0',limit:'100'});
  state.maps=page.items;
  for(const map of page.items)state.mapNames[map.id]=map.number+' · '+map.name;
 }
 async function loadList(kind){
  const params={q:state.query[kind],offset:String(state.offset[kind]),limit:'25'};
  if(kind==='monsters'){state.monsters=await world('monsters',params);for(const row of state.monsters.items)state.monsterNames[row.id]=row.name;}
  else if(kind==='warps')state.warps=await world('game-data-lists/warps',params);
  else state.drops=await world('drops',params);
 }
 async function loadExitGates(prefix,mapDefinitionId){
  state.exitMap[prefix]=mapDefinitionId;
  state.exitGates[prefix]=mapDefinitionId?await world('game-data-lists/exit-gates',{mapDefinitionId}):null;
 }
 async function loadGateMap(mapDefinitionId){
  state.gateMap=mapDefinitionId;state.enterGate=null;state.exitGate=null;
  state.enterGates=mapDefinitionId?await world('gates',{mapDefinitionId,offset:'0',limit:'100'}):null;
  await loadExitGates('list',mapDefinitionId);
 }
 async function open(kind,id){
  if(kind==='monster')state.monster=await read('monster',id);
  else if(kind==='warp'){state.warp=await read('warp',id);await loadMaps();await loadExitGates('warp',state.warp.state?.mapDefinitionId??'');}
  else if(kind==='enter-gate'){state.exitGate=null;state.enterGate=await read('enter-gate',id);await loadMaps();await loadExitGates('enter',state.enterGate.state.targetMapDefinitionId??'');}
  else if(kind==='exit-gate'){state.enterGate=null;state.exitGate=await read('exit-gate',id);}
  else if(kind==='drop-group'){state.itemDropLevel=null;state.dropGroup=await read('drop-group',id);await loadMaps();}
  else if(kind==='item-drop-level')state.itemDropLevel=await read('item-drop-level',id);
 }
 const reads={worldMonster:['monster','monster'],worldWarpEntry:['warp','warp'],worldEnterGate:['enter-gate','enterGate'],worldExitGate:['exit-gate','exitGate'],worldDropGroupRemoval:['drop-group','dropGroup'],worldItemDropLevel:['item-drop-level','itemDropLevel']};
 async function review(action,values){
  const [,key]=reads[action];
  const body=gameDataRequest(editorBody(action,state.access.configurationId,state[key],values));
  const preview=await api('/api/preview',body);
  state.review={preview:{...preview,title:reviewTitle(action,t)},body,applying:false,result:'',error:''};
 }
 async function apply(){
  const current=state.review;if(!current)return;
  current.applying=true;current.error='';draw();
  try{
   const done=await api('/api/apply',{id:current.preview.id});
   current.result=done?.operation?.status==='resolved'?t('Aplicado y comprobado en la configuración guardada.','Applied and verified in the saved configuration.'):t('Aplicado; la lectura de comprobación sigue pendiente en Historial.','Applied; the check read is still pending in History.');
   const [kind,key]=reads[current.body.action];
   if(current.body.action==='worldWarpEntry'){state.warp=current.body.values.mode==='remove'?null:await read(kind,current.body.targetId);await loadList('warps');}
   else if(current.body.action==='worldDropGroupRemoval'){state.dropGroup=await read(kind,current.body.targetId);if(state.dropGroup.state===null)state.dropGroup=null;await loadList('drops');}
   else {state[key]=await read(kind,current.body.targetId);if(current.body.action==='worldExitGate'||current.body.action==='worldEnterGate')await loadGateMap(state.gateMap);}
  }catch(error){current.error=error.message;}
  current.applying=false;draw();
 }
 async function selectTab(tab){
  state.tab=tab;
  if(tab==='gates'){await loadMaps();return;}
  if(!state[tab])await loadList(tab);
 }

 root.addEventListener('click',event=>{
  const target=event.target.closest('button,[data-gd-tab]');if(!target||state.busy)return;
  if(target.dataset.gdTab)return void guarded(()=>selectTab(target.dataset.gdTab));
  if(target.dataset.gdPage){const kind=target.dataset.gdPage;state.offset[kind]=Number(target.dataset.gdOffset);return void guarded(()=>loadList(kind));}
  if(target.dataset.gdOpen)return void guarded(()=>open(target.dataset.gdOpen,target.dataset.gdId));
  if(target.dataset.gdNew==='warp')return void guarded(async()=>{await loadMaps();state.warp={configurationId:state.access.configurationId,targetId:uuid(),state:null,canRename:true,maximumLevel:state.warps?.maximumLevel,maximumZen:state.warps?.maximumZen,nextIndex:state.warps?.nextIndex};state.exitGates.warp=null;});
  if(target.dataset.gdRemove==='worldWarpEntry')return void guarded(()=>review('worldWarpEntry',{mode:'remove'}));
  if(target.dataset.gdUnlink)return void guarded(()=>review('worldDropGroupRemoval',{mode:'unlink',ownerKind:target.dataset.gdUnlink,ownerId:target.dataset.gdOwner}));
  if(target.hasAttribute('data-gd-delete-group'))return void guarded(()=>review('worldDropGroupRemoval',{mode:'delete'}));
  if(target.dataset.gdReview==='apply')return void apply();
  if(['cancel','close'].includes(target.dataset.gdReview)){state.review=null;draw();}
 });
 root.addEventListener('change',event=>{
  const select=event.target;if(state.busy)return;
  if(select.matches('[data-gd-gate-map]'))return void guarded(()=>loadGateMap(select.value));
  if(select.matches('[data-gd-exit-map]'))return void guarded(()=>loadExitGates(select.dataset.gdExitMap,select.value));
 });
 root.addEventListener('submit',event=>{
  event.preventDefault();if(state.busy)return;
  const form=event.target;
  if(form.dataset.gdSearch){const kind=form.dataset.gdSearch;state.query[kind]=String(new FormData(form).get('q')??'').slice(0,60);state.offset[kind]=0;return void guarded(()=>loadList(kind));}
  const action=form.dataset.gdForm;if(!action)return;
  const values=readForm(form);
  if(action==='worldWarpEntry')values.mode=form.dataset.gdMode;
  void guarded(()=>review(action,values));
 });
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 void (async()=>{
  try{state.access=await api('/api/world/access');await loadList('monsters');}
  catch(error){state.error=state.status?'':error.message;}
  draw();
 })();
 draw();
 return ()=>{disposeLanguage?.();doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);};
}

if(typeof document!=='undefined'&&document.getElementById('game-data-root'))mountGameData(document.getElementById('game-data-root'));
