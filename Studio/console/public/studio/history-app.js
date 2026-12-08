import {createHistoryState,createHistoryController,renderHistory} from './history-model.js';
import {bindStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
import {createRecoveryTools} from './history-recovery.js';

export function createHistoryApi(fetcher=fetch){return async(path,body)=>{const response=await fetcher('/api/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error'});let value;try{value=await response.json();}catch{throw new Error('No se pudo leer la respuesta. Actualiza para comprobar el estado antes de continuar.');}if(!response.ok)throw Object.assign(new Error(value?.error??'No se pudo completar la consulta.'),{status:response.status});return value;};}
export function mountHistory({root,api=createHistoryApi(),storage=globalThis.sessionStorage,windowObject=globalThis.window,state=createHistoryState()}={}){
 let controller,disposed=false,reviewOpened=false,returnFocus='#history-preview';const listeners=[];
 const doc=root.ownerDocument;
 bindStudioLanguage(doc);
 async function changePage(action,button){
  const offset=action==='previous'?Math.max(0,state.offset-20):state.offset+20;
  await controller.refresh(offset);
  if(disposed||(doc.activeElement!==doc.body&&doc.activeElement!==button))return;
  const focusButton=direction=>root.querySelector('[data-history-action="'+direction+'"]:not([disabled])');
  const otherDirection=action==='previous'?'next':'previous';
  (focusButton(action)??focusButton(otherDirection)??root.querySelector('#history-operations-heading'))?.focus({preventScroll:true});
 }
 const listen=(target,type,handler,capture=false)=>{target?.addEventListener(type,handler,capture);listeners.push(()=>target?.removeEventListener(type,handler,capture));};
 const run=async action=>{try{await action();}catch(error){state.error=error?.message??String(error);draw();}};
 function draw(){if(disposed)return;const active=root.ownerDocument?.activeElement,activeId=active?.id&&root.contains(active)?active.id:null,languageFocus=active?.dataset?.studioLanguage,hadReview=reviewOpened;root.innerHTML=renderHistory(state,{hostname:windowObject?.location?.hostname,language:studioLanguage(doc)});const dialog=root.querySelector('#history-review');reviewOpened=!!dialog;if(dialog){dialog.showModal?.();if(state.phase==='idle')root.querySelector('#history-cancel')?.focus();}else if(hadReview){root.querySelector(returnFocus)?.focus();}else if(activeId){root.querySelector('#'+activeId)?.focus({preventScroll:true});}else if(languageFocus){root.querySelector('[data-studio-language="'+languageFocus+'"]')?.focus({preventScroll:true});}}
 controller=createHistoryController({api,state,storage,onChange:draw,language:()=>studioLanguage(doc)});
 const recovery=createRecoveryTools({api,state,draw,language:()=>studioLanguage(doc),afterResolve:async id=>{await controller.refresh();if(state.page?.items.some(row=>row.id===id))await controller.select(id);}});
 const recoveryActions={'manual-review':recovery.manualReview,'manual-apply':recovery.manualApply,'manual-cancel':recovery.manualCancel,'marker-check':recovery.markerCheck,'marker-status':recovery.markerStatus,'marker-clear':recovery.markerClear,'marker-close-review':recovery.closeReview,'marker-close-apply':recovery.closeApply,'marker-close-cancel':recovery.closeCancel};
 // Typed values live in state so a redraw keeps them.
 listen(root,'input',event=>{const field=event.target?.dataset?.historyField;if(field)state.fields[field]=event.target.value;});
 listen(root,'change',event=>{const field=event.target?.dataset?.historyField;if(field)state.fields[field]=event.target.value;});
 listen(root,'click',event=>{const anchor=event.target.closest('a[href]');if(anchor&&(['sending','previewing','reconciling','resolving'].includes(state.phase)||state.review)){event.preventDefault();state.error=studioLanguage(doc)==='en'?'Wait for the review to finish or cancel it before leaving.':'Espera o cancela la revisión antes de cambiar de pantalla.';draw();return;}if(event.target.closest('[data-studio-recheck]')&&!state.review&&state.phase==='idle'){void run(()=>controller.recheckAccess());return;}const button=event.target.closest('[data-history-action]');if(!button||button.disabled)return;event.preventDefault();void run(async()=>{const action=button.dataset.historyAction;if(action==='refresh')await controller.refresh();if(action==='preview'){returnFocus='#history-preview';await controller.preview();}if(action==='cancel')await controller.cancel();if(action==='archive')await controller.archive();if(action==='previous'||action==='next')await changePage(action,button);if(action==='select'){await controller.select(button.dataset.operationId);root.querySelector('#history-operation-heading')?.focus({preventScroll:true});root.querySelector('.history-operation')?.scrollIntoView({block:'nearest'});}if(action==='reconcile')await controller.reconcile();if(Object.hasOwn(recoveryActions,action))await recoveryActions[action]();});});
 listen(root,'cancel',event=>{if(event.target.id!=='history-review')return;event.preventDefault();if(state.phase==='idle')void run(()=>controller.cancel());},true);
 listen(doc,STUDIO_LANGUAGE_EVENT,()=>{if(!state.review&&state.phase!=='sending')draw();});
 listen(windowObject,'beforeunload',event=>{if(state.review||state.phase==='sending'||state.markerError){event.preventDefault();event.returnValue='';}});
 draw();const ready=controller.initialize();return {state,controller,ready,draw,dispose(){disposed=true;controller.dispose();for(const remove of listeners)remove();}};
}
if(typeof document!=='undefined'&&document.getElementById('history-root'))mountHistory({root:document.getElementById('history-root')});
