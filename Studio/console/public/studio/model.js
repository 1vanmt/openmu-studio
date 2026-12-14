import {itemCaption,variantName} from '../item-variants.js';
import {availableMoveSlots,storageMoveStatus,renderEquipmentPreview} from '../equipment-editor.js';
import {harmonyDraft as initialHarmonyDraft,harmonyProposal} from './harmony-model.js';
import {harmonyPreviewFields} from './harmony-preview.js';
import {socketDraft as initialSocketDraft,socketProposal} from './socket-model.js';
import {socketPreviewFields} from './socket-preview.js';
export const socketDraftContext=(identity,entry)=>JSON.stringify([3,identity,entry.storage,entry.item.id,entry.item.definitionId,entry.item.itemSlot,entry.item.level,entry.item.durability,entry.item.hasSkill,entry.item.socketCount,entry.item.options,entry.item.currentOptions,entry.item.advancedOptions,entry.item.optionLinkIdentities,entry.item.storageCapabilities,entry.item.editCapabilities?.socketDetails?.catalogFingerprint]);
export const MAXIMUM_ROWS=100;
export const KUNDUN_BATCH_MAXIMUM=30;
export function verifiedIdentity(data){const i=data?.identity;return !!i&&['accountName','accountId','characterName','characterId'].every(key=>typeof i[key]==='string'&&i[key].length>0)&&data?.character?.name===i.characterName&&data?.character?.id===i.characterId;}
export function accountStatus(account,name,expectedId=null){
 if(!account||account.loginName!==name||typeof account.id!=='string'||!account.id||expectedId!==null&&account.id!==expectedId||typeof account.online!=='boolean'||!Array.isArray(account.characters)||account.characters.length>MAXIMUM_ROWS)return {ready:false,message:'La lectura no corresponde a la cuenta elegida o está incompleta.'};
 const characters=account.characters,names=characters.map(c=>c?.name),ids=characters.map(c=>c?.id);
 if([...names,...ids].some(v=>typeof v!=='string'||!v)||new Set(names).size!==names.length||new Set(ids).size!==ids.length)return {ready:false,message:'La identidad de los personajes de la cuenta no es válida.'};
 return {ready:true,message:account.online?'Conectada o con Offline Helper':'Desconectada'};
}
export const gearNames=['Left hand','Right hand','Helm','Armor','Pants','Gloves','Boots','Wings','Pet / Helper','Pendant','Ring 1','Ring 2'];
export const text=value=>typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??'';
export const allItems=data=>[...(data?.inventory??[]).map(item=>({storage:'inventory',item})),...(data?.vault??[]).map(item=>({storage:'vault',item}))];
export function snapshotKey(data){return JSON.stringify([data?.identity,data?.character?.id,data?.character?.name,data?.accountOnline,data?.online,data?.inventoryTotal,data?.vaultTotal,data?.storageRules,allItems(data).map(({storage,item})=>[storage,item.id,item.itemSlot,item.width,item.height,item.level,item.durability,item.hasSkill,item.socketCount,item.options,item.currentOptions,item.advancedOptions,item.optionLinkIdentities,item.storageCapabilities,item.editCapabilities]).sort((a,b)=>String(a[1]).localeCompare(String(b[1])))]);}
export function snapshotReadStatus(data){
 if(!verifiedIdentity(data))return {ready:false,message:'La respuesta no corresponde a la cuenta y al personaje elegidos. Actualiza los datos.'};
 if(!Array.isArray(data.inventory)||!Number.isInteger(data.inventoryTotal)||data.inventoryTotal!==data.inventory.length||data.inventory.length>256)return {ready:false,message:'Inventory está incompleto. No se habilitaron cambios.'};
 if(!(data.vault===null||Array.isArray(data.vault))||data.vault===null&&data.vaultTotal!==null||Array.isArray(data.vault)&&(!Number.isInteger(data.vaultTotal)||data.vaultTotal!==data.vault.length||data.vault.length>256))return {ready:false,message:'Vault está incompleto. No se habilitaron cambios.'};
 const items=allItems(data),ids=items.map(({item})=>item?.id);
 if(ids.some(id=>typeof id!=='string'||!id)||new Set(ids).size!==ids.length)return {ready:false,message:'La identidad de los Items no es única. Actualiza antes de editar.'};
 const rules=data.storageRules,store=rules?.storeSegment;
 const segmentsValid=(segments,start,end)=>Array.isArray(segments)&&segments.length>0&&segments.every((s,n)=>s&&Number.isInteger(s.start)&&Number.isInteger(s.end)&&s.start===(n===0?start:segments[n-1].end)&&s.end>s.start&&s.end<=end&&(s.end-s.start)%rules.rowSize===0)&&segments.at(-1).end===end;
 if(!rules||!Number.isInteger(rules.rowSize)||rules.rowSize<1||rules.rowSize>16||!Number.isInteger(rules.equipmentSlots)||rules.equipmentSlots<1||rules.equipmentSlots>32||rules.inventoryStart!==rules.equipmentSlots||!Number.isInteger(rules.inventoryEnd)||rules.inventoryEnd<=rules.inventoryStart||rules.inventoryEnd>256||!Number.isInteger(rules.vaultEnd)||rules.vaultEnd<1||rules.vaultEnd>256||!segmentsValid(rules.inventorySegments,rules.inventoryStart,rules.inventoryEnd)||!segmentsValid(rules.vaultSegments,0,rules.vaultEnd))return {ready:false,message:'Las dimensiones de almacenamiento no están disponibles. Actualiza OpenMU y vuelve a consultar.'};
 if(store!==undefined&&(!store||!Number.isInteger(store.start)||!Number.isInteger(store.end)||store.start<rules.inventoryEnd||!segmentsValid([store],store.start,store.end)||store.end>256))return {ready:false,message:'Las dimensiones de Personal Store no están disponibles. Actualiza antes de editar.'};
 const storeCapacity=store?store.end-store.start:0;
 if(data.inventory.length>rules.inventoryEnd+storeCapacity||(data.vault?.length??0)>rules.vaultEnd)return {ready:false,message:'Inventory o Vault contienen más Items que casillas. Actualiza antes de editar.'};
 const occupied={inventory:new Set(),vault:new Set()};
 for(const {storage,item} of items){
  if(!Number.isInteger(item.itemSlot)||item.itemSlot<0||!Number.isInteger(item.width)||item.width<1||item.width>rules.rowSize||!Number.isInteger(item.height)||item.height<1||item.height>256)return {ready:false,message:'Un Item no ofrece una posición o tamaño completo. Actualiza antes de editar.'};
  if(storage==='inventory'&&item.itemSlot<rules.equipmentSlots){if(occupied.inventory.has(item.itemSlot))return {ready:false,message:'Hay dos Items en el mismo slot de Equipment. Actualiza.'};occupied.inventory.add(item.itemSlot);continue;}
  const segments=storage==='vault'?rules.vaultSegments:rules.inventorySegments;
  const segment=segments.find(s=>item.itemSlot>=s.start&&item.itemSlot<s.end)??(storage==='inventory'&&store&&item.itemSlot>=store.start&&item.itemSlot<store.end?store:null);
  if(!segment||(item.itemSlot-segment.start)%rules.rowSize+item.width>rules.rowSize)return {ready:false,message:'Un Item no encaja en las dimensiones guardadas. Actualiza.'};
  for(let y=0;y<item.height;y++)for(let x=0;x<item.width;x++){const slot=item.itemSlot+y*rules.rowSize+x;if(slot>=segment.end||occupied[storage].has(slot))return {ready:false,message:'La lectura contiene Items superpuestos o fuera de sus segmentos. Actualiza.'};occupied[storage].add(slot);}
 }
 return {ready:true,message:'Lectura completa de Inventory y Vault.'};
}
/** English for the read and edit status messages above, which are written in Spanish. */
const statusEnglish={
 'La respuesta no corresponde a la cuenta y al personaje elegidos. Actualiza los datos.':'The answer does not match the chosen account and character. Refresh the data.',
 'Inventory está incompleto. No se habilitaron cambios.':'Inventory is incomplete. Changes were not enabled.',
 'Vault está incompleto. No se habilitaron cambios.':'Vault is incomplete. Changes were not enabled.',
 'La identidad de los Items no es única. Actualiza antes de editar.':'The Items do not have unique identities. Refresh before editing.',
 'Las dimensiones de almacenamiento no están disponibles. Actualiza OpenMU y vuelve a consultar.':'The storage sizes are not available. Update OpenMU and load again.',
 'Las dimensiones de Personal Store no están disponibles. Actualiza antes de editar.':'The Personal Store sizes are not available. Refresh before editing.',
 'Inventory o Vault contienen más Items que casillas. Actualiza antes de editar.':'Inventory or Vault hold more Items than slots. Refresh before editing.',
 'Un Item no ofrece una posición o tamaño completo. Actualiza antes de editar.':'An Item has no complete position or size. Refresh before editing.',
 'Hay dos Items en el mismo slot de Equipment. Actualiza.':'Two Items share the same Equipment slot. Refresh.',
 'Un Item no encaja en las dimensiones guardadas. Actualiza.':'An Item does not fit the saved sizes. Refresh.',
 'La lectura contiene Items superpuestos o fuera de sus segmentos. Actualiza.':'The read has overlapping Items or Items outside their area. Refresh.',
 'Lectura completa de Inventory y Vault.':'Inventory and Vault fully loaded.',
 'No se conoce el estado de conexión de la cuenta. Actualiza antes de editar.':'The account’s connection state is unknown. Refresh before editing.',
 'La cuenta está conectada o usa Offline Helper. Sal del juego, detén el Helper y actualiza.':'The account is online or uses the Offline Helper. Leave the game, stop the Helper and refresh.',
 'Cuenta desconectada. Abre el Vault Keeper dentro del juego para crear el Vault, sal y actualiza.':'Account offline. Open the Vault Keeper in the game to create the Vault, leave and refresh.',
 'Cuenta desconectada. El servidor comprobará los requisitos antes de guardar.':'Account offline. The server checks the requirements before saving.'
};
export const statusMessageText=(message,language)=>language==='en'?statusEnglish[message]??message:message;
export function snapshotStatus(data){
 const read=snapshotReadStatus(data);if(!read.ready)return read;
 if(typeof data.online!=='boolean'||typeof data.accountOnline!=='boolean')return {ready:false,message:'No se conoce el estado de conexión de la cuenta. Actualiza antes de editar.'};
 if(data.online||data.accountOnline)return {ready:false,message:'La cuenta está conectada o usa Offline Helper. Sal del juego, detén el Helper y actualiza.'};
 return {ready:true,message:data.vault===null?'Cuenta desconectada. Abre el Vault Keeper dentro del juego para crear el Vault, sal y actualiza.':'Cuenta desconectada. El servidor comprobará los requisitos antes de guardar.'};
}
export function selectedItem(data,selection){
 if(!selection)return null;
 const store=data?.storageRules?.storeSegment;
 return allItems(data).find(({storage,item})=>storage===selection.storage&&item.id===selection.id&&(storage!=='inventory'||!store||item.itemSlot<store.start||item.itemSlot>=store.end));
}
export function validDestinations(data,selection,destination){
 if(!snapshotStatus(data).ready)return [];
 const entry=selectedItem(data,selection);if(!entry)return [];
 const status=storageMoveStatus(entry.item,entry.storage,destination);
 return status.allowed?availableMoveSlots(data,entry.item,entry.storage,destination):[];
}
export function destinationSlot(data,selection,destination,chosen){const slots=validDestinations(data,selection,destination);return slots.includes(chosen)?chosen:slots[0]??null;}
export function moveRequest(data,selection,destination,slot){
 if(!validDestinations(data,selection,destination).includes(slot))throw new Error('Esa casilla no es un destino permitido para este Item. Actualiza y elige otra.');
 return {action:'inventoryMove',characterName:data.identity.characterName,payload:{itemId:selection.id,from:selection.storage,to:destination==='equipment'?'inventory':destination,slot}};
}
const removalGuid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)&&!/^0{8}(?:-0{4}){3}-0{12}$/.test(value);
export function removeItemRequest(data,selection){
 const status=snapshotStatus(data);
 if(!status.ready)throw new Error(status.message);
 const entry=selectedItem(data,selection),owner=data.identity;
 if(!entry||![owner.accountId,owner.characterId,entry.item.id,entry.item.definitionId].every(removalGuid)||!['inventory','vault'].includes(entry.storage))
  throw new Error('No se pudo identificar el Item y su dueño. Actualiza antes de retirarlo.');
 const storage=entry.storage==='vault'?'vault':entry.item.itemSlot<data.storageRules.equipmentSlots?'equipment':'inventory';
 return {action:'itemRemove',characterName:owner.characterName,payload:{accountName:owner.accountName,accountId:owner.accountId,characterId:owner.characterId,itemId:entry.item.id,definitionId:entry.item.definitionId,storage,slot:entry.item.itemSlot}};
}
export function levelRequest(data,selection,level){
 if(!snapshotStatus(data).ready)throw new Error(snapshotStatus(data).message);
 const entry=selectedItem(data,selection),item=entry?.item,caps=item?.editCapabilities,current=item?.currentOptions;
 if(caps?.supported!==true||!current||!Number.isInteger(caps.maximumLevel)||caps.maximumLevel<0||caps.maximumLevel>255||!Number.isInteger(level)||level<0||level>caps.maximumLevel||!Number.isInteger(current.level)||typeof current.skill!=='boolean'||typeof current.luck!=='boolean'||!Number.isInteger(current.optionLevel)||!Number.isInteger(current.excellentOptions))throw new Error('Este Item no ofrece una edición de Level válida.');
 if(level===current.level)throw new Error('El Level elegido ya coincide con el actual.');
 return {action:'equipment',characterName:data.identity.characterName,payload:{itemId:item.id,storage:entry.storage,level,skill:current.skill,luck:current.luck,optionLevel:current.optionLevel,excellentOptions:current.excellentOptions}};
}
export const optionKeys=['level','skill','luck','optionLevel','excellentOptions'];
export const optionValues=item=>Object.fromEntries(optionKeys.map(key=>[key,item?.currentOptions?.[key]]));
export const defaultOptions=()=>({level:0,skill:false,luck:false,optionLevel:0,excellentOptions:0});
export const requiresExcellentSkill=caps=>caps?.excellentRequiresSkill??(caps?.skill===true&&Array.isArray(caps.excellent)&&caps.excellent.length>0);
export function optionCapabilityStatus(caps){
 const valid=caps&&typeof caps.supported==='boolean'&&Number.isInteger(caps.maximumLevel)&&caps.maximumLevel>=0&&caps.maximumLevel<=255&&typeof caps.skill==='boolean'&&typeof caps.luck==='boolean'&&Array.isArray(caps.optionLevels)&&caps.optionLevels.length>0&&caps.optionLevels.includes(0)&&new Set(caps.optionLevels).size===caps.optionLevels.length&&caps.optionLevels.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&Array.isArray(caps.excellent)&&caps.excellent.every(o=>o&&Number.isInteger(o.mask)&&o.mask>0&&o.mask<=128&&(o.mask&(o.mask-1))===0&&typeof o.name==='string'&&o.name.length>0)&&new Set(caps.excellent.map(o=>o.mask)).size===caps.excellent.length;
 return {ready:!!valid,message:valid?'Sólo se ofrecen Options configuradas para este Item.':'No se recibieron las capacidades completas. Actualiza antes de editar Options.'};
}
export function validateOptions(caps,values,{creation=false}={}){
 const status=optionCapabilityStatus(caps);if(!status.ready)throw new Error(status.message);
 const mask=caps.excellent.reduce((n,o)=>n|o.mask,0);
 if(!values||!Number.isInteger(values.level)||values.level<0||values.level>caps.maximumLevel||typeof values.skill!=='boolean'||typeof values.luck!=='boolean'||!caps.optionLevels.includes(values.optionLevel)||!Number.isInteger(values.excellentOptions)||values.excellentOptions<0||values.excellentOptions>255||(values.excellentOptions&~mask)!==0||values.skill&&!caps.skill||values.luck&&!caps.luck||!creation&&!caps.supported)throw new Error('Elige solamente Level y Options disponibles para este Item.');
 if(values.excellentOptions&&requiresExcellentSkill(caps)&&!values.skill)throw new Error('Estas Excellent Options requieren Skill. Activa Skill o quita Excellent.');
 return Object.fromEntries(optionKeys.map(key=>[key,values[key]]));
}
export function optionsRequest(data,selection,values){
 const status=snapshotStatus(data);if(!status.ready)throw new Error(status.message);
 const entry=selectedItem(data,selection);if(!entry)throw new Error('Selecciona el Item que quieres editar.');
 const options=validateOptions(entry.item.editCapabilities,values);
 if(optionKeys.every(key=>entry.item.currentOptions?.[key]===options[key]))throw new Error('Las Options elegidas ya coinciden con las actuales.');
 return {action:'equipment',characterName:data.identity.characterName,payload:{itemId:entry.item.id,storage:entry.storage,...options}};
}
export function ancientChoices(caps){
 const sets=caps?.ancientSets;
 return Array.isArray(sets)&&sets.every(s=>s&&typeof s.setId==='string'&&s.setId.length>0&&typeof s.name==='string'&&Number.isInteger(s.discriminator)&&s.discriminator>0&&s.discriminator<=255&&Array.isArray(s.bonusLevels)&&s.bonusLevels.length>0&&s.bonusLevels.every(n=>Number.isInteger(n)&&n>=0&&n<=255)&&new Set(s.bonusLevels).size===s.bonusLevels.length)&&new Set(sets.map(s=>s.setId)).size===sets.length?sets:[];
}
export function ancientValues(item){
 const sets=Array.isArray(item?.advancedOptions?.ancientSets)?item.advancedOptions.ancientSets:[],bonuses=Array.isArray(item?.advancedOptions?.ancientBonusOptions)?item.advancedOptions.ancientBonusOptions:[],choice=ancientChoices(item?.editCapabilities).find(s=>sets.length===1&&s.setId===sets[0].setId),bonusLevel=bonuses.length===1?bonuses[0].level:bonuses.length===0?0:null;
 return choice&&choice.bonusLevels?.includes(bonusLevel)?{setId:choice.setId,bonusLevel}:{setId:null,bonusLevel:0};
}
export function validateAncient(caps,values,{creation=false}={}){
 if(!values||!Number.isInteger(values.bonusLevel)||values.bonusLevel<0||values.bonusLevel>255)throw new Error('Elige un Ancient Bonus válido.');
 if(values.setId===null){if(values.bonusLevel!==0||!creation&&caps?.ancientCanClear!==true)throw new Error('Este Item no permite quitar Ancient.');return {setId:null,bonusLevel:0};}
 const choices=ancientChoices(caps).filter(s=>s.setId===values.setId);
 if(caps?.ancient!==true||caps.ancientClassQualified!==true||caps.ancientDisabledReason!==null||choices.length!==1||!Array.isArray(choices[0].bonusLevels)||!choices[0].bonusLevels.includes(values.bonusLevel))throw new Error('Elige un set Ancient y Bonus ofrecidos para este Item, su Level y el personaje.');
 return {setId:choices[0].setId,bonusLevel:values.bonusLevel};
}
export function ancientRequest(data,selection,values){
 const status=snapshotStatus(data);if(!status.ready)throw new Error(status.message);
 const entry=selectedItem(data,selection);if(!entry||!Array.isArray(entry.item.advancedOptions?.ancientSets)||!Array.isArray(entry.item.advancedOptions?.ancientBonusOptions))throw new Error('Faltan los datos Ancient del Item. Actualiza.');
 const ancient=validateAncient(entry.item.editCapabilities,values);
 if(ancient.setId!==null&&JSON.stringify(ancient)===JSON.stringify(ancientValues(entry.item)))throw new Error('Ancient ya coincide con el actual.');
 return {action:'equipmentAncient',characterName:data.identity.characterName,payload:{itemId:entry.item.id,storage:entry.storage,...ancient}};
}
export function creationCapabilitiesMatch(result,data,itemId,options){
 return !!result&&verifiedIdentity(data)&&Object.keys(data.identity).every(key=>result.identity?.[key]===data.identity[key])&&result.itemId===itemId&&result.level===options.level&&optionKeys.every(key=>result.options?.[key]===options[key])&&optionCapabilityStatus(result.editCapabilities).ready;
}
export function itemRequest(data,definition,options,ancient,vault=false,fenrirVariant=null){
 const status=snapshotStatus(data);if(!status.ready)throw new Error(status.message);
 if(!definition?.id)throw new Error('Elige un Item del catálogo.');
 if(vault&&data.vault===null)throw new Error('El Vault no existe todavía. Abre el Vault Keeper dentro del juego y actualiza.');
 const normal=validateOptions(definition.editCapabilities,options,{creation:true}),a=validateAncient(definition.editCapabilities,ancient,{creation:true});
 return {action:'item',characterName:data.identity.characterName,itemId:definition.id,...normal,ancientSetId:a.setId,ancientBonusLevel:a.bonusLevel,vault,...(fenrirVariant?{fenrirVariant}:{})};
}

