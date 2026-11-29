import {navigationIdentity,sameNavigationIdentity} from './navigation-state.js';
import {allItems,selectedItem,kundunBatchEligible,KUNDUN_BATCH_MAXIMUM} from './model.js';
const clone=value=>structuredClone(value);
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const name=value=>typeof value==='string'&&/^[a-zA-Z0-9]{3,10}$/.test(value);
const savedGiftQuantity=(definition,level,value)=>kundunBatchEligible(definition,level)&&typeof value==='string'&&/^[1-9][0-9]?$/.test(value)&&Number(value)<=KUNDUN_BATCH_MAXIMUM?value:'1';
const finite=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
const itemSource=item=>[item.id,item.definitionId,item.itemSlot,item.level,item.durability,item.currentOptions,item.advancedOptions,item.options,item.hasSkill,item.optionLinkIdentities,item.storageCapabilities];
// A comparison only. Never parsed into a character, capabilities or a live read.
export const itemsNavigationBase=data=>JSON.stringify([data.identity,data.online,data.accountOnline,allItems(data).map(entry=>[entry.storage,itemSource(entry.item)]).sort((a,b)=>String(a[1][0]).localeCompare(String(b[1][0])))]);
const contextValid=value=>value&&typeof value==='object'&&Array.isArray(value.records)&&value.records.length<=12&&value.records.every(row=>navigationIdentity(row.identity)&&typeof row.base==='string'&&row.base.length<=64000&&row.ui&&typeof row.ui==='object'&&Array.isArray(row.drafts)&&row.drafts.length<=80)&&new Set(value.records.map(row=>JSON.stringify(row.identity))).size===value.records.length;
export const ITEMS_CONTEXT_AREA='items-v3';
export function legacyItemsContext(store){const value=store?.get('items');return value&&typeof value==='object'&&(value.schemaVersion===undefined||value.schemaVersion===1||value.schemaVersion===2)?value:null;}
export function discardLegacyItemsContext(store){return store?.remove('items')===true;}
export function savedItemsContext(store){const value=store?.get(ITEMS_CONTEXT_AREA),legacy=legacyItemsContext(store),result=contextValid(value)&&value.schemaVersion===3?value:{schemaVersion:3,last:null,records:[],browser:{}};return {...result,legacyPreserved:!!legacy};}
export function itemsInitialTarget(store,search=''){
 const saved=savedItemsContext(store),query=new URLSearchParams(search);
 if(query.get('accounts')==='1')return null;
 const account=query.get('account'),character=query.get('name');
 if(name(account)&&name(character))return {accountName:account,characterName:character,expectedIdentity:navigationIdentity(saved.last)&&saved.last.accountName===account&&saved.last.characterName===character?saved.last:null,view:query.get('view')==='vault'?'vault':null};
 const accountId=query.get('accountId');
 if(name(account)&&guid(accountId))return {accountName:account,expectedAccountId:accountId.toLowerCase()};
 if(navigationIdentity(saved.last))return {...saved.last,expectedIdentity:saved.last,view:null};
 if(saved.last&&name(saved.last.accountName)&&guid(saved.last.accountId))return {accountName:saved.last.accountName,expectedAccountId:saved.last.accountId};
 return null;
}
function currentUi(state){
 return {
  view:state.view==='vault'?'vault':'character',harmonyOpen:state.harmonyOpen===true,harmonyQuery:String(state.harmonyQuery??'').slice(0,60),socketOpen:state.socketOpen===true,socketQueries:Array.from({length:5},(_,index)=>String(state.socketQueries?.[index]??'').slice(0,60)),selection:clone(state.selected),query:String(state.query??'').slice(0,60),group:String(state.group??'').slice(0,20),limit:Math.max(30,Math.min(1000,Number(state.limit)||30)),catalogOpen:state.catalogOpen===true,catalogSize:['compact','comfortable','expanded'].includes(state.catalogSize)?state.catalogSize:'comfortable',
  giftDefinitionId:state.gift?.id??null,giftLevel:state.giftLevel,giftQuantity:savedGiftQuantity(state.gift,state.giftLevel,state.giftQuantity),giftOptions:clone(state.giftOptions),giftAncient:clone(state.giftAncient),giftVault:state.giftVault===true,fenrir:state.fenrir,destination:state.destination,slot:state.slot,
  catalogScroll:state.catalogScroll??0,deliveryScroll:state.deliveryScroll??0,storageScroll:clone(state.storageScroll),inspectorScroll:Object.entries(state.inspectorScroll??{}).slice(-30),accountsExpanded:state.accountsExpanded===true,
 };
}
export function rememberItemsContext(store,state,itemDrafts){
 if(!store)return true;
 const saved=savedItemsContext(store);
 const last=navigationIdentity(state.data?.identity)?clone(state.data.identity):state.accountName&&guid(state.account?.id)?{accountName:state.accountName,accountId:state.account.id}:null;
 let records=saved.records;
 if(navigationIdentity(state.data?.identity)){
  const identity=state.data.identity;
  const row={identity:clone(identity),base:itemsNavigationBase(state.data),ui:currentUi(state),drafts:itemDrafts.exportRecords().filter(record=>sameNavigationIdentity(record.identity,identity))};
  records=[...records.filter(record=>!sameNavigationIdentity(record.identity,identity)),row];
  while(records.length>12){const clean=records.findIndex(record=>!record.ui.giftDefinitionId&&record.drafts.length===0);if(clean<0)throw new Error('Hay borradores de demasiados personajes en esta pestaña. Descarta los que ya no necesites antes de salir.');records.splice(clean,1);}
 }
 const legacy=legacyItemsContext(store),legacyRows=Array.isArray(legacy?.records)?legacy.records:[],draftCount=records.reduce((sum,row)=>sum+row.drafts.length,0)+legacyRows.reduce((sum,row)=>sum+(Array.isArray(row.drafts)?row.drafts.length:0)+(row.ui?.giftDefinitionId?1:0),0);
 if(draftCount>80||records.length+legacyRows.filter(row=>row.ui?.giftDefinitionId||row.drafts?.length).length>12)throw Error('El borrador anterior sigue conservado y cuenta en el límite de esta pestaña. Revísalo en la versión anterior o descártalo explícitamente antes de añadir más.');
 const value={schemaVersion:3,last,records,browser:{accountsQuery:String(state.accountsQuery??'').slice(0,60),accountsOffset:Math.max(0,Math.min(100000,Number(state.accountsOffset)||0))}};
 if(JSON.stringify(value).length+JSON.stringify(legacy??null).length>131072)throw Error('No cabe el contexto nuevo junto al borrador anterior conservado. No se borró nada: descarta explícitamente el anterior o conserva esta pestaña abierta.');
 return store.set(ITEMS_CONTEXT_AREA,value);
}
export function restoreItemsContext(store,state,itemDrafts){
 const saved=savedItemsContext(store),record=saved.records.find(row=>sameNavigationIdentity(row.identity,state.data?.identity));
 if(!record)return {restored:false,discarded:false,...(saved.legacyPreserved?{legacyPreserved:true}:{})};
 const ui=record.ui,sameBase=record.base===itemsNavigationBase(state.data);
 state.view=ui.view==='vault'?'vault':'character';state.socketOpen=ui.socketOpen===true;state.socketQueries=Array.from({length:5},(_,index)=>typeof ui.socketQueries?.[index]==='string'?ui.socketQueries[index].slice(0,60):'');state.harmonyOpen=ui.harmonyOpen===true;state.harmonyQuery=typeof ui.harmonyQuery==='string'?ui.harmonyQuery.slice(0,60):'';state.query=typeof ui.query==='string'?ui.query.slice(0,60):'';state.group=typeof ui.group==='string'?ui.group.slice(0,20):'';
 state.limit=Number.isInteger(ui.limit)&&ui.limit>=30&&ui.limit<=1000?ui.limit:30;state.catalogSize=['compact','comfortable','expanded'].includes(ui.catalogSize)?ui.catalogSize:'comfortable';state.catalogOpen=ui.catalogOpen===true;state.accountsExpanded=ui.accountsExpanded===true;
 for(const key of ['catalogScroll','deliveryScroll'])state[key]=finite(ui[key],0,100000)?ui[key]:0;
 state.storageScroll=Object.fromEntries(['character','vault'].map(key=>[key,finite(ui.storageScroll?.[key],0,100000)?ui.storageScroll[key]:0]));
 state.inspectorScroll=Array.isArray(ui.inspectorScroll)?Object.fromEntries(ui.inspectorScroll.filter(row=>Array.isArray(row)&&row.length===2&&typeof row[0]==='string'&&row[0].length<=512&&finite(row[1],0,100000)).slice(-30)):{};
 if(!sameBase)return {restored:true,discarded:true,...(saved.legacyPreserved?{legacyPreserved:true}:{})};
 state.selected=ui.selection&&['inventory','vault'].includes(ui.selection.storage)&&guid(ui.selection.id)&&selectedItem(state.data,ui.selection)?clone(ui.selection):null;
 state.destination=['equipment','inventory','vault'].includes(ui.destination)?ui.destination:'vault';state.slot=Number.isInteger(ui.slot)&&ui.slot>=0&&ui.slot<=255?ui.slot:null;
 const gifted=state.catalog.find(row=>row.id===ui.giftDefinitionId);
 if(gifted&&Number.isInteger(ui.giftLevel)&&ui.giftLevel>=0&&ui.giftLevel<=15&&ui.giftOptions&&['skill','luck'].every(key=>typeof ui.giftOptions[key]==='boolean')&&['optionLevel','excellentOptions'].every(key=>Number.isInteger(ui.giftOptions[key])&&ui.giftOptions[key]>=0&&ui.giftOptions[key]<=255)&&ui.giftAncient&&(ui.giftAncient.setId===null||guid(ui.giftAncient.setId))&&Number.isInteger(ui.giftAncient.bonusLevel)&&ui.giftAncient.bonusLevel>=0&&ui.giftAncient.bonusLevel<=255){
  state.gift=gifted;state.giftLevel=ui.giftLevel;state.giftQuantity=savedGiftQuantity(gifted,ui.giftLevel,ui.giftQuantity);state.giftOptions={skill:ui.giftOptions.skill,luck:ui.giftOptions.luck,optionLevel:ui.giftOptions.optionLevel,excellentOptions:ui.giftOptions.excellentOptions};state.giftAncient={setId:ui.giftAncient.setId,bonusLevel:ui.giftAncient.bonusLevel};state.giftVault=ui.giftVault===true;state.fenrir=['red','black','blue','gold'].includes(ui.fenrir)?ui.fenrir:'red';
 }
 const result=itemDrafts.restoreRecords(record.drafts,state.data);
 return {restored:true,discarded:result.discarded>0,...(saved.legacyPreserved?{legacyPreserved:true}:{})};
}
