import {createLogsState,applyView,tailQuery,renderLogs,viewDescription} from './logs-model.js';
import {followDelay,logsAsText,logsFileName} from './logs-export.js';
import {bindStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';

export function createLogsApi(fetcher=fetch){
 return async path=>{
  const response=await fetcher('/api/studio-logs/'+path,{credentials:'same-origin',cache:'no-store',redirect:'error'});
  let value;
  try{value=await response.json();}catch{throw Object.assign(new Error('No se pudo leer la respuesta de registros.'),{status:response.status});}
  if(!response.ok)throw Object.assign(new Error(value?.error??'No se pudo completar la consulta.'),{status:response.status});
  return value;
 };
}

export function mountLogs({root,api=createLogsApi(),windowObject=globalThis.window,state=createLogsState(),timers=globalThis}={}){
 const doc=root.ownerDocument;
 let disposed=false,serial=0,followTimer=null;
 bindStudioLanguage(doc);
 const draw=()=>{
  if(disposed)return;
  const active=doc.activeElement,id=active?.id&&root.contains(active)?active.id:null,name=active?.name&&root.contains(active)?active.name:null;
  root.innerHTML=renderLogs(state,{hostname:windowObject?.location?.hostname,language:studioLanguage(doc)});
  if(id)root.querySelector('#'+id)?.focus({preventScroll:true});
  else if(name)root.querySelector('[name="'+name+'"]')?.focus({preventScroll:true});
 };
 const fail=error=>{state.accessStatus=error?.status===428?428:null;state.error=error?.message??String(error);};
 async function loadFiles(){
  const data=await api('files');
  state.available=data.available!==false;state.files=data.files??[];state.filesTruncated=!!data.truncated;
 }
 async function loadTail(){
  const mine=++serial;
  state.phase='loading';state.error=null;draw();
  try{
   const data=await api('tail?'+tailQuery(state).toString());
   if(mine!==serial||disposed)return;
   state.result=data;state.accessStatus=null;
  }catch(error){if(mine!==serial||disposed)return;fail(error);}
  state.phase='idle';draw();
  // A refresh or new filter can supersede a follow poll in flight; that poll then stops without rescheduling, so keep following here.
  if(state.follow)schedule();
 }
 async function refresh(){
  try{await loadFiles();}catch(error){fail(error);state.files??=[];}
  await loadTail();
 }
 // Follow mode polls the same filtered tail. Memory stays bounded: each answer replaces the previous one (at most 500 entries).
 // It pauses while the tab is hidden and waits longer after each failure.
 const stopTimer=()=>{if(followTimer!==null){timers.clearTimeout(followTimer);followTimer=null;}};
 function schedule(){
  stopTimer();
  if(disposed||!state.follow)return;
  if(doc.hidden){state.followPaused=true;return;}
  state.followPaused=false;
  followTimer=timers.setTimeout(()=>{followTimer=null;void poll();},followDelay(state.followFailures));
 }
 async function poll(){
  if(disposed||!state.follow||doc.hidden){schedule();return;}
  const mine=++serial;
  try{
   const data=await api('tail?'+tailQuery(state).toString());
   if(mine!==serial||disposed||!state.follow)return;
   state.result=data;state.accessStatus=null;state.error=null;state.followFailures=0;state.followedAt=new Date().toISOString();
  }catch(error){
   if(mine!==serial||disposed||!state.follow)return;
   fail(error);state.followFailures++;
   if(error?.status===428||error?.status===400)state.follow=false;
  }
  draw();schedule();
 }
 function setFollow(on){
  state.follow=on;state.followFailures=0;state.followPaused=false;
  if(on)void poll();else{stopTimer();draw();}
 }
 function downloadView(){
  const entries=state.result?.entries??[];
  if(!entries.length||!windowObject?.URL?.createObjectURL)return;
  const blob=new Blob([logsAsText(entries,viewDescription(state))],{type:'text/plain;charset=utf-8'});
  const href=windowObject.URL.createObjectURL(blob),link=doc.createElement('a');
  link.href=href;link.download=logsFileName(state.view==='file'?state.file:null);link.hidden=true;
  doc.body.append(link);link.click();link.remove();
  timers.setTimeout(()=>windowObject.URL.revokeObjectURL(href),1000);
 }
 const listeners=[];
 const listen=(target,type,handler)=>{target?.addEventListener(type,handler);listeners.push(()=>target?.removeEventListener(type,handler));};
 listen(root,'click',event=>{
  const button=event.target.closest('[data-logs-action]');
  if(!button||button.disabled)return;
  event.preventDefault();
  const action=button.dataset.logsAction;
  if(action==='refresh')void refresh();
  if(action==='follow')setFollow(!state.follow);
  if(action==='download-view')downloadView();
  if(action==='errors24'){applyView(state,'errors24');void loadTail();}
  if(action==='open'){applyView(state,'file',button.dataset.file);void loadTail();}
 });
 listen(root,'submit',event=>{
  if(event.target.id!=='logs-filters')return;
  event.preventDefault();
  const form=new FormData(event.target);
  state.level=String(form.get('level')??'');state.text=String(form.get('text')??'');
  state.sinceHours=String(form.get('sinceHours')??'');state.limit=Number(form.get('limit'));
  // Any manual filter leaves the preset errors-24h view; the file selection stays.
  if(state.view==='errors24'&&(state.level!=='error'||state.sinceHours!=='24'||state.text))state.view='file';
  void loadTail();
 });
 listen(doc,STUDIO_LANGUAGE_EVENT,draw);
 listen(doc,'visibilitychange',()=>{if(!state.follow)return;if(doc.hidden){stopTimer();state.followPaused=true;draw();}else{state.followPaused=false;void poll();}});
 draw();
 const ready=refresh();
 return {state,ready,refresh,draw,follow:setFollow,dispose(){disposed=true;stopTimer();for(const remove of listeners)remove();}};
}
if(typeof document!=='undefined'&&document.getElementById('logs-root'))mountLogs({root:document.getElementById('logs-root')});