/** Single-cell Jewels delivered in a batch at Level 0: Bless, Soul, Chaos, Life, Creation, Guardian, Gemstone, Harmony. */
export const BATCH_JEWELS=Object.freeze(['14:13','14:14','12:15','14:16','14:22','14:31','14:41','14:42']);
export const isBatchJewel=definition=>Number.isInteger(definition?.group)&&Number.isInteger(definition?.number)&&BATCH_JEWELS.includes(definition.group+':'+definition.number);
export function kundunBatchEligible(definition,level){
 return definition?.width===1&&definition.height===1&&Number.isInteger(level)&&level<=definition.maxLevel
  &&(definition.group===14&&definition.number===11&&level>=8&&level<=12||isBatchJewel(definition)&&level===0);
}

/** A 1 × 1 box uses one empty cell. Count only the verified storage geometry. */
export function kundunBatchSpace(data,vault){
 const status=snapshotStatus(data);
 if(!status.ready)return {ready:false,reason:data?.online||data?.accountOnline?'online':'invalidSnapshot'};
 const storage=vault?'vault':'inventory',items=data[storage];
 if(items===null)return {ready:false,reason:'missingVault'};
 const slots=availableMoveSlots(data,{width:1,height:1},null,storage);
 return {ready:true,slots,free:slots.length};
}

