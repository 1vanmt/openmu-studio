import {variantName,searchEntries,catalogEntries,isVariantBox} from '../item-variants.js';
import {worldReadStatus,worldText} from './world-model.js';
export {worldText};
export const LAB_PAGE_SIZE=25;
export const categoryNames=['Swords','Axes','Maces','Spears','Bows & Crossbows','Staffs','Shields','Helms','Armor','Pants','Gloves','Boots','Wings & Orbs','Pets & Accessories','Consumables & Boxes','Scrolls'];
const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const clone=value=>JSON.parse(JSON.stringify(value));
export function createLabState(){return {section:'shops',access:null,page:null,query:'',offset:0,npcNumber:null,selectedId:null,loading:false,error:null,sequence:0,definitions:[],definitionsError:null,task:'rules',context:{map:null,monster:null},contextReferences:{},choices:{maps:null,monsters:null},choiceQueries:{maps:'',monsters:''},choiceLoading:{maps:false,monsters:false},catalog:{open:false,query:'',page:null,selectedKey:null,loading:false,error:null,group:''},drafts:{},additions:{},removals:{},review:null,loadedAt:null};}
export const labOwner=state=>stable([state.access?.configurationId,state.section,state.npcNumber]);
export const selectedLabRow=state=>state.page?.items?.find(row=>row.id===state.selectedId)??null;
export function contextChoices(state,kind){const rows=state.choices[kind]?.items??[],selected=state.context[kind==='maps'?'map':'monster'];return selected&&!rows.some(row=>row.id===selected.id)?[{...selected,retainedSelection:true},...rows]:rows;}
export const catalogEntryKey=entry=>entry?.key??entry?.id??null;
export const visibleCatalogItems=state=>(state.catalog.page?.items??[]).filter(item=>state.catalog.group===''||state.definitions.find(d=>d.id===item.id)?.group===Number(state.catalog.group));
export function setCatalogCategory(state,group){if(group!==''&&(!/^\d+$/.test(String(group))||Number(group)>15))throw new Error('Categoría no disponible.');state.catalog.group=String(group);const items=visibleCatalogItems(state);if(!items.some(item=>catalogEntryKey(item)===state.catalog.selectedKey))state.catalog.selectedKey=catalogEntryKey(items[0]);}
export const labDraftKey=(state,row,kind)=>stable([labOwner(state),row?.id??'new',kind]);
export function draftValues(state,row,kind,base){const key=labDraftKey(state,row,kind),record=state.drafts[key];if(record&&record.base!==stable(row)){delete state.drafts[key];return clone(base);}return {...base,...record?.values};}
export function setLabDraft(state,row,kind,field,value){const base=stable(row),key=labDraftKey(state,row,kind),old=state.drafts[key];state.drafts[key]={base,values:{...(old?.base===base?old.values:{}),[field]:String(value)}};state.review=null;}
export function discardLabDraft(state,row,kind){delete state.drafts[labDraftKey(state,row,kind)];state.review=null;}
export function hasLabDraft(state,row,kind,base){const values=draftValues(state,row,kind,base);return stable(Object.fromEntries(Object.entries(values).map(([k,v])=>[k,String(v)])))!==stable(Object.fromEntries(Object.entries(base).map(([k,v])=>[k,String(v)])));}
export function offerCaption(state,row){const definition=state.definitions.find(d=>d.id===(row.definitionId??row.id));return variantName({...definition,...row})??worldText(row.name)+' +'+row.level;}
export function optionsSummary(row){
 const current=row.currentOptions,parts=[];
 if(current&&['skill','luck','optionLevel','excellentOptions'].every(k=>Object.hasOwn(current,k))){if(current.skill)parts.push('Skill');if(current.luck)parts.push('Luck');if(current.optionLevel)parts.push('Option '+current.optionLevel);const mask=current.excellentOptions;if(Number.isInteger(mask)&&mask>=0&&mask<=255){if(mask){const count=mask.toString(2).replace(/0/g,'').length;parts.push('Excellent · '+count+(count===1?' Option':' Options'));}}else parts.push('Excellent · valor no informado');if(row.advancedOptions?.ancientSets?.length)parts.push('Ancient');return {known:true,parts:parts.length?parts:['Sin Options estándar activas'],note:'Options leídas de esta oferta.'};}
 if(Array.isArray(row.options)){for(const option of row.options){const name=worldText(option?.name??option);if(name)parts.push(name);}if(typeof row.hasSkill==='boolean'&&row.hasSkill)parts.unshift('Skill');return {known:true,parts:parts.length?parts:['Sin Options listadas'],note:'Sólo se muestran las Options incluidas en la lectura.'};}
 return {known:false,parts:typeof row.hasSkill==='boolean'?[row.hasSkill?'Skill':'Sin Skill']:[],note:'Options no disponibles en la lectura actual. No se asumen valores vacíos.'};
}
export function dropCapabilities(row){const c=row?.capabilities;if(c&&['canEditChance','canEditItems','canAddItem','canRemoveItem','canRemoveLastItem'].every(k=>typeof c[k]==='boolean'))return {available:true,...c};return {available:false,canEditChance:false,canEditItems:false,canAddItem:false,canRemoveItem:false,canRemoveLastItem:false,disabledReason:'La lectura instalada todavía no expone capacidades por tipo de regla.'};}
export function dropConsumers(row){
 if(row.consumers&&Array.isArray(row.consumers.items)&&row.consumers.items.length<=100&&Number.isInteger(row.consumers.total)&&row.consumers.total>=row.consumers.items.length)return {available:true,items:row.consumers.items,total:row.consumers.total,truncated:row.consumers.truncated===true,coverage:row.coverage??row.consumers.coverage??'Usos conocidos de la configuración; personajes y plugins en ejecución no están incluidos.'};
 const items=[...(row.maps??[]).map(m=>({kind:'map',...m})),...(row.monsters??[]).map(m=>({kind:'monster',...m}))];
 return {available:false,items:items.slice(0,100),total:null,truncated:items.length>=100,coverage:'Esta lectura sólo lista mapas y Monsters conocidos. No incluye un inventario completo de consumidores ni usos de cajas o Quests.'};
}
export function dropConditionSummary(row){
 const read=key=>row.conditions&&Object.hasOwn(row.conditions,key)?row.conditions[key]:row[key],minimum=read('minimumMonsterLevel'),maximum=read('maximumMonsterLevel'),itemLevel=read('itemLevel'),restriction=read('monsterRestriction');
 const range=minimum===undefined&&maximum===undefined?'Rango no informado':minimum===null&&maximum===null?'Sin restricción de Level':minimum===null&&Number.isFinite(maximum)?'Hasta Level '+maximum:Number.isFinite(minimum)&&maximum===null?'Desde Level '+minimum:Number.isFinite(minimum)&&Number.isFinite(maximum)?minimum+'–'+maximum:minimum===undefined?'Mínimo no informado · máximo '+(maximum??'sin restricción'):'Mínimo '+(minimum??'sin restricción')+' · máximo no informado';
 const monster=restriction!==undefined?restriction===null?'Sin Monster específico':worldText(restriction.name??restriction):row.monsterNumber===null?'Sin Monster específico':row.monsterNumber===undefined?'Restricción no informada':String(row.monsterNumber);
 return {range,itemLevel:itemLevel===null?'Sin Level fijo':itemLevel===undefined?'Level no informado':String(itemLevel),monster};
}
export function dropTypeLabel(row){return ({None:'Lista de Items',Jewel:'Jewels',Money:'Zen',Excellent:'Excellent',Ancient:'Ancient',RandomItem:'Selección dinámica',SocketItem:'Socket Items'})[row.itemType]??String(row.itemType??'Tipo sin metadata');}
const contextReferenceKey=(state,kind,choice)=>stable([state.access?.configurationId,kind,choice.number,worldText(choice.name)]);
export function rememberContextChoices(state,kind,rows){
 const selected=state.context[kind==='maps'?'map':'monster'];state.contextReferences??={};
 for(const choice of [...rows,...(selected?[selected]:[])]){
  if(!guid(choice.id)||!Number.isInteger(choice.number)||!worldText(choice.name))continue;
  const key=contextReferenceKey(state,kind,choice),id=choice.id.toLowerCase();
  if(!Object.hasOwn(state.contextReferences,key))state.contextReferences[key]=id;
  else if(state.contextReferences[key]!==id)state.contextReferences[key]=null;
 }
}
export function dropReferenceMatches(use,selected,choices=[],knownAmbiguous=false){
 if(!selected||!guid(selected.id))return false;
 if(Object.hasOwn(use,'id'))return guid(use.id)&&use.id.toLowerCase()===selected.id.toLowerCase();
 const label=worldText(selected.name),useLabel=worldText(use.name);
 if(knownAmbiguous||!Number.isInteger(selected.number)||!Number.isInteger(use.number)||!label||!useLabel||selected.number!==use.number||label!==useLabel)return false;
 return !choices.some(choice=>choice.number===selected.number&&worldText(choice.name)===label&&(!guid(choice.id)||choice.id.toLowerCase()!==selected.id.toLowerCase()));
}
export function visibleDropRows(state){const rows=state.page?.items??[];if(!state.context.map&&!state.context.monster)return rows;return rows.filter(row=>dropConsumers(row).items.some(use=>use.kind.toLowerCase().includes('map')&&dropReferenceMatches(use,state.context.map,state.choices.maps?.items,state.context.map&&state.contextReferences?.[contextReferenceKey(state,'maps',state.context.map)]===null)||use.kind.toLowerCase().includes('monster')&&dropReferenceMatches(use,state.context.monster,state.choices.monsters?.items,state.context.monster&&state.contextReferences?.[contextReferenceKey(state,'monsters',state.context.monster)]===null)));}

