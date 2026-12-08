import {createLogsState,applyView,tailQuery,renderLogs} from './logs-model.js';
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

export function mountLogs({root,api=createLogsApi(),windowObject=globalThis.window,state=createLogsState()}={}){
 const doc=root.ownerDocument;
 let disposed=false,serial=0;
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
 }
 async function refresh(){
  try{await loadFiles();}catch(error){fail(error);state.files??=[];}
  await loadTail();
 }
 const listeners=[];
 const listen=(target,type,handler)=>{target?.addEventListener(type,handler);listeners.push(()=>target?.removeEventListener(type,handler));};
 listen(root,'click',event=>{
  const button=event.target.closest('[data-logs-action]');
  if(!button||button.disabled)return;
  event.preventDefault();
  const action=button.dataset.logsAction;
  if(action==='refresh')void refresh();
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
 draw();
 const ready=refresh();
 return {state,ready,refresh,draw,dispose(){disposed=true;for(const remove of listeners)remove();}};
}
if(typeof document!=='undefined'&&document.getElementById('logs-root'))mountLogs({root:document.getElementById('logs-root')});