export function kundunBatchRequest(data,definition,level,quantity,vault=false){
 if(!kundunBatchEligible(definition,level)||!removalGuid(definition.id))throw new Error('Elige una Box of Kundun o un Jewel válido. / Choose a valid Box of Kundun or Jewel.');
 if(!Number.isInteger(quantity)||quantity<2||quantity>KUNDUN_BATCH_MAXIMUM||typeof vault!=='boolean')throw new Error('Elige entre 2 y 30 Items para la entrega por lote. / Choose 2 to 30 Items for a batch delivery.');
 const space=kundunBatchSpace(data,vault);
 if(!space.ready||quantity>space.free)throw new Error('El destino no tiene espacio comprobado para el lote. Actualiza o libera casillas.');
 return {action:'itemBatch',characterName:data.identity.characterName,itemId:definition.id,level,quantity,vault};
}

function compactSlots(slots){
 const ranges=[];
 for(const slot of [...slots].sort((a,b)=>a-b)){
  const current=ranges.at(-1);
  if(current&&slot===current[1]+1)current[1]=slot;
  else ranges.push([slot,slot]);
 }
 return ranges.map(([start,end])=>start===end?String(start):start+'–'+end).join(', ');
}
/** Local drafts belong to one verified recipient and one exact source Item. */
export const itemDraftBase=entry=>JSON.stringify([entry.storage,entry.item.id,entry.item.definitionId,entry.item.itemSlot,entry.item.level,entry.item.currentOptions,entry.item.advancedOptions]);
const originalDraft=(entry,kind)=>kind==='sockets'?initialSocketDraft(entry.item):kind==='harmony'?initialHarmonyDraft(entry.item):kind==='ancient'?ancientValues(entry.item):optionValues(entry.item);
export function createItemDrafts(){
 const drafts=new Map(),stamp=(identity,entry)=>JSON.stringify([identity,entry.storage,entry.item.id]),signature=entry=>JSON.stringify([itemDraftBase(entry),entry.item.editCapabilities,entry.item.optionLinkIdentities,entry.item.durability]);
 return {
  get(identity,entry,kind='options'){const key=stamp(identity,entry),draft=drafts.get(key);if(draft&&draft.source!==signature(entry)){drafts.delete(key);return originalDraft(entry,kind);}return structuredClone(draft?.[kind]??originalDraft(entry,kind));},
  has(identity,entry,kind='options'){this.get(identity,entry,kind);return !!drafts.get(stamp(identity,entry))?.[kind];},
  set(identity,entry,values,kind='options'){const key=stamp(identity,entry),source=signature(entry),old=drafts.get(key),draft=old?.source===source?structuredClone(old):{source,base:itemDraftBase(entry)};const original=originalDraft(entry,kind);if(JSON.stringify(values)===JSON.stringify(original)){delete draft[kind];if(kind==='harmony')delete draft.harmonyCatalogFingerprint;if(kind==='sockets')delete draft.socketSourceContext;}else{draft[kind]=structuredClone(values);if(kind==='harmony')draft.harmonyCatalogFingerprint=entry.item.editCapabilities?.harmonyDetails?.catalogFingerprint;if(kind==='sockets')draft.socketSourceContext=socketDraftContext(identity,entry);}if(draft.options||draft.ancient||draft.harmony||draft.sockets){if(!drafts.has(key)&&drafts.size>=80)throw new Error('Ya hay 80 borradores de Items en esta pestaña. Descarta alguno antes de editar otro Item.');drafts.set(key,draft);}else drafts.delete(key);},
  discard(identity,entry,kind='options'){const key=stamp(identity,entry),draft=drafts.get(key);if(draft){delete draft[kind];if(kind==='harmony')delete draft.harmonyCatalogFingerprint;if(kind==='sockets')delete draft.socketSourceContext;if(!draft.options&&!draft.ancient&&!draft.harmony&&!draft.sockets)drafts.delete(key);}},
  reconcile(data){for(const [key,draft]of drafts){const [identity,storage,id]=JSON.parse(key);if(JSON.stringify(identity)!==JSON.stringify(data?.identity))continue;const entry=allItems(data).find(e=>e.storage===storage&&e.item.id===id);if(!entry||signature(entry)!==draft.source)drafts.delete(key);}},
  exportRecords(){return [...drafts].map(([key,value])=>{const [identity,storage,itemId]=JSON.parse(key);return {identity,storage,itemId,base:value.base,...(value.options?{options:structuredClone(value.options)}:{}),...(value.ancient?{ancient:structuredClone(value.ancient)}:{}),...(value.harmony?{harmony:structuredClone(value.harmony),harmonyCatalogFingerprint:value.harmonyCatalogFingerprint}:{}),...(value.sockets?{sockets:structuredClone(value.sockets),socketSourceContext:value.socketSourceContext}:{})};});},
  restoreRecords(records,data){
   if(!Array.isArray(records)||records.length>80)return {restored:0,discarded:1};
   let restored=0,discarded=0;
   for(const row of records){
    if(JSON.stringify(row?.identity)!==JSON.stringify(data?.identity))continue;
    const entry=allItems(data).find(item=>item.storage===row.storage&&item.item.id===row.itemId);
    if(!entry||row.base!==itemDraftBase(entry)||Object.keys(row).some(key=>!['identity','storage','itemId','base','options','ancient','harmony','harmonyCatalogFingerprint','sockets','socketSourceContext'].includes(key))){discarded++;continue;}
    try{
     if(Object.hasOwn(row,'sockets')!==Object.hasOwn(row,'socketSourceContext'))throw Error('Falta el contexto v3 del borrador Sockets.');
     if(row.sockets){if(row.socketSourceContext!==socketDraftContext(data.identity,entry))throw Error('El origen Sockets cambió.');socketProposal({identity:data.identity,item:entry.item,storage:entry.storage,online:data.online,accountOnline:data.accountOnline},row.sockets);}
     if(row.options){this.set(data.identity,entry,validateOptions(entry.item.editCapabilities,row.options));}
     if(row.ancient){this.set(data.identity,entry,validateAncient(entry.item.editCapabilities,row.ancient),'ancient');}
     if(row.harmony){if(row.harmonyCatalogFingerprint!==entry.item.editCapabilities?.harmonyDetails?.catalogFingerprint)throw Error('El catálogo Harmony cambió.');harmonyProposal({identity:data.identity,item:entry.item,storage:entry.storage,online:data.online,accountOnline:data.accountOnline},row.harmony);this.set(data.identity,entry,row.harmony,'harmony');}
     if(row.sockets)this.set(data.identity,entry,row.sockets,'sockets');
     restored++;
    }catch{discarded++;}
   }
   return {restored,discarded};
  },
  clear(){drafts.clear();}
 };
}