const integer=(value,min,max,label)=>{const n=Number(value);if(String(value).trim()===''||!Number.isInteger(n)||n<min||n>max)throw new Error(`${label}: introduce un entero entre ${min} y ${max}.`);return n;};
export function localComparison(state,row,kind,values){
 if(!row||!guid(state.page?.configurationId))throw new Error('Actualiza la lectura y elige un destino.');
 const owner=labOwner(state),result={localOnly:true,owner,targetId:row.id,title:worldText(row.name??row.description)||'Regla de Drops',before:{},after:{},notice:'Vista de prueba. Los cambios de esta propuesta no se guardan en el juego.'};
 if(kind==='offer'){result.before={Level:row.level,'Cantidad por compra':row.quantity};result.after={Level:integer(values.level,0,Math.min(15,row.maximumLevel??0),'Level'),'Cantidad por compra':row.quantity===null?null:integer(values.quantity,1,row.maximumQuantity,'Cantidad por compra')};}
 else if(kind==='chance'){const chance=Number(values.chance);if(String(values.chance).trim()===''||!Number.isFinite(chance)||chance<0||chance>100)throw new Error('Introduce una probabilidad de grupo entre 0 y 100%.');result.before={'Probabilidad del grupo':Number((row.chance*100).toPrecision(10))+'%'};result.after={'Probabilidad del grupo':chance+'%'};result.notice+=' No representa la probabilidad final de cada Item.';}
 else if(kind==='price'){const price=row.fixedPrices?.find(p=>p.id===values.priceId);if(!price)throw new Error('El precio fijo no está en la lectura.');result.before={'Precio base compartido':price.price+' Zen'};result.after={'Precio base compartido':integer(values.price,0,3000000000,'Precio')+' Zen'};result.notice+=' Afectaría todas las referencias a esa definición de precio.';}
 else throw new Error('Demostración no disponible.');
 if(stable(result.before)===stable(result.after))throw new Error('El borrador coincide con el valor guardado.');for(const key of Object.keys(result.after))if(stable(result.before[key])===stable(result.after[key])){delete result.before[key];delete result.after[key];}return result;
}
export function addLocalOffer(state,definition,level=0){if(state.section!=='shops'||state.npcNumber===null||!guid(state.page?.configurationId)||!definition||!guid(definition.id))throw new Error('Abre una tienda y elige un Item del catálogo real.');const owner=labOwner(state),entry={localOnly:true,id:'local-'+(++state.sequence),definitionId:definition.id,name:worldText(definition.name),level:integer(level,0,Math.min(15,definition.maxLevel??definition.maximumLevel??15),'Level'),width:definition.width,height:definition.height};entry.caption=offerCaption(state,entry);state.additions[owner]=[...(state.additions[owner]??[]),entry];state.review=null;return entry;}
export function resolveCatalogSelection(state,key){
 const matches=visibleCatalogItems(state).filter(entry=>catalogEntryKey(entry)===key);
 if(matches.length!==1)throw new Error('Elige una entrada visible del catálogo.');
 const entry=matches[0],definitions=state.definitions.filter(definition=>definition.id===entry.id);
 if(definitions.length!==1)throw new Error('La definición del Item no está disponible en el catálogo leído.');
 const definition=definitions[0],configured=catalogEntries([definition]).find(candidate=>candidate.key===key);
 if(!configured||configured.defaultLevel!==(entry.defaultLevel??0))throw new Error('La variante elegida no coincide con la definición y Level del catálogo.');
 return {entry,definition,variant:isVariantBox(definition)};
}
export function proposeCatalogOffer(state,key,editableLevel){
 const {entry,definition,variant}=resolveCatalogSelection(state,key),proposal=addLocalOffer(state,definition,variant?entry.defaultLevel:editableLevel);
 proposal.catalogKey=key;proposal.defaultLevel=entry.defaultLevel??0;proposal.name=worldText(entry.displayName??entry.name);proposal.caption=offerCaption(state,proposal);return proposal;
}
export function toggleLocalRemoval(state,row){if(state.section!=='shops'||state.npcNumber===null||!state.page?.items.some(i=>i.id===row?.id))throw new Error('Elige una oferta de la tienda consultada.');const owner=labOwner(state),old=state.removals[owner]??[];state.removals[owner]=old.some(entry=>entry.id===row.id)?old.filter(entry=>entry.id!==row.id):[...old,{id:row.id,name:worldText(row.name),level:row.level,caption:offerCaption(state,row),base:stable(row)}];state.review=null;}
export function localAssortment(state){const owner=labOwner(state);return {additions:state.additions[owner]??[],removals:state.removals[owner]??[]};}
export function discardAssortment(state){const owner=labOwner(state);delete state.additions[owner];delete state.removals[owner];state.review=null;}
/** All requests are GET paths. Independent tickets bind each query and the current view owner. */
export function createLabController({api,state=createLabState(),onChange=()=>{},onError=()=>{}}){
 let disposed=false,view=0,navigation=0;const tickets={page:0,catalog:0,maps:0,monsters:0};let accessPromise=null;
 const draw=()=>{if(!disposed)onChange(state);};
 const access=()=>accessPromise??=api('world/access').then(data=>{if(!guid(data?.configurationId))throw new Error('OpenMU no devolvió una configuración verificable.');if(!disposed)state.access=data;return data;}).catch(error=>{accessPromise=null;throw error;});
 const owner=()=>labOwner(state),valid=(kind,ticket,epoch,stamp)=>!disposed&&tickets[kind]===ticket&&view===epoch&&owner()===stamp;
 async function initialize(){const intent=navigation;try{await access();if(disposed)return;try{const catalog=await api('catalog');if(disposed)return;if(!Array.isArray(catalog?.items))throw new Error('Catálogo de imágenes incompleto.');state.definitions=catalog.items;}catch(error){if(disposed)return;state.definitionsError=error.message;}if(intent===navigation)await load(state.section);else draw();}catch(error){if(!disposed){state.error=error.message;draw();onError(error);}}}
 async function load(section=state.section,{query=state.query,offset=state.offset,npcNumber=state.npcNumber}={}){
  if(disposed||!['shops','drops'].includes(section))return null;
  if(!Number.isInteger(offset)||offset<0||offset>100000||npcNumber!==null&&(!Number.isInteger(npcNumber)||npcNumber<0||npcNumber>32767))throw new Error('Página o NPC no válido.');
  navigation++;const previous=owner();state.section=section;state.query=String(query).slice(0,60);state.offset=offset;state.npcNumber=section==='shops'?npcNumber:null;
  const ticket=++tickets.page,epoch=++view;state.loading=true;state.error=null;state.review=null;state.catalog.open=false;state.catalog.loading=false;state.choiceLoading={maps:false,monsters:false};state.page=null;if(owner()!==previous)state.selectedId=null;draw();
  try{const config=await access();if(disposed||ticket!==tickets.page||epoch!==view)return null;const stamp=owner(),params=new URLSearchParams({q:state.query,offset:String(offset),limit:String(LAB_PAGE_SIZE)});if(section==='shops'&&npcNumber!==null)params.set('npcNumber',String(npcNumber));const page=await api('world/'+section+'?'+params);if(!valid('page',ticket,epoch,stamp))return null;const status=worldReadStatus(page,{section,npcNumber});if(!status.ready||page.configurationId!==config.configurationId||page.offset!==offset||page.limit!==LAB_PAGE_SIZE)throw new Error(status.ready?'La respuesta pertenece a otra configuración o página.':status.message);state.page=page;state.loadedAt=new Date().toISOString();if(!page.items.some(row=>row.id===state.selectedId))state.selectedId=page.items[0]?.id??null;return page;}
  catch(error){if(!disposed&&ticket===tickets.page&&epoch===view){state.error=error.message;onError(error);}return null;}
  finally{if(!disposed&&ticket===tickets.page&&epoch===view){state.loading=false;draw();}}
 }
 function select(id){if(!state.page?.items.some(row=>row.id===id))return;state.selectedId=id;state.review=null;state.catalog.open=false;tickets.catalog++;draw();}
 async function search(kind,query,{offset=0}={}){
  if(disposed||!['catalog','maps','monsters'].includes(kind)||!state.page)return null;
  query=String(query).slice(0,60);const ticket=++tickets[kind],epoch=view,stamp=owner(),target=state.selectedId;
  if(kind==='catalog'){state.catalog.query=query;state.catalog.open=true;state.catalog.loading=true;state.catalog.error=null;}else{state.choiceQueries[kind]=query;state.choiceLoading[kind]=true;}draw();
  const current=()=>valid(kind,ticket,epoch,stamp)&&(kind!=='catalog'||state.catalog.open&&state.selectedId===target)&&(kind==='catalog'?state.catalog.query:state.choiceQueries[kind])===query;
  try{
   if(kind==='catalog'&&state.definitions.length){
    if(!Number.isInteger(offset)||offset<0)throw new Error('Página de catálogo no válida.');
    const entries=catalogEntries(state.definitions.map(item=>({...item,name:worldText(item.name)}))),filtered=searchEntries(entries,query,state.catalog.group),page={configurationId:state.access.configurationId,items:filtered.slice(offset,offset+25),total:filtered.length,offset,limit:25,source:'panelCatalog',definitionCount:state.definitions.length,entryCount:entries.length};
    if(!current())return null;state.catalog.page=page;state.catalog.selectedKey=catalogEntryKey(page.items[0]);setCatalogCategory(state,state.catalog.group);return page;
   }
   const params=new URLSearchParams({kind:kind==='catalog'?'items':kind,q:query,offset:String(offset),limit:String(kind==='maps'?100:25)}),page=await api('world/catalog?'+params);if(!current())return null;if(page.configurationId!==state.access.configurationId||!worldReadStatus(page).ready)throw new Error('El catálogo no coincide con la configuración consultada.');if(kind==='catalog'){state.catalog.page=page;state.catalog.selectedKey=catalogEntryKey(page.items[0]);setCatalogCategory(state,state.catalog.group);}else{rememberContextChoices(state,kind,page.items);state.choices[kind]=page;}return page;}
  catch(error){if(current()){if(kind==='catalog')state.catalog.error=error.message;onError(error);}return null;}
  finally{if(current()){if(kind==='catalog')state.catalog.loading=false;else state.choiceLoading[kind]=false;draw();}}
 }
 return {state,initialize,load,select,search,render:draw,dispose(){disposed=true;view++;for(const key of Object.keys(tickets))tickets[key]++;},get disposed(){return disposed;}};
}

