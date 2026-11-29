import {catalogEntries,itemCaption,isVariantBox} from '../item-variants.js';
import {buildOccupancy,placementStatus,requireGeometry} from './shop-geometry.js';
import {filterCatalogEntries} from './item-categories.js';
export const text=value=>typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??'';
export const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
export const fingerprint=value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
export const stable=value=>JSON.stringify(value,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const clone=value=>structuredClone(value);
export const ownerKey=value=>stable([value?.configurationId,value?.merchantId,value?.storageId]);
export const layoutKey=value=>stable([ownerKey(value),value?.fingerprint]);
export function layoutStatus(layout){
 try{
  if(layout?.schemaVersion!==1||!['configurationId','merchantId','storageId'].every(key=>guid(layout[key]))||!fingerprint(layout.fingerprint)||!Number.isInteger(layout.npcNumber)||!text(layout.npcName))throw new Error('La identidad de la tienda está incompleta.');
  requireGeometry(layout.geometry);
  if(layout.geometry.slotCount!==120||!Array.isArray(layout.items)||layout.items.length>100||layout.itemsTotal!==layout.items.length||layout.itemsTruncated!==false)throw new Error('Hace falta el surtido completo, con un máximo de 100 productos. No se puede editar una lectura parcial.');
  if(layout.items.some(item=>!guid(item.id)||!guid(item.definitionId)||!Number.isInteger(item.level)||item.level<0||item.level>15||!Number.isFinite(item.durability)||item.durability<0))throw new Error('Faltan datos persistidos de un producto.');
  buildOccupancy(layout.items,layout.geometry);
  if(typeof layout.capabilities?.canEdit!=='boolean'||layout.capabilities.maxOperations!==20)throw new Error('No se recibieron las capacidades de esta tienda.');
  const uses=layout.consumers,scopeComplete=Array.isArray(uses?.items)&&uses.items.length<=100&&uses.total===uses.items.length&&uses.truncated===false&&uses.items.every(use=>guid(use.id))&&new Set(uses.items.map(use=>use.id)).size===uses.items.length;return {ready:true,editable:layout.capabilities.canEdit&&scopeComplete,message:!scopeComplete?'Falta el alcance completo del surtido compartido. Sólo se puede consultar.':layout.capabilities.canEdit?'Surtido completo consultado.':text(layout.capabilities.disabledReason)||'Esta tienda sólo permite consulta.'};
 }catch(error){return {ready:false,editable:false,message:error.message};}
}
export function assertLayout(layout){const status=layoutStatus(layout);if(!status.ready)throw new Error(status.message);return layout;}
export function createShopState(){return {session:null,access:null,accessStatus:0,maps:null,mapDefinitionId:null,mapScope:'choose',mapQuery:'',directoryLoading:false,directory:null,directoryQuery:'',directoryOffset:0,layout:null,catalog:null,catalogMatches:null,catalogSearchState:'idle',catalogQuery:'',catalogGroup:'',catalogOffset:0,catalogOpen:false,catalogProgress:null,draftRestoring:false,selection:null,capabilities:null,capabilityKey:null,focusedSlot:0,placing:false,drafts:{},editorDrafts:{},loading:false,catalogLoading:false,capabilityLoading:false,phase:'idle',review:null,operation:null,error:null,message:'',revision:0};}
export function editable(state){return layoutStatus(state.layout).editable&&!state.draftRestoring&&!state.operation&&!state.recovery?.blocked&&!state.navigationRecoveryPending&&!['preparing','review','applying','uncertain','verifying'].includes(state.phase)&&!state.loading;}
export const draftFor=state=>state.layout?state.drafts[ownerKey(state.layout)]??null:null;
export const shopItems=state=>draftFor(state)?.items??state.layout?.items??[];
export function acceptLayout(state,layout){
 assertLayout(layout);const key=ownerKey(layout),draft=state.drafts[key];
 if(draft&&draft.fingerprint!==layout.fingerprint){delete state.drafts[key];state.message='La tienda cambió desde tu lectura. Su borrador se descartó; revisa los valores actuales.';}
 state.layout=clone(layout);state.selection=layout.items.some(item=>item.id===state.selection?.id)?state.selection:layout.items[0]?{kind:'item',id:layout.items[0].id}:null;state.revision++;
}
function mutableDraft(state){if(!editable(state))throw new Error('La tienda no está disponible para cambios. Resuelve la revisión o el resultado pendiente.');const key=ownerKey(state.layout);return state.drafts[key]??= {fingerprint:state.layout.fingerprint,items:clone(state.layout.items),revision:0};}
function changed(state,draft){draft.revision++;state.revision++;state.review=null;state.error=null;state.capabilities=null;state.capabilityKey=null;}
export function selectShopItem(state,id){if(!shopItems(state).some(item=>item.id===id))throw new Error('El producto no pertenece a esta tienda.');state.selection={kind:'item',id};state.placing=false;state.capabilities=null;state.capabilityKey=null;}
export const selectedShopItem=state=>state.selection?.kind==='item'?shopItems(state).find(item=>item.id===state.selection.id)??null:null;
export function catalogStatus(catalog,layout){
 return !!catalog&&!!layout&&['configurationId','merchantId','storageId'].every(key=>catalog[key]===layout[key])&&catalog.layoutFingerprint===layout.fingerprint&&fingerprint(catalog.catalogFingerprint)&&Array.isArray(catalog.items)&&catalog.items.length===catalog.total&&catalog.truncated===false&&new Set(catalog.items.map(item=>item.id)).size===catalog.items.length&&catalog.items.every(item=>guid(item.id)&&Number.isInteger(item.maxLevel)&&item.maxLevel>=0&&item.maxLevel<=255&&Number.isInteger(item.width)&&item.width>=1&&item.width<=8&&Number.isInteger(item.height)&&item.height>=1&&item.height<=15);
}
export function activeShopCatalog(state){
 const quick=state.catalogMatches;
 if(catalogStatus(state.catalog,state.layout))return state.catalog;
 return quick?.query===state.catalogQuery&&catalogStatus(quick,state.layout)?quick:null;
}
export function matchShopCatalogIndex(index,query,group){
 const matches=filterCatalogEntries(catalogEntries(index.items),query,group);
 const ids=new Set(matches.map(item=>item.id));
 const items=index.items.filter(item=>ids.has(item.id));
 return {...index,items,total:items.length,query};
}
export function catalogPage(state){
 const catalog=activeShopCatalog(state);
 if(!catalog)return {items:[],total:0};
 const entries=catalogEntries(catalog.items.map(item=>({...item,name:text(item.name)})));
 const matches=filterCatalogEntries(entries,state.catalogQuery,state.catalogGroup);
 return {items:matches.slice(state.catalogOffset,state.catalogOffset+25),total:matches.length,definitions:catalog.items.length,entries:entries.length};
}
export function resolveCatalogEntry(state,key){
 if(!activeShopCatalog(state))throw new Error('El catálogo no corresponde a esta lectura de la tienda. Actualiza.');
 const entries=catalogPage(state).items.filter(entry=>entry.key===key);if(entries.length!==1)throw new Error('Elige un Item visible del catálogo actual.');
 return entries[0];
}
export function selectCatalogEntry(state,key){resolveCatalogEntry(state,key);state.selection={kind:'catalog',key};state.placing=false;state.capabilities=null;state.capabilityKey=null;}
export function selectedCatalogEntry(state){try{return state.selection?.kind==='catalog'?resolveCatalogEntry(state,state.selection.key):null;}catch{return null;}}
export function editorValues(state){
 const item=selectedShopItem(state),entry=selectedCatalogEntry(state),source=item??entry;if(!source)return null;
 const key=stable([layoutKey(state.layout),state.selection]),saved=state.editorDrafts[key];
 return saved??{level:entry?.defaultLevel??item.level,quantity:item?item.quantity:entry.stackable===true||entry.capabilities?.stackable===true?1:null,editOptions:false,skill:item?.currentOptions?.skill??false,luck:item?.currentOptions?.luck??false,optionLevel:item?.currentOptions?.optionLevel??0,excellentOptions:item?.currentOptions?.excellentOptions??0,fenrirVariant:item?.fenrirVariant??null};
}
export function setEditorValue(state,key,value){if(!editable(state))return;const stamp=stable([layoutKey(state.layout),state.selection]);state.editorDrafts[stamp]={...editorValues(state),[key]:value};state.capabilities=null;state.capabilityKey=null;}
export function capabilityContext(state){const entry=selectedCatalogEntry(state),source=selectedShopItem(state)??entry,values=editorValues(state);if(!source||!values)return null;const catalog=entry?activeShopCatalog(state):null;return {...Object.fromEntries(['configurationId','merchantId','storageId'].map(k=>[k,state.layout[k]])),layoutFingerprint:state.layout.fingerprint,catalogFingerprint:catalog&&!catalog.searchIndex?catalog.catalogFingerprint:null,searchIndexFingerprint:catalog?.searchIndex?catalog.catalogFingerprint:null,definitionId:source.definitionId??source.id,level:state.selection.kind==='catalog'&&isVariantBox(source)?source.defaultLevel:Number(values.level),optionsJson:stable({skill:values.skill===true,luck:values.luck===true,optionLevel:Number(values.optionLevel),excellentOptions:Number(values.excellentOptions),fenrirVariant:values.fenrirVariant??null})};}
export const capabilityStamp=state=>stable([capabilityContext(state),state.selection]);
export function currentCapabilities(state){return state.capabilityKey===capabilityStamp(state)?state.capabilities:null;}
function numeric(value,min,max,label,integer=false){const number=Number(value);if(String(value).trim()===''||!Number.isFinite(number)||integer&&!Number.isInteger(number)||number<min||number>max)throw new Error(label+': elige un valor entre '+min+' y '+max+'.');return number;}
export function capabilityReadStatus(caps){
 return !!caps&&typeof caps.canUpdate==='boolean'&&Number.isInteger(caps.maximumLevel)&&caps.maximumLevel>=0&&caps.maximumLevel<=255&&typeof caps.stackable==='boolean'&&(caps.stackable?Number.isFinite(caps.maximumQuantity)&&caps.maximumQuantity>=1:caps.maximumQuantity===null||Number.isFinite(caps.maximumQuantity))&&typeof caps.skill==='boolean'&&typeof caps.luck==='boolean'&&Array.isArray(caps.optionLevels)&&caps.optionLevels.length<=100&&caps.optionLevels.includes(0)&&caps.optionLevels.every(level=>Number.isInteger(level)&&level>=0&&level<=255)&&new Set(caps.optionLevels).size===caps.optionLevels.length&&Array.isArray(caps.excellent)&&caps.excellent.length<=8&&caps.excellent.every(option=>guid(option.optionId)&&Number.isInteger(option.mask)&&option.mask>=1&&option.mask<=128&&(option.mask&(option.mask-1))===0&&text(option.name))&&new Set(caps.excellent.map(option=>option.mask)).size===caps.excellent.length&&Array.isArray(caps.optionRules)&&caps.optionRules.length<=100&&caps.optionRules.every(rule=>guid(rule.optionId)&&typeof rule.type==='string'&&Number.isInteger(rule.number)&&Array.isArray(rule.levels)&&rule.levels.length<=100&&rule.levels.every(level=>Number.isInteger(level)&&level>=0&&level<=255))&&new Set(caps.optionRules.map(rule=>rule.optionId)).size===caps.optionRules.length&&Array.isArray(caps.fenrirVariants)&&caps.fenrirVariants.every(variant=>['red','black','blue','gold'].includes(variant))&&new Set(caps.fenrirVariants).size===caps.fenrirVariants.length;
}
export function editorPending(state){
 const owner=layoutKey(state.layout);
 for(const [key,values]of Object.entries(state.editorDrafts)){const [stamp,selection]=JSON.parse(key);if(stamp!==owner||selection.kind!=='item')continue;const item=shopItems(state).find(row=>row.id===selection.id);if(!item)continue;if(String(values.level).trim()===''||Number(values.level)!==item.level||item.quantity!==null&&(String(values.quantity).trim()===''||Number(values.quantity)!==item.quantity))return true;if(values.editOptions&&['skill','luck','optionLevel','excellentOptions','fenrirVariant'].some(field=>(['optionLevel','excellentOptions'].includes(field)?Number(values[field]):values[field]??null)!==(item.currentOptions?.[field]??item[field]??null)))return true;}
 return false;
}
export function discardEditor(state){if(!editable(state))return;delete state.editorDrafts[stable([layoutKey(state.layout),state.selection])];state.capabilities=null;state.capabilityKey=null;}
export function validatedEditor(state){
 const caps=currentCapabilities(state),values=editorValues(state),item=selectedShopItem(state),entry=selectedCatalogEntry(state);
 if(item?.capabilities?.canUpdate===false)throw new Error('Este producto sólo permite conservar sus Options y valores actuales.');if(!caps||caps.canUpdate!==true||caps.selectedValid!==true||!values)throw new Error('Espera la comprobación de capacidades del Item elegido.');
 const level=numeric(entry&&isVariantBox(entry)?entry.defaultLevel:values.level,0,Math.min(15,caps.maximumLevel),'Level',true),quantity=caps.stackable===true?numeric(entry&&values.quantity===null?1:values.quantity,1,caps.maximumQuantity,'Unidades por compra',true):null;
 let options=null;
 if(entry||values.editOptions){const allowed=caps;if(!allowed||typeof allowed.skill!=='boolean'||typeof allowed.luck!=='boolean'||!Array.isArray(allowed.optionLevels)||!Array.isArray(allowed.excellent)||allowed.excellent.some(option=>!Number.isInteger(option.mask)||option.mask<1||option.mask>128||(option.mask&(option.mask-1))!==0||!text(option.name))||new Set(allowed.excellent.map(option=>option.mask)).size!==allowed.excellent.length)throw new Error('No se recibieron las Options permitidas.');
 const mask=allowed.excellent.reduce((value,option)=>value|option.mask,0),excellentOptions=Number(values.excellentOptions),optionLevel=Number(values.optionLevel),skill=values.skill===true,luck=values.luck===true;
 if(!allowed.optionLevels.includes(optionLevel)||!Number.isInteger(excellentOptions)||excellentOptions<0||excellentOptions>255||(excellentOptions&~mask)!==0||skill&&!allowed.skill||luck&&!allowed.luck||excellentOptions&&allowed.excellentRequiresSkill===true&&!skill)throw new Error('Elige sólo Options ofrecidas por OpenMU para este Item.');
 const fenrirVariant=values.fenrirVariant??null;if(fenrirVariant!==null&&(!Array.isArray(allowed.fenrirVariants)||!allowed.fenrirVariants.some(variant=>(variant.value??variant)===fenrirVariant)))throw new Error('La variante Fenrir no está disponible.');
 options={skill,luck,optionLevel,excellentOptions,fenrirVariant};
 }
 return {level,quantity,options};
}
export function placeSelection(state,slot,makeId=()=>crypto.randomUUID()){
 const item=selectedShopItem(state),entry=selectedCatalogEntry(state);if(!item&&!entry)throw new Error('Elige un producto o un Item del catálogo.');
 if(item?.capabilities?.canMove===false)throw new Error('Este producto no permite mover su plantilla.');const draft=mutableDraft(state),values=entry?validatedEditor(state):null,proposed=item??{...entry,id:makeId(),clientId:null,definitionId:entry.id,level:values.level,quantity:values.quantity,durability:values.quantity??0,currentOptions:values.options,proposedOptions:values.options,isNew:true,verifiedCapabilities:clone(currentCapabilities(state))};
 if(entry){if(!guid(proposed.id))throw new Error('No se pudo generar una identidad local válida.');proposed.clientId=proposed.id;}
 const status=placementStatus(draft.items,proposed,slot,state.layout.geometry);if(!status.allowed)throw new Error(status.reason);
 if(item){if(item.itemSlot===slot)throw new Error('El producto ya está en esa posición.');draft.items=draft.items.map(row=>row.id===item.id?{...row,itemSlot:slot}:row);}else{if(draft.items.length>=100)throw new Error('La tienda admite como máximo 100 productos en este editor.');draft.items.push({...proposed,itemSlot:slot});}
 changed(state,draft);state.selection={kind:'item',id:proposed.id};state.placing=false;return proposed.id;
}
export function updateSelected(state){const item=selectedShopItem(state);if(!item)throw new Error('Elige un producto de la tienda.');const values=validatedEditor(state),draft=mutableDraft(state);draft.items=draft.items.map(row=>row.id===item.id?{...row,level:values.level,quantity:values.quantity,verifiedCapabilities:clone(currentCapabilities(state)),...values.quantity!==null?{durability:values.quantity}:{},...values.options?{proposedOptions:values.options,currentOptions:{level:values.level,...values.options}}:{}}:row);changed(state,draft);}
export function removeSelected(state){const item=selectedShopItem(state);if(!item)throw new Error('Elige el producto que quieres retirar.');if(item.capabilities?.canRemove===false)throw new Error('Este producto no permite retirar su plantilla.');const draft=mutableDraft(state);draft.items=draft.items.filter(row=>row.id!==item.id);changed(state,draft);state.selection=null;state.placing=false;}
export function discardShopDraft(state){if(state.loading||['preparing','review','applying','verifying'].includes(state.phase))throw new Error('Cancela la revisión antes de descartar el borrador.');delete state.drafts[ownerKey(state.layout)];for(const key of Object.keys(state.editorDrafts))if(JSON.parse(key)[0]===layoutKey(state.layout))delete state.editorDrafts[key];state.selection=state.layout.items[0]?{kind:'item',id:state.layout.items[0].id}:null;state.revision++;state.capabilities=null;state.capabilityKey=null;state.placing=false;}
export function shopOperations(state){
 assertLayout(state.layout);const saved=state.layout.items,current=shopItems(state),operations=[];buildOccupancy(current,state.layout.geometry);
 for(const item of saved){const next=current.find(row=>row.id===item.id);if(!next){operations.push({type:'remove',itemId:item.id});continue;}if(next.itemSlot!==item.itemSlot)operations.push({type:'move',itemId:item.id,itemSlot:next.itemSlot});const options=next.proposedOptions&&['skill','luck','optionLevel','excellentOptions','fenrirVariant'].some(key=>(next.proposedOptions[key]??null)!==(item.currentOptions?.[key]??item[key]??null))?next.proposedOptions:null;if(next.level!==item.level||next.quantity!==item.quantity||options)operations.push({type:'update',itemId:item.id,level:next.level,quantity:next.quantity,options});}
 for(const item of current.filter(row=>row.isNew))operations.push({type:'add',clientId:item.clientId,definitionId:item.definitionId,itemSlot:item.itemSlot,level:item.level,quantity:item.quantity,options:item.proposedOptions});
 if(operations.length>20)throw new Error('Revisa como máximo 20 operaciones por vez. Descarta algunos cambios para continuar.');return operations;
}
export function shopRequest(state){if(state.session?.preview===true)throw new Error('Esta vista de prueba permite borradores; no guarda en el juego.');if(!editable(state))throw new Error('Actualiza la tienda antes de preparar el cambio.');const operations=shopOperations(state);if(editorPending(state))throw new Error('Hay una edición pendiente. Usa Actualizar borrador o Descarta la edición antes de revisar.');if(!operations.length)throw new Error('El borrador coincide con el surtido guardado.');return {action:'worldShopAssortment',configurationId:state.layout.configurationId,merchantId:state.layout.merchantId,storageId:state.layout.storageId,expectedFingerprint:state.layout.fingerprint,operations};}
export function dragPayload(state){if(!editable(state)||!state.selection)throw new Error('Elige un producto disponible para mover.');return stable({owner:layoutKey(state.layout),revision:state.revision,selection:state.selection});}
export function acceptDrag(state,payload){let parsed;try{parsed=JSON.parse(payload);}catch{throw new Error('Arrastra un producto de esta tienda o de su catálogo.');}if(!editable(state)||parsed.owner!==layoutKey(state.layout)||parsed.revision!==state.revision||stable(parsed.selection)!==stable(state.selection))throw new Error('El arrastre pertenece a otra lectura o selección. Vuelve a elegir el Item.');return true;}
export const shopCaption=item=>itemCaption({...item,id:item.definitionId??item.id,name:text(item.name)},item.level??item.defaultLevel??0);