function englishEquipmentFields(fields,before,after,key){
 const place=snapshot=>{
  if(snapshot.storage==='vault')return 'Vault · cell '+snapshot.slot;
  if(snapshot.slot<12)return 'Equipment · '+gearNames[snapshot.slot];
  return 'Inventory · cell '+snapshot.slot;
 };
 if(key==='equipmentAncient'){
  const sets=snapshot=>snapshot.ancientSets.map(set=>text(set.name)||'Unnamed Ancient set').join(' · ')||'No Ancient';
  const bonuses=snapshot=>snapshot.ancientBonusOptions.map(bonus=>(text(bonus.name)||'Unnamed Ancient Bonus')+' · Level '+bonus.level).join(' · ')||'No Ancient Bonus';
  return {...fields,
   Objeto:text(after.name)||'Item',
   Ubicación:place(after),
   'Ancient set':sets(before)+' → '+sets(after),
   'Ancient Bonus':bonuses(before)+' → '+bonuses(after),
   'Se conserva':'Item identity, Durability, Options, other sets, Harmony, Sockets, Stats, Skills and Resets.',
  };
 }
 const yes=value=>value?'Yes':'No';
 const excellent=snapshot=>snapshot.excellentNames.map(text).join(' · ')||'No Excellent';
 return {...fields,
  Destino:place(before)+' → '+place(after),
  Skill:yes(before.skill)+' → '+yes(after.skill),
  Luck:yes(before.luck)+' → '+yes(after.luck),
  Excellent:excellent(before)+' → '+excellent(after),
  'Se conserva':'Durability, Item identity, Ancient, Harmony, Sockets, Stats, Skills, Resets and other Items.',
 };
}

