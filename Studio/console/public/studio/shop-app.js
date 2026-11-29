import {createShopState,shopItems,editable,selectShopItem,selectCatalogEntry,selectedShopItem,selectedCatalogEntry,catalogPage,capabilityStamp,setEditorValue,editorValues,shopCaption,placeSelection,updateSelected,removeSelected,discardEditor,discardShopDraft,dragPayload,acceptDrag,shopOperations} from './shop-model.js';
import {createShopController,createShopApi,shopLocked,shopNavigationLocked} from './shop-controller.js';
import {renderShops,positionShopTiles} from './shop-panel.js';
import {highlightMerchantMap,positionMerchantMap} from './contemporary.js';
import {buildOccupancy,firstFreeSlot,gridKeySlot,placementStatus} from './shop-geometry.js';
import {bindItemIconFallback} from '../item-icons.js';
import {bindStudioLanguage,studioLanguage,STUDIO_LANGUAGE_EVENT} from './navigation-state.js';
export const SHOP_DRAG_TYPE='application/x-mu-shop-selection';
export function pointerShopSlot(event,grid){const rect=grid.getBoundingClientRect(),x=Math.floor((event.clientX-rect.left)/(rect.width/8)),y=Math.floor((event.clientY-rect.top)/(rect.height/15));return x>=0&&x<8&&y>=0&&y<15?y*8+x:null;}
export function mountShopEditor({root,state=createShopState(),api=createShopApi(),storage=globalThis.sessionStorage,hostname=globalThis.location?.hostname??'127.0.0.1',windowObject=globalThis.window,locationSearch=windowObject?.location?.search??''}={}){
 let controller,disposed=false,capTimer=null,dragging=false,dropInProgress=false,lastOwner=null,reviewOrigin=null,pointer=null,suppressClickUntil=0,pointerFrame=null,merchantFocus=null;const listeners=[];
 const doc=root.ownerDocument;
 bindStudioLanguage(doc);
 const listen=(target,event,handler)=>{target?.addEventListener?.(event,handler);listeners.push(()=>target?.removeEventListener?.(event,handler));};
 const selector=value=>String(value).replace(/["\\]/g,'\\$&');
 function capture(){const active=root.ownerDocument?.activeElement;if(!active||!root.contains(active))return null;const field=active.dataset?.shopField,excellent=active.dataset?.shopExcellent,language=active.dataset?.studioLanguage,key=language?'[data-studio-language="'+language+'"]':active.id?'#'+active.id:field?'[data-shop-field="'+selector(field)+'"]':excellent?'[data-shop-excellent="'+selector(excellent)+'"]':null;return key?{key,start:active.selectionStart,end:active.selectionEnd,queryDraft:active.id==='shop-catalog-query'?active.value:undefined}:null;}
 function draw(){if(disposed)return;controller?.saveNavigation();if(pointer){try{acceptDrag(state,pointer.payload);}catch{cancelPointer('El destino cambió durante el arrastre. Vuelve a elegir el Item.');}return;}if(dragging)return;const focus=capture(),expanded=[...root.querySelectorAll('details[open][data-shop-details]')].map(node=>node.dataset.shopDetails),owner=state.layout?[state.layout.configurationId,state.layout.merchantId,state.layout.storageId].join(':'):null,positions=owner===lastOwner?[...root.querySelectorAll('.shop-offer-list,.shop-inspector,.shop-catalog-results,.shop-directory-list')].map(node=>({className:node.className,identity:node.dataset.shopInspector,top:node.scrollTop})):[];lastOwner=owner;root.innerHTML=renderShops(state,{hostname,language:studioLanguage(doc)});positionMerchantMap(root);if(state.layout)positionShopTiles(root,shopItems(state));for(const image of root.querySelectorAll('.shop-offer-tile img,.shop-catalog-card img'))image.draggable=false;for(const details of root.querySelectorAll('details[data-shop-details]'))if(expanded.includes(details.dataset.shopDetails))details.open=true;for(const node of root.querySelectorAll('.shop-offer-list,.shop-inspector,.shop-catalog-results,.shop-directory-list')){const old=positions.find(position=>position.className===node.className&&position.identity===node.dataset.shopInspector);if(old)node.scrollTop=old.top;}const opened=merchantFocus&&state.layout?.merchantId===merchantFocus&&root.querySelector('#shop-active-title');if(opened){merchantFocus=null;opened.focus();}else if(focus){const target=root.querySelector(focus.key);if(target&&typeof focus.queryDraft==='string')target.value=focus.queryDraft;target?.focus({preventScroll:true});if(focus.start!==null)try{target?.setSelectionRange(focus.start,focus.end);}catch{}}}
 function notice(error){state.error=error?.message??String(error);draw();}
 const run=async action=>{try{await action();}catch(error){notice(error);}};
 function consumeLocation(){if(!locationSearch||!windowObject?.history?.replaceState)return;try{const params=new URLSearchParams(locationSearch);if(!['configurationId','mapDefinitionId','mapScope','merchantId','storageId'].some(key=>params.has(key)))return;windowObject.history.replaceState(windowObject.history.state??null,'',windowObject.location?.pathname??'/studio/shops/');locationSearch='';}catch{}}
 controller=createShopController({api,state,storage,locationSearch,onChange:draw,onError:()=>{}});bindItemIconFallback(root);
 const focusSlot=slot=>{state.focusedSlot=slot;const target=root.querySelector('#shop-cell-'+slot);for(const cell of root.querySelectorAll('[role="gridcell"]'))cell.tabIndex=cell===target?0:-1;target?.focus({preventScroll:true});target?.scrollIntoView({block:'nearest'});};
 const refreshCaps=()=>{clearTimeout(capTimer);const stamp=capabilityStamp(state);capTimer=setTimeout(()=>{if(!disposed&&stamp===capabilityStamp(state))void controller.capabilities();},200);};
 async function chooseSlot(slot){if(!editable(state))return;if(state.placing){if(state.selection?.kind==='catalog')await controller.capabilities();placeSelection(state,slot);controller.invalidate();focusSlot(slot);await controller.capabilities();return;}const grid=buildOccupancy(shopItems(state),state.layout.geometry),id=grid[slot];state.focusedSlot=slot;if(id){selectShopItem(state,id);draw();focusSlot(slot);await controller.capabilities();}else{state.message='Elige Agregar Item o Mover y después selecciona una casilla libre.';draw();focusSlot(slot);}}
 function closeReview(){controller.cancelReview();root.querySelector(reviewOrigin??'#shop-prepare')?.focus({preventScroll:true});}
 listen(root,'input',event=>{const node=event.target;if(node.matches('[data-shop-field]')&&node.type!=='checkbox'&&node.tagName!=='SELECT'){setEditorValue(state,node.dataset.shopField,node.value);draw();refreshCaps();}});
 listen(root,'change',event=>void run(async()=>{const node=event.target;if(node.id==='shop-map-select'){await controller.selectMap(node.value);consumeLocation();return;}if(node.matches('[data-shop-field]')){setEditorValue(state,node.dataset.shopField,node.type==='checkbox'?node.checked:node.dataset.shopField==='fenrirVariant'?node.value||null:node.value);draw();await controller.capabilities();}if(node.matches('[data-shop-excellent]')){const values=editorValues(state),mask=Number(node.dataset.shopExcellent);setEditorValue(state,'excellentOptions',node.checked?Number(values.excellentOptions)|mask:Number(values.excellentOptions)&~mask);draw();await controller.capabilities();}if(node.matches('[data-shop-group]')){if(shopNavigationLocked(state))return;state.catalogGroup=node.value;state.catalogOffset=0;const results=root.querySelector('.shop-catalog-results');if(results)results.scrollTop=0;if(state.selection?.kind==='catalog'&&!catalogPage(state).items.some(entry=>entry.key===state.selection.key)){state.selection=null;state.capabilities=null;state.message='La selección anterior quedó fuera del filtro. Elige otro Item visible.';}draw();}}));
 listen(root,'submit',event=>{const form=event.target.closest('[data-shop-form]');if(!form)return;event.preventDefault();void run(async()=>{if(shopNavigationLocked(state))return;const values=Object.fromEntries(new FormData(form));if(form.dataset.shopForm==='directory'){await controller.directory(String(values.query??''),0);return;}if(form.dataset.shopForm==='catalog'){if(!state.catalog){await controller.searchCatalog(values.query??'');return;}state.catalogQuery=String(values.query??'').slice(0,60);state.catalogOffset=0;if(state.selection?.kind==='catalog'&&!catalogPage(state).items.some(entry=>entry.key===state.selection.key)){state.selection=null;state.capabilities=null;state.message='El filtro cambió. Elige un Item de los resultados actuales.';}draw();return;}if(form.dataset.shopForm==='item'){updateSelected(state);controller.invalidate();state.message='Valores añadidos al borrador. Revisa el conjunto antes de guardar.';draw();await controller.capabilities();}});});
 listen(root,'click',event=>{
   if(event.target.closest('[data-studio-recheck]')){
   // This notice is only available before any store or draft has been opened.
   windowObject?.location?.reload();
   return;
  }
  const zoom=event.target.closest('[data-shop-atlas-zoom]');
  if(!zoom)return;
  const atl=zoom.closest('.studio-atlas'),zoomed=!atl.hasAttribute('data-zoomed');
  atl.toggleAttribute('data-zoomed',zoomed);
  zoom.setAttribute('aria-pressed',String(zoomed));
  zoom.textContent=zoomed?zoom.dataset.zoomOut:zoom.dataset.zoomIn;
 });
 listen(root,'focusin',event=>highlightMerchantMap(root,event.target));
 listen(root,'focusout',event=>highlightMerchantMap(root,event.relatedTarget));
 listen(root,'pointerover',event=>highlightMerchantMap(root,event.target));
 listen(root,'pointerout',event=>highlightMerchantMap(root,event.relatedTarget??doc.activeElement));
 listen(root,'click',event=>{if(Date.now()<suppressClickUntil&&event.detail!==0){event.preventDefault();return;}const cell=event.target.closest('[data-shop-slot]');if(cell&&state.layout){event.preventDefault();if(!dropInProgress)void run(()=>chooseSlot(Number(cell.dataset.shopSlot)));return;}const node=event.target.closest('[data-shop-action]');if(!node)return;event.preventDefault();void run(async()=>{const action=node.dataset.shopAction;if(action==='cancel-review'){closeReview();return;}if(action==='apply'){await controller.apply();return;}if(action==='reconcile'){await controller.reconcile();return;}if(shopNavigationLocked(state))return;if(action==='maps-refresh'){await controller.refreshMaps();return;}if(action==='directory-all'){
  await controller.selectMap('all');consumeLocation();
  root.querySelector('#shop-directory-query')?.focus();
 }if(action==='directory-clear'){
  await controller.directory('',0);
  root.querySelector(state.mapScope==='all'?'#shop-directory-query':'#shop-directory-title')?.focus();
 }if(action==='merchant'){
  const merchantId=node.dataset.id;merchantFocus=merchantId;
  try{const opened=await controller.openMerchant(merchantId,{closeDirectory:true});if(opened&&!state.error)consumeLocation();}
  finally{if(merchantFocus===merchantId)merchantFocus=null;}
 }if(action==='directory-toggle'){
  state.showDirectory=!state.showDirectory;draw();
  const target=state.layout?(state.showDirectory?'#shop-directory-title':'#shop-change-store'):'#shop-map-select';
  root.querySelector(target)?.focus();
 }if(action==='directory-previous'||action==='directory-next')await controller.directory(state.directoryQuery,Math.max(0,state.directoryOffset+(action==='directory-next'?25:-25)));if(action==='refresh'&&state.layout)await controller.openMerchant(state.layout.merchantId);if(action==='select-item'){selectShopItem(state,node.dataset.id);draw();await controller.capabilities();}if(action==='select-catalog'){selectCatalogEntry(state,node.dataset.key);draw();await controller.capabilities();root.querySelector('#shop-inspector')?.scrollIntoView({block:'nearest'});}if(action==='verify-item'){const target=state.selection?.id,restoreFocus=doc.activeElement===node,checked=await controller.capabilities();if(restoreFocus&&state.selection?.id===target&&doc.activeElement===doc.body)root.querySelector(checked?'#shop-item-level':'#shop-verify-item')?.focus({preventScroll:true});}if(action==='catalog-open'){state.catalogOpen=true;draw();root.querySelector('#shop-catalog-query')?.focus({preventScroll:true});root.querySelector('#shop-catalog')?.scrollIntoView({block:'nearest',behavior:'smooth'});}if(action==='catalog-full'&&!state.catalogLoading){
  if(state.selection?.kind==='catalog'){
   state.selection=null;state.placing=false;state.capabilities=null;state.capabilityKey=null;
  }
  state.catalogOffset=0;
  const loaded=await controller.catalog();
  if(loaded&&state.catalog===loaded&&state.catalogOpen)root.querySelector('#shop-catalog-query')?.focus({preventScroll:true});
 }if(action==='catalog-close'){state.catalogOpen=false;draw();root.querySelector('#shop-catalog-trigger')?.focus({preventScroll:true});}if(action==='catalog-previous'||action==='catalog-next'){state.catalogOffset=Math.max(0,state.catalogOffset+(action==='catalog-next'?25:-25));if(state.selection?.kind==='catalog'&&!catalogPage(state).items.some(entry=>entry.key===state.selection.key)){state.selection=null;state.capabilities=null;state.message='La selección quedó en otra página. Elige un Item visible.';}draw();}if(action==='place'){if(!editable(state))return;state.placing=true;const source=selectedShopItem(state)??selectedCatalogEntry(state);state.focusedSlot=selectedShopItem(state)?.itemSlot??firstFreeSlot(shopItems(state),{...source,id:'new-placement'},state.layout.geometry)??0;draw();focusSlot(state.focusedSlot);}if(action==='remove'){removeSelected(state);controller.invalidate();state.message='Producto retirado del borrador. Todavía no cambió la tienda guardada.';draw();}if(action==='discard-editor'){discardEditor(state);draw();await controller.capabilities();}if(action==='discard'){controller.discardSavedDraft();state.message='Borrador descartado. Se muestra el surtido guardado.';draw();await controller.capabilities();}if(action==='prepare'){reviewOrigin='#shop-prepare';await controller.prepare();if(state.phase==='review')root.querySelector('#shop-confirm')?.focus();}});});
 listen(root,'keydown',event=>{if(event.key==='Escape'&&pointer){event.preventDefault();cancelPointer('Arrastre cancelado. El borrador se conserva.');return;}if(state.phase==='review'){if(event.key==='Escape'){event.preventDefault();closeReview();}if(event.key==='Tab'){const controls=[...root.querySelectorAll('.shop-modal button,.shop-modal a,.shop-modal summary')],first=controls[0],last=controls.at(-1),active=root.ownerDocument.activeElement;if(event.shiftKey&&active===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&active===last){event.preventDefault();first?.focus();}}return;}if(event.key==='Escape'){if(state.placing){event.preventDefault();state.placing=false;draw();root.querySelector('#shop-place')?.focus({preventScroll:true});}else if(state.catalogOpen){event.preventDefault();state.catalogOpen=false;draw();root.querySelector('#shop-catalog-trigger')?.focus({preventScroll:true});}return;}const cell=event.target.closest('[role="gridcell"]');if(!cell)return;const slot=Number(cell.dataset.shopSlot);if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key)){event.preventDefault();focusSlot(gridKeySlot(slot,event.key,state.layout.geometry));}if(event.key==='Enter'||event.key===' '){event.preventDefault();void run(()=>chooseSlot(slot));}});
 listen(root,'dragstart',event=>{if(pointer){event.preventDefault();return;}const node=event.target.closest('[data-shop-drag]');if(!node||!editable(state)||!event.dataTransfer){event.preventDefault();return;}try{if(node.dataset.shopDrag==='item')selectShopItem(state,node.dataset.id);else selectCatalogEntry(state,node.dataset.key);event.dataTransfer.setData(SHOP_DRAG_TYPE,dragPayload(state));event.dataTransfer.effectAllowed=node.dataset.shopDrag==='catalog'?'copy':'move';dragging=true;}catch(error){event.preventDefault();notice(error);}});
 const clearDrop=()=>{for(const cell of root.querySelectorAll('.shop-drop-good,.shop-drop-bad'))cell.classList.remove('shop-drop-good','shop-drop-bad');};
 listen(root,'dragover',event=>{const grid=event.target.closest('#shop-grid');if(!grid||!editable(state)||!event.dataTransfer?.types.includes(SHOP_DRAG_TYPE))return;event.preventDefault();clearDrop();const slot=pointerShopSlot(event,grid),source=selectedShopItem(state)??selectedCatalogEntry(state);if(slot!==null&&source){const status=placementStatus(shopItems(state),{...source,id:selectedShopItem(state)?.id??'new-placement'},slot,state.layout.geometry);root.querySelector('#shop-cell-'+slot)?.classList.add(status.allowed?'shop-drop-good':'shop-drop-bad');event.dataTransfer.dropEffect=status.allowed?(state.selection.kind==='catalog'?'copy':'move'):'none';}});
 listen(root,'drop',event=>{const grid=event.target.closest('#shop-grid');if(!grid||!event.dataTransfer)return;event.preventDefault();const payload=event.dataTransfer.getData(SHOP_DRAG_TYPE),slot=pointerShopSlot(event,grid);dragging=false;dropInProgress=true;clearDrop();void run(async()=>{try{if(slot===null)throw new Error('Elige una casilla dentro de la tienda.');acceptDrag(state,payload);if(state.selection?.kind==='catalog')await controller.capabilities();acceptDrag(state,payload);placeSelection(state,slot);controller.invalidate();state.focusedSlot=slot;state.message='Posición añadida al borrador. Revisa los cambios antes de guardar.';draw();focusSlot(slot);await controller.capabilities();}finally{dropInProgress=false;draw();}});});
 function releasePointer(record){
  if(record?.node)record.node.draggable=record.draggable;
  try{if(root.hasPointerCapture?.(record.id))root.releasePointerCapture(record.id);}catch{}
  record?.ghost?.remove();root.classList?.remove('shop-pointer-dragging');
  if(pointerFrame!==null){windowObject?.cancelAnimationFrame?.(pointerFrame);pointerFrame=null;}
 }
 function cancelPointer(message){const record=pointer;if(!record)return;pointer=null;dragging=false;releasePointer(record);clearDrop();if(record.active)suppressClickUntil=Date.now()+350;if(message)state.message=message;draw();}
 function pointerFeedback(record){
  const grid=root.querySelector('#shop-grid');clearDrop();const slot=grid?pointerShopSlot({clientX:record.x,clientY:record.y},grid):null,source=selectedShopItem(state)??selectedCatalogEntry(state);
  if(slot!==null&&source){const status=placementStatus(shopItems(state),{...source,id:selectedShopItem(state)?.id??'new-placement'},slot,state.layout.geometry);root.querySelector('#shop-cell-'+slot)?.classList.add(status.allowed?'shop-drop-good':'shop-drop-bad');}
  if(record.ghost){record.ghost.style.left=(record.x+13)+'px';record.ghost.style.top=(record.y+13)+'px';}
 }
 function pointerScroll(){pointerFrame=null;if(!pointer?.active)return;const height=windowObject?.innerHeight??0,delta=pointer.y<70?-14:pointer.y>height-70?14:0;if(delta&&height)windowObject?.scrollBy?.(0,delta);pointerFeedback(pointer);pointerFrame=windowObject?.requestAnimationFrame?.(pointerScroll)??null;}
 listen(root,'pointerdown',event=>{
  const node=event.target.closest('[data-shop-drag]');if(!node||pointer||!editable(state)||event.isPrimary===false||event.button!==0||!Number.isInteger(event.pointerId))return;
  try{if(node.dataset.shopDrag==='item'){selectShopItem(state,node.dataset.id);if(selectedShopItem(state)?.capabilities?.canMove===false)return;}else selectCatalogEntry(state,node.dataset.key);
   pointer={id:event.pointerId,startX:event.clientX,startY:event.clientY,x:event.clientX,y:event.clientY,node,draggable:node.draggable,active:false,payload:dragPayload(state),ghost:null};node.draggable=false;for(const image of node.querySelectorAll?.('img')??[])image.draggable=false;
  }catch(error){notice(error);}
 });
 function movePointer(event){
  const record=pointer;if(!record||event.pointerId!==record.id)return;record.x=event.clientX;record.y=event.clientY;
  try{acceptDrag(state,record.payload);}catch{cancelPointer('El destino cambió durante el arrastre. Vuelve a elegir el Item.');return;}
  if(!record.active&&Math.hypot(record.x-record.startX,record.y-record.startY)<6)return;
  if(!record.active){record.active=true;dragging=true;try{root.setPointerCapture?.(record.id);}catch{cancelPointer('No se pudo iniciar el arrastre. Usa Mover o el teclado.');return;}root.classList?.add('shop-pointer-dragging');const doc=root.ownerDocument;if(doc?.createElement&&root.appendChild){record.ghost=doc.createElement('div');record.ghost.className='shop-pointer-ghost';record.ghost.textContent=shopCaption(selectedShopItem(state)??selectedCatalogEntry(state));root.appendChild(record.ghost);}pointerFrame=windowObject?.requestAnimationFrame?.(pointerScroll)??null;}
  event.preventDefault();pointerFeedback(record);
 }
 listen(root,'pointermove',movePointer);
 function finishPointer(event){
  const record=pointer;if(!record||event.pointerId!==record.id)return;pointer=null;dragging=false;releasePointer(record);clearDrop();if(!record.active)return;
  event.preventDefault();suppressClickUntil=Date.now()+350;const grid=root.querySelector('#shop-grid'),slot=grid?pointerShopSlot(event,grid):null;
  if(slot===null){state.message='Arrastre cancelado fuera de la tienda. El borrador se conserva.';draw();return;}
  dropInProgress=true;void run(async()=>{try{acceptDrag(state,record.payload);if(state.selection?.kind==='catalog')await controller.capabilities();acceptDrag(state,record.payload);placeSelection(state,slot);controller.invalidate();state.focusedSlot=slot;state.message='Posición añadida al borrador. Revisa los cambios antes de guardar.';draw();focusSlot(slot);await controller.capabilities();}finally{dropInProgress=false;draw();}});
 }
 listen(root,'pointerup',finishPointer);
 listen(root,'pointercancel',event=>{if(pointer?.id===event.pointerId)cancelPointer('Arrastre cancelado. El borrador se conserva.');});
 listen(root,'lostpointercapture',event=>{if(pointer?.id===event.pointerId)cancelPointer('Arrastre cancelado. El borrador se conserva.');});
 if(windowObject){
  listen(windowObject,'keydown',event=>{if(event.key==='Escape'&&pointer){event.preventDefault();cancelPointer('Arrastre cancelado. El borrador se conserva.');}});
  listen(windowObject,'pointermove',event=>{if(pointer&&!root.contains(event.target))movePointer(event);});
  listen(windowObject,'pointerup',event=>{if(pointer&&!root.contains(event.target))finishPointer(event);});
  listen(windowObject,'pointercancel',event=>{if(pointer?.id===event.pointerId)cancelPointer('Arrastre cancelado. El borrador se conserva.');});
 }

 listen(root,'dragend',()=>{dragging=false;clearDrop();if(!dropInProgress){draw();void controller.capabilities();}});
 if(windowObject)listen(windowObject,'beforeunload',event=>{let dirty=false;try{dirty=shopOperations(state).length>0;}catch{}if(shopNavigationLocked(state)||state.persistenceError){event.preventDefault();event.returnValue='';}});
 listen(root,'click',event=>{const anchor=event.target.closest('a[href]');if(anchor&&(shopNavigationLocked(state)||state.persistenceError)){event.preventDefault();notice(new Error(state.persistenceError?'No se pudo conservar un borrador. Descártalo antes de salir.':'Cancela la revisión antes de cambiar de pantalla.'));}});
 listen(doc,STUDIO_LANGUAGE_EVENT,()=>{if(!state.review&&state.phase!=='applying')draw();});
 draw();const ready=controller.initialize().then(()=>{if(!disposed){if(state.recovery)listeners.push(controller.bindRecovery(root));if(state.layout&&!state.error)consumeLocation();}});return {state,controller,ready,draw,dispose(){if(pointer)cancelPointer();disposed=true;clearTimeout(capTimer);controller.dispose();for(const remove of listeners)remove();}};
}
if(typeof document!=='undefined'&&document.getElementById('shops-root'))mountShopEditor({root:document.getElementById('shops-root')});
