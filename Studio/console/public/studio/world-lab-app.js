import {createLabState,createLabController,createLabGetApi,selectedLabRow,visibleDropRows,contextChoices,setCatalogCategory,setLabDraft,discardLabDraft,localComparison,proposeCatalogOffer,toggleLocalRemoval,discardAssortment} from './world-lab-model.js';
import {renderWorldLab,captureOpenLabDetails,restoreOpenLabDetails} from './world-lab-panel.js';
import {bindItemIconFallback} from '../item-icons.js';
const root=document.getElementById('world-lab-root'),state=createLabState();
let message='',reviewOrigin=null,lastOwner='';
bindItemIconFallback(root);
const css=value=>String(value).replace(/["\\]/g,'\\$&');
const formSelector=form=>'[data-lab-form="'+css(form.dataset.labForm)+'"]'+(form.dataset.id?'[data-id="'+css(form.dataset.id)+'"]':'')+(form.dataset.kind?'[data-kind="'+css(form.dataset.kind)+'"]':'');
function capture(){const active=document.activeElement;if(!active||!root.contains(active))return null;let selector=active.id?'#'+active.id:active.name&&active.closest('[data-lab-form]')?formSelector(active.closest('[data-lab-form]'))+' [name="'+css(active.name)+'"]':null;return selector?{selector,start:active.selectionStart,end:active.selectionEnd}:null;}
function draw(){
 if(state.section==='drops'&&state.page){const rows=visibleDropRows(state);if(!rows.some(row=>row.id===state.selectedId))state.selectedId=rows[0]?.id??null;}
 const focus=capture(),expanded=captureOpenLabDetails(root),owner=JSON.stringify([state.access?.configurationId,state.section,state.npcNumber,state.offset,state.query]),scroll=owner===lastOwner?[...root.querySelectorAll('.lab-table-scroll,.lab-catalog-results,.lab-editor')].map(node=>({top:node.scrollTop,owner:node.dataset.labEditorKey??null})):[];lastOwner=owner;
 root.innerHTML=renderWorldLab(state,{hostname:location.hostname});restoreOpenLabDetails(root,expanded);
 root.querySelectorAll('.lab-table-scroll,.lab-catalog-results,.lab-editor').forEach((node,index)=>{node.scrollTop=(node.dataset.labEditorKey??null)===scroll[index]?.owner?scroll[index].top:0;});
 if(focus){const target=root.querySelector(focus.selector);target?.focus({preventScroll:true});if(focus.start!==null)try{target?.setSelectionRange(focus.start,focus.end);}catch{}}
 if(message){const status=root.querySelector('#lab-live-status');if(status)status.textContent=message;}
}
function notice(value){message=String(value?.message??value);const status=root.querySelector('#lab-live-status');if(status)status.textContent=message;}
const controller=createLabController({api:createLabGetApi(),state,onChange:()=>{if(state.loading||state.catalog.loading||state.choiceLoading.maps||state.choiceLoading.monsters)message='';draw();},onError:notice});
const run=async action=>{try{await action();}catch(error){notice(error);}};
const currentRow=id=>state.page?.items.find(row=>row.id===(id??state.selectedId));
function closeReview(){state.review=null;draw();const origin=reviewOrigin&&root.querySelector(reviewOrigin);origin?.focus({preventScroll:true});origin?.scrollIntoView({block:'nearest'});}
root.addEventListener('input',event=>{
 const field=event.target.closest('[data-lab-field]'),form=field?.closest('[data-lab-form]');if(!form||form.dataset.labForm==='add-offer')return;
 const row=currentRow(form.dataset.id);if(!row)return;setLabDraft(state,row,field.dataset.labKind,field.name,field.value);draw();
});
root.addEventListener('change',event=>run(async()=>{
 const select=event.target;
 if(select.matches('[data-lab-context]')){const kind=select.dataset.labContext,choice=contextChoices(state,kind).find(item=>item.id===select.value)??null;state.context[kind==='maps'?'map':'monster']=choice;state.review=null;draw();}
 if(select.matches('[data-lab-category]')){setCatalogCategory(state,select.value);await controller.search('catalog',state.catalog.query);}
}));
root.addEventListener('submit',event=>{const form=event.target.closest('[data-lab-form]');if(!form)return;event.preventDefault();void run(async()=>{
 const values=Object.fromEntries(new FormData(form)),kind=form.dataset.labForm;
 if(kind==='page-search'){message='';await controller.load(state.section,{query:String(values.query??''),offset:0});return;}
 if(kind==='context-search'){await controller.search(form.dataset.kind,String(values.query??''));return;}
 if(kind==='catalog-search'){await controller.search('catalog',String(values.query??''));return;}
 if(kind==='add-offer'){proposeCatalogOffer(state,form.dataset.catalogKey,values.level);draw();notice('Producto añadido al surtido propuesto. La tienda guardada sigue igual.');return;}
 const row=currentRow(form.dataset.id);if(!row)throw new Error('Elige una entrada de la lectura actual.');
 if(kind==='price')values.priceId=form.dataset.priceId;
 reviewOrigin=formSelector(form)+' button:not([type="button"])';state.review=localComparison(state,row,kind==='offer'?'offer':kind==='chance'?'chance':'price',values);draw();root.querySelector('#lab-review-close')?.focus();
});});
root.addEventListener('click',event=>{const node=event.target.closest('[data-lab-action]');if(!node)return;event.preventDefault();void run(async()=>{
 const action=node.dataset.labAction;
 if(action==='section'){message='';await controller.load(node.dataset.section,{query:'',offset:0,npcNumber:null});}
 if(action==='refresh'){message='';await controller.load(state.section);}
 if(action==='open-shop'){message='';await controller.load('shops',{npcNumber:Number(node.dataset.npc),query:'',offset:0});}
 if(action==='merchants'){message='';await controller.load('shops',{npcNumber:null,query:'',offset:0});}
 if(action==='previous'||action==='next'){message='';await controller.load(state.section,{offset:Math.max(0,state.offset+(action==='next'?25:-25))});}
 if(action==='select')controller.select(node.dataset.id);
 if(action==='clear-context'){if(node.dataset.kind==='map'||node.dataset.kind==='monster')state.context[node.dataset.kind]=null;else state.context={map:null,monster:null};state.review=null;message='';draw();root.querySelector('#lab-drop-filters')?.focus({preventScroll:true});}
 if(action==='open-catalog'){await controller.search('catalog',state.catalog.query);root.querySelector('#lab-catalog-query')?.focus({preventScroll:true});root.querySelector('#lab-catalog')?.scrollIntoView({block:'nearest',behavior:'smooth'});}
 if(action==='close-catalog'){state.catalog.open=false;draw();root.querySelector('#lab-catalog-trigger')?.focus({preventScroll:true});}
 if(action==='catalog-previous'||action==='catalog-next')await controller.search('catalog',state.catalog.query,{offset:Math.max(0,(state.catalog.page?.offset??0)+(action==='catalog-next'?25:-25))});
 if(action==='catalog-select'){state.catalog.selectedKey=node.dataset.key;draw();}
 if(action==='discard-form'){const row=currentRow(node.dataset.id);if(row)discardLabDraft(state,row,node.dataset.kind);draw();notice('Borrador descartado. Se muestran los valores guardados.');}
 if(action==='remove-offer'){toggleLocalRemoval(state,currentRow(node.dataset.id));draw();notice('Sólo cambió el surtido propuesto; no se retiró ninguna oferta del servidor.');}
 if(action==='discard-assortment'){discardAssortment(state);draw();notice('Surtido propuesto descartado. La tienda guardada se conserva.');}
 if(action==='close-review')closeReview();
});});
root.addEventListener('keydown',event=>{
 if(event.key==='Escape'){if(state.review){event.preventDefault();closeReview();}else if(state.catalog.open){state.catalog.open=false;draw();root.querySelector('#lab-catalog-trigger')?.focus();}}
 if(event.key==='Tab'&&state.review){const controls=[...root.querySelectorAll('.lab-modal button,.lab-modal a,.lab-modal input')],first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
});
draw();void controller.initialize();