export function previewFields(result,body,data,language,{mapNames={0:'Lorencia'}}={}){
 const t=(es,en)=>language==='en'?en:es;
 if(!result||typeof result.id!=='string'||!/^[a-f0-9]{48}$/.test(result.id)||typeof result.title!=='string'||!result.title)throw new Error('El servidor no devolvió una confirmación válida.');
 if(!verifiedIdentity(data)||body.characterName!==data.identity.characterName)throw new Error('El destinatario cambió.');
 const recipient={'Cuenta':data.identity.accountName,'Personaje':data.identity.characterName};
 if(body.action==='item'){
  const responseIdentities=[result.before?.identity,result.after?.identity];if(responseIdentities.some(responseIdentity=>!responseIdentity||Object.keys(data.identity).some(key=>responseIdentity[key]!==data.identity[key])))throw new Error('La vista previa de entrega pertenece a otro destinatario.');
  const after=result.after?.addItem,fields=['itemId',...optionKeys,'ancientSetId','ancientBonusLevel','vault'];
  if(!after||fields.some(key=>after[key]!==body[key])||(after.fenrirVariant??null)!==(body.fenrirVariant??null)||!Number.isInteger(after.slot)||after.slot<0||after.slot>255)throw new Error('La entrega del servidor no coincide con el Item, Options, Ancient o destino elegidos.');
  return {...recipient,'Item':text(result.after?.addItemDetails?.name)||body.itemId,'Destino':after.vault?t('Vault de la cuenta · posición ','Account Vault · cell ')+after.slot:t('Inventory · posición ','Inventory · cell ')+after.slot,'Level':'+'+after.level,'Skill':after.skill?t('Sí','Yes'):'No','Luck':after.luck?t('Sí','Yes'):'No','Option':after.optionLevel,'Excellent':result.after?.addItemDetails?.excellentNames?.map(text).join(' · ')||String(after.excellentOptions),'Ancient set':after.ancientSetId===null?t('Sin Ancient','No Ancient'):text(result.after?.addItemDetails?.ancientSetName)||after.ancientSetId,'Ancient Bonus':after.ancientBonusLevel,...(after.fenrirVariant?{'Fenrir Variant':after.fenrirVariant}:{}),'Operación del servidor':result.title};
 }
 if(result.before?.id!==data.identity.characterId||result.after?.id!==data.identity.characterId)throw new Error('La vista previa pertenece a otro personaje.');
 if(body.action==='itemBatch'){
  const batch=result.after.itemBatch,space=kundunBatchSpace(data,body.vault);
  const ownIdentity=['accountName','accountId','characterName','characterId'].every(key=>result.before.identity?.[key]===data.identity[key]&&result.after.identity?.[key]===data.identity[key]);
  const item=variantName({group:14,number:11},body.level);
  if(!ownIdentity||!item||!Number.isInteger(body.level)||body.level<8||body.level>12||!removalGuid(body.itemId)||!Number.isInteger(body.quantity)||body.quantity<2||body.quantity>KUNDUN_BATCH_MAXIMUM
   ||typeof body.vault!=='boolean'||!batch||['itemId','level','quantity','vault'].some(key=>batch[key]!==body[key])||![item,'Box of Luck'].includes(text(batch.name))
   ||!space.ready||!Array.isArray(batch.slots)||batch.slots.length!==body.quantity||new Set(batch.slots).size!==batch.slots.length
   ||batch.freeBefore!==space.free||batch.slots.some(slot=>!space.slots.includes(slot)))
   throw new Error(t('La revisión no confirma la variante, el destino o las casillas libres del lote. Actualiza y vuelve a revisar.','The review cannot confirm the variant, destination, or empty cells for this batch. Refresh and review again.'));
  return {...recipient,'Item':item,'Cantidad':batch.quantity,'Destino':batch.vault?t('Vault de la cuenta','Account Vault'):t('Inventory del personaje','Character Inventory'),
   'Espacio libre':batch.freeBefore+' → '+(batch.freeBefore-batch.quantity),'Casillas':compactSlots(batch.slots)};
 }
 if(body.action==='itemRemove'){
  const target=body.payload,before=result.before.itemRemove,after=result.after.itemRemove;
  const entry=selectedItem(data,{id:target.itemId,storage:target.storage==='vault'?'vault':'inventory'});
  if(!entry||![result.before,result.after].every(change=>['accountName','accountId','characterName','characterId'].every(key=>change.identity?.[key]===data.identity[key]))
   ||!Object.entries(removeItemRequest(data,{id:target.itemId,storage:entry.storage}).payload).every(([key,value])=>target[key]===value)
   ||!['itemId','definitionId','storage','slot'].every(key=>before?.[key]===target[key]&&after?.[key]===before?.[key])
   ||before.level!==entry.item.level||before.durability!==entry.item.durability||text(before.name)!==text(entry.item.name)||after.removed!==true)
   throw new Error('La revisión no confirma la retirada del Item, la posición y el dueño elegidos.');
  return {...recipient,'Item':itemCaption(entry.item),'Ubicación':target.storage==='vault'?'Vault · '+target.slot:target.storage==='equipment'?'Equipment · '+(gearNames[target.slot]??target.slot):'Inventory · '+target.slot};
 }
 if(body.action==='teleport'){
  // Rescue or Move: the server re-checks the map, the coordinates and, offline, that the tile is walkable.
  const want=result.after?.requestedValues;
  if(!want||want.mapNumber!==body.mapNumber||want.x!==body.x||want.y!==body.y||!Number.isInteger(result.before?.x)||!Number.isInteger(result.before?.y))throw new Error(t('La revisión no confirma el destino elegido.','The review does not confirm the chosen destination.'));
  return {...recipient,[t('Posición actual','Current position')]:'('+result.before.x+', '+result.before.y+')',[t('Destino','Destination')]:(mapNames[want.mapNumber]??t('Mapa ','Map ')+want.mapNumber)+' ('+want.x+', '+want.y+')',[t('Conexión','Connection')]:data.online?t('En el juego: se mueve al instante','In game: moves instantly'):t('Desconectado: aparece ahí al entrar','Offline: appears there on next login')};
 }
 if(body.action==='equipmentSockets')return socketPreviewFields(result,body,data,language);
 if(body.action==='equipmentHarmony')return harmonyPreviewFields(result,body,data,language);
 const key=body.action==='equipment'?'equipment':body.action==='equipmentAncient'?'equipmentAncient':body.action==='inventoryMove'?'inventoryMove':null,before=result.before?.[key],after=result.after?.[key];
 if(!key||before?.itemId!==body.payload.itemId||after?.itemId!==body.payload.itemId)throw new Error('La vista previa pertenece a otro Item.');
 const entry=allItems(data).find(x=>x.item.id===body.payload.itemId);
 if(!entry||before.storage!==entry.storage||before.slot!==entry.item.itemSlot||before.level!==entry.item.currentOptions?.level)throw new Error('El Item cambió de ubicación u Options. Actualiza y vuelve a revisar.');
 if(key==='inventoryMove'&&(after.storage!==body.payload.to||after.slot!==body.payload.slot))throw new Error('El destino de la vista previa no coincide con el elegido.');
 if(key==='equipmentAncient'){
  const source=entry.item.advancedOptions;
  const sets=rows=>rows?.map(s=>[s.setId,s.discriminator]).sort(),bonuses=rows=>rows?.map(o=>[o.optionId,o.index,o.level]).sort();
  if(after.storage!==entry.storage||after.slot!==entry.item.itemSlot||after.level!==before.level||JSON.stringify(sets(before.ancientSets))!==JSON.stringify(sets(source?.ancientSets))||JSON.stringify(bonuses(before.ancientBonusOptions))!==JSON.stringify(bonuses(source?.ancientBonusOptions)))throw new Error('Ancient cambió desde la lectura. Actualiza y vuelve a revisar.');
  const a=validateAncient(entry.item.editCapabilities,body.payload),choice=entry.item.editCapabilities.ancientSets?.find(s=>s.setId===a.setId);
  if(!Array.isArray(after.ancientSets)||!Array.isArray(after.ancientBonusOptions)||(a.setId===null?after.ancientSets.length!==0||after.ancientBonusOptions.length!==0:after.ancientSets.length!==1||after.ancientSets[0].setId!==a.setId||after.ancientSets[0].discriminator!==choice.discriminator||a.bonusLevel===0&&after.ancientBonusOptions.length!==0||a.bonusLevel!==0&&(after.ancientBonusOptions.length!==1||after.ancientBonusOptions[0].level!==a.bonusLevel)))throw new Error('Ancient o su Bonus no coinciden con lo elegido.');
 }else{
  if(optionKeys.some(key=>before[key]!==entry.item.currentOptions?.[key]))throw new Error('Las Options actuales cambiaron. Actualiza y vuelve a revisar.');
  const expected=key==='equipment'?body.payload:entry.item.currentOptions;
  if(optionKeys.some(key=>after[key]!==expected[key])||key==='equipment'&&(after.storage!==entry.storage||after.slot!==entry.item.itemSlot))throw new Error('La edición del servidor no coincide con todas las Options elegidas.');
 }
 const fields=renderEquipmentPreview(result,body);
 return {...recipient,...(language==='en'?englishEquipmentFields(fields,before,after,key):fields)};
}
/** One fresh preview, tied to selection and loaded state. Consumed before any APPLY await. */
export function createPreviewGate(){
 let epoch=0,request=0,current=null,applying=false,uncertain=false;
 return {
  invalidate(){epoch++;request++;current=null;},
  get applying(){return applying;},get uncertain(){return uncertain;},get pending(){return current;},
  begin(key,selection){if(applying||uncertain)throw new Error('Actualiza el estado antes de preparar otro cambio.');current=null;return {epoch,request:++request,key,selection:JSON.stringify(selection)};},
  accept(ticket,result,body,key,selection,fields){if(applying||uncertain||ticket.epoch!==epoch||ticket.request!==request||ticket.key!==key||ticket.selection!==JSON.stringify(selection))return false;current={result,body,key,selection:ticket.selection,epoch,fields,expires:Math.min(Date.now()+225000,Number.isFinite(Date.parse(result.expiresAt))?Date.parse(result.expiresAt):Infinity)};return true;},
  consume(key,selection){const p=current;current=null;if(!p||applying||uncertain||p.epoch!==epoch||p.key!==key||p.selection!==JSON.stringify(selection)||p.expires<=Date.now())throw new Error('La vista previa venció o cambió la selección. Revisa de nuevo.');applying=true;return p;},
  finish(failed=false){applying=false;uncertain=failed;current=null;epoch++;request++;},
  acknowledgeRead(){if(!applying)uncertain=false;}
 };
}
