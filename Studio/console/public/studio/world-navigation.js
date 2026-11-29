import {worldReadStatus,worldDraftKey,worldDraftBase} from './world-model.js';
import {mapGuid} from './map-identity-model.js';
import {validBoxKind} from './world-boxes.js';
/** URL values are suggestions; apply only after fresh access and a complete canonical map catalogue. */
export function worldLocationSuggestion(search=''){
 const query=new URLSearchParams(search),keys=['configurationId','mapDefinitionId','mapScope','section'];
 if(!keys.some(key=>query.has(key)))return null;
 if([...query.keys()].some(key=>!keys.includes(key))||keys.some(key=>query.getAll(key).length>1)||!mapGuid(query.get('configurationId'))||query.get('section')!=='shops')throw new Error('El enlace de Mundo está incompleto. Elige el mapa desde la lista.');
 const mapDefinitionId=query.get('mapDefinitionId'),registry=query.get('mapScope')==='registry';
 if(registry?query.has('mapDefinitionId'):query.has('mapScope')||!mapGuid(mapDefinitionId))throw new Error('El enlace no identifica un único mapa. Elige el mapa desde la lista.');
 return {configurationId:query.get('configurationId'),mapDefinitionId:registry?null:mapDefinitionId,mapScope:registry?'registry':'map',section:'shops'};
}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fields=['value','chance','removeItemId','addItemId','x1','y1','x2','y2','quantity','seconds','level','price','levelRequirement','zen'];
const validValues=values=>values&&typeof values==='object'&&!Array.isArray(values)&&Object.keys(values).length<=fields.length&&Object.entries(values).every(([key,value])=>fields.includes(key)&&(typeof value==='number'&&Number.isFinite(value)||typeof value==='string'&&value.length<=64));
const ownerOf=key=>{try{const owner=JSON.parse(key);return Array.isArray(owner)&&owner.length===5&&mapGuid(owner[0])&&['rates','drops','shops','spawns','warps'].includes(owner[1])&&(owner[2]===null||['choose','registry'].includes(owner[2])||mapGuid(owner[2]))&&(owner[3]===null||Number.isInteger(owner[3])&&owner[3]>=0&&owner[3]<=32767)&&typeof owner[4]==='string'&&owner[4].length<=64?owner:null;}catch{return null;}};
function source(section,value){
 if(value===null||typeof value!=='object')return value;
 const pick=keys=>Object.fromEntries(keys.filter(key=>Object.hasOwn(value,key)).map(key=>[key,value[key]]));
 if(section==='rates')return pick(['id','serverId','experienceRate','value']);
 if(section==='spawns')return pick(['id','monsterDefinitionId','monsterNumber','x1','y1','x2','y2','quantity','direction','spawnTrigger','waveNumber','respawnSeconds']);
 if(section==='warps')return {id:value.id,stateFingerprint:value.state?.stateFingerprint,canEdit:value.canEdit};
 if(section==='shops')return {...pick(['id','definitionId','itemSlot','level','quantity','maximumLevel','maximumQuantity','price']),fixedPrices:(value.fixedPrices??[]).map(price=>({id:price.id,level:price.level,price:price.price})).sort((a,b)=>String(a.id).localeCompare(String(b.id)))};
 return {...pick(['id','chance','itemType','itemLevel','minimumMonsterLevel','maximumMonsterLevel','monsterNumber','registeredInConfiguration','modelType','selectionMode','itemsTotal','itemsTruncated']),conditions:value.conditions??null,
  items:(value.items??[]).map(item=>({id:item.id,isActive:item.isActive??null,dropsFromMonsters:item.dropsFromMonsters??null,dropLevel:item.dropLevel??null,maximumDropLevel:item.maximumDropLevel??null,maximumItemLevel:item.maximumItemLevel??null})).sort((a,b)=>String(a.id).localeCompare(String(b.id))),
  uses:(value.consumers?.items??[]).map(use=>({id:use.id,kind:use.kind})).sort((a,b)=>(String(a.kind)+a.id).localeCompare(String(b.kind)+b.id)),usesTotal:value.consumers?.total??0};
}
const sourceText=(section,value)=>JSON.stringify(source(section,value));
/** Persist form values and original data comparisons, never capabilities or an armed review. */
export function worldNavigationContext(state){
 const configurationId=state.access?.configurationId??state.navigationConfigurationId;if(!mapGuid(configurationId))return null;
 const records=new Map((state.savedDraftRecords??[]).filter(record=>ownerOf(record.key)?.[0]===configurationId).map(record=>[record.key,record]));
 for(const [key,values]of Object.entries(state.drafts??{})){
  const owner=ownerOf(key);if(!owner||owner[0]!==configurationId||!validValues(values))throw new Error('No se pudo conservar un borrador de Mundo. Descártalo o vuelve a consultar antes de salir.');
  let base;try{base=sourceText(owner[1],JSON.parse(state.draftBases[key]));}catch{throw new Error('Falta el origen comprobable de un borrador. Descártalo antes de salir.');}if(base===undefined||base.length>16000)throw new Error('El origen de este borrador es demasiado grande para conservarlo entre pantallas. Guarda o descarta ese borrador antes de salir.');records.set(key,{key,base,values:structuredClone(values)});
 }
 if(records.size>40)throw new Error('Hay más de 40 borradores. Guarda o descarta algunos antes de cambiar de pantalla.');
 return {configurationId,section:state.section,mapDefinitionId:state.mapDefinitionId,mapScope:state.mapScope,query:state.query,mapQuery:state.mapQuery,itemQuery:state.itemQuery,offset:state.offset,npcNumber:state.npcNumber,records:[...records.values()],...(state.section==='boxes'&&validBoxKind(state.boxKind)?{boxKind:state.boxKind}:{})};
}
export function restoreWorldNavigation(state,value){
 if(!value||!mapGuid(value.configurationId)||!['rates','drops','shops','spawns','gates','kundun','boxes','warps','monsters','events'].includes(value.section)||!['choose','map','registry'].includes(value.mapScope)||value.mapDefinitionId!==null&&!mapGuid(value.mapDefinitionId)||value.mapScope==='map'&&!mapGuid(value.mapDefinitionId)||value.mapScope!=='map'&&value.mapDefinitionId!==null||!Number.isInteger(value.offset)||value.offset<0||value.offset>100000||!['query','mapQuery','itemQuery'].every(key=>typeof value[key]==='string'&&value[key].length<=60)||value.npcNumber!==null&&(!Number.isInteger(value.npcNumber)||value.npcNumber<0||value.npcNumber>32767)||!Array.isArray(value.records)||value.records.length>40)return false;
 if(Object.keys(value).some(key=>!['configurationId','section','mapDefinitionId','mapScope','query','mapQuery','itemQuery','offset','npcNumber','records','boxKind'].includes(key))
  ||Object.hasOwn(value,'boxKind')&&(value.section!=='boxes'||!validBoxKind(value.boxKind)))return false;
 const records=value.records.filter(record=>record&&Object.keys(record).sort().join(',')==='base,key,values'&&ownerOf(record.key)?.[0]===value.configurationId&&typeof record.base==='string'&&record.base.length<=16000&&validValues(record.values));
 if(records.length!==value.records.length||new Set(records.map(record=>record.key)).size!==records.length)return false;
 for(const key of ['section','mapDefinitionId','mapScope','query','mapQuery','itemQuery','offset','npcNumber'])state[key]=value[key];
 if(value.section==='boxes')state.boxKind=value.boxKind??'luck';
 if(['spawns','gates','warps'].includes(state.section)&&state.mapScope!=='map')state.mapScope='choose';
 state.navigationConfigurationId=value.configurationId;state.savedDraftRecords=structuredClone(records);return true;
}
/** Apply suggestions only after fresh configuration/map/rows have been checked by the controller. */
export function restoreWorldDrafts(state){
 if(!worldReadStatus(state.data,state).ready)return;
 const keys=state.section==='rates'?['global-exp','global-master','global-money',...(state.data.servers??[]).map(row=>'server-'+row.serverId)]:(state.data.items??[]).flatMap(row=>[row.id,...(row.fixedPrices??[]).map(price=>price.id)]);
 const visible=new Set(keys.map(key=>worldDraftKey(state,key))),kept=[];
 for(const record of state.savedDraftRecords??[]){
  if(!visible.has(record.key)){kept.push(record);continue;}
  const owner=ownerOf(record.key),base=worldDraftBase(state,owner[4]);
  if(record.base===sourceText(state.section,base)){
   if(!Object.hasOwn(state.drafts,record.key)){state.drafts[record.key]=structuredClone(record.values);state.draftBases[record.key]=JSON.stringify(base);}kept.push(record);
  }
 }
 state.savedDraftRecords=kept;
}
export function discardWorldDrafts(state){
 const scope=JSON.parse(worldDraftKey(state,'')).slice(0,4),matches=key=>same(ownerOf(key)?.slice(0,4),scope);
 for(const key of Object.keys(state.drafts??{}))if(matches(key)){delete state.drafts[key];delete state.draftBases[key];}
 state.savedDraftRecords=(state.savedDraftRecords??[]).filter(record=>!matches(record.key));
}
export function worldDraftCount(state){const scope=JSON.parse(worldDraftKey(state,'')).slice(0,4),keys=new Set([...Object.keys(state.drafts??{}),...(state.savedDraftRecords??[]).map(record=>record.key)]);return [...keys].filter(key=>same(ownerOf(key)?.slice(0,4),scope)).length;}