/** The proposal transport cannot construct a write request or address another service. */
export function createLabGetApi(fetcher=(...args)=>globalThis.fetch(...args)){
 return async path=>{
  if(typeof path!=='string'||path.startsWith('/')||path.includes('://'))throw new Error('Consulta de propuesta no disponible.');
  const url=new URL('/api/'+path,'http://proposal.local'),allowed={'/api/world/access':[],'/api/catalog':[],'/api/world/drops':['q','offset','limit'],'/api/world/shops':['q','npcNumber','offset','limit'],'/api/world/catalog':['kind','q','offset','limit']};
  if(!Object.hasOwn(allowed,url.pathname)||[...url.searchParams.keys()].some(key=>!allowed[url.pathname].includes(key)))throw new Error('Consulta fuera del alcance de la propuesta.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{const response=await fetcher(url.pathname+url.search,{method:'GET',credentials:'same-origin',cache:'no-store',signal:controller.signal});let data;try{data=await response.json();}catch{throw new Error('La consulta no devolvió datos legibles.');}if(!response.ok){const error=new Error(response.status===401?'Inicia sesión en Studio instalado (8091) y actualiza esta propuesta.':response.status===428?'Renueva el acceso Administrator original de OpenMU (8090) y actualiza.':String(data?.error??'No se pudo completar la consulta.'));error.status=response.status;throw error;}return data;}
  catch(error){if(error.name==='AbortError')throw new Error('La consulta tardó demasiado. Actualiza la lectura.');throw error;}finally{clearTimeout(timer);}
 };
}
