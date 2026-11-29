// Proposed Harmony contract. The active panel and backend do not import this module.
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=value=>guid.test(value??'')&&value.toLowerCase()!=='00000000-0000-0000-0000-000000000000';
const identityKeys=['accountId','accountName','characterId','characterName'];
const translator=language=>(es,en)=>language==='en'?en:es;
const reasons=t=>({ancient:t('Este Item tiene Ancient. Las reglas actuales del servidor no admiten combinarlo con Harmony.','This Item has Ancient. The server does not allow it to be combined with Harmony.'),socket:t('Este Item está configurado para Sockets y no ofrece Harmony compatible.','This Item is configured for Sockets and has no compatible Harmony Options.'),catalogMissing:t('No se recibió un catálogo Harmony completo. Actualiza antes de editar.','The Harmony catalog is incomplete. Refresh before editing.'),catalogAmbiguous:t('La configuración contiene opciones ambiguas. Se necesita revisar el catálogo.','The catalog contains ambiguous Options. Review its configuration.'),inactiveLevel:t('El Level de este Item no habilita una Option Harmony.','This Item Level does not support any Harmony Option.'),unsupported:t('La edición de Harmony todavía no está disponible para este Item.','Harmony editing is unavailable for this Item.')});
const plain=value=>typeof value==='string'?value.split('||')[0]:typeof value?.valueInNeutralLanguage==='string'?value.valueInNeutralLanguage:'';
export function currentHarmony(item,language){
 const t=translator(language);
 const rows=item?.advancedOptions?.harmonyOptions;
 if(!Array.isArray(rows)||rows.length>1)return null;
 if(rows.length===0)return {optionId:null,level:0,name:t('Sin Harmony','No Harmony'),valueText:t('Sin efecto adicional','No additional effect')};
 const row=rows[0];return validId(row?.id)&&validId(row?.optionId)&&row.index===0&&Number.isInteger(row.level)&&row.level>=0&&row.level<=15?{optionId:row.optionId,level:row.level,name:plain(row.name)||t('Harmony actual','Current Harmony'),valueText:plain(row.valueText)||'Level '+row.level}:null;
}
export function harmonyStatus(context,language){
 const t=translator(language),copy=reasons(t);
 const {identity,item,storage,online,accountOnline}=context??{},caps=item?.editCapabilities?.harmonyDetails,current=currentHarmony(item,language);
 if(!current)return {ready:false,reason:t('La lectura de Harmony está incompleta o necesita conciliación.','The Harmony reading is incomplete or needs verification.')};
 if(!identity||!identityKeys.every(key=>typeof identity[key]==='string'&&identity[key])||!validId(identity.accountId)||!validId(identity.characterId))return {ready:false,reason:t('Selecciona una cuenta y un personaje verificados.','Select a verified account and character.')};
 if(online!==false||accountOnline!==false)return {ready:false,reason:t('La cuenta está conectada o usa Offline Helper. Sal del juego y actualiza.','The account is online or using Offline Helper. Sign out of the game and refresh.')};
 if(!['inventory','vault'].includes(storage)||!validId(item?.id)||!validId(item?.definitionId)||!Number.isInteger(item?.level)||item.level<0||item.level>255)return {ready:false,reason:t('Selecciona un Item guardado en Equipment, Inventory o Vault.','Select a saved Item in Equipment, Inventory or Vault.')};
 if(caps?.version!==1)return {ready:false,reason:t('Este Item no ofrece edición Harmony por ahora. Puedes consultar su valor actual.','Harmony is read only for this Item. You can view its saved value.')};
 const binding=caps?.binding;
 if(caps?.version!==1||!binding||!identityKeys.every(key=>binding.identity?.[key]===identity[key])||binding.itemId!==item.id||binding.definitionId!==item.definitionId||binding.storage!==storage||binding.itemLevel!==item.level||!/^[a-f0-9]{64}$/.test(caps.catalogFingerprint??''))return {ready:false,reason:t('La lectura no corresponde a este Item o cambió su Level. Actualiza el catálogo.','The data belongs to another Item or the Level changed. Refresh the catalog.')};
 const choices=caps.choices;
 if(typeof caps.eligible!=='boolean'||typeof caps.canClear!=='boolean'||!Array.isArray(choices)||choices.length>15||new Set(choices.map(row=>row?.optionId)).size!==choices.length)return {ready:false,reason:copy.catalogMissing};
 if(choices.some(row=>!validId(row?.optionId)||!plain(row.name)||plain(row.name).length>4096||!Array.isArray(row.levels)||row.levels.length===0||row.levels.length>16||new Set(row.levels.map(value=>value?.level)).size!==row.levels.length||row.levels.some(value=>!Number.isInteger(value?.level)||value.level<0||value.level>15||!Number.isInteger(value.requiredItemLevel)||value.requiredItemLevel<0||value.requiredItemLevel>item.level||!plain(value.valueText)||plain(value.valueText).length>4096)))return {ready:false,reason:copy.catalogMissing};
 const normalized=choices.map(option=>({...option,name:plain(option.name),levels:option.levels.map(level=>({...level,valueText:plain(level.valueText)}))}));
 const currentChoice=normalized.find(option=>option.optionId===current.optionId),currentLevel=currentChoice?.levels.find(level=>level.level===current.level),readableCurrent={...current,name:currentChoice?.name??current.name,valueText:currentLevel?.valueText??current.valueText};
 return {ready:true,current:readableCurrent,caps,choices:normalized,canAdd:caps.eligible&&choices.length>0,canClear:caps.canClear&&current.optionId!==null,reason:caps.eligible?null:copy[caps.reasonCode]??copy.unsupported};
}
export function harmonyDraft(item){const current=currentHarmony(item);return current?{optionId:current.optionId,level:current.level}:{optionId:null,level:0};}
export function harmonyProposal(context,draft,language){
 const t=translator(language),status=harmonyStatus(context,language);if(!status.ready)throw Error(status.reason);
 if(!draft||Object.keys(draft).sort().join(',')!=='level,optionId'||!Number.isInteger(draft.level))throw Error('Elige una Option Harmony y un Level válidos.');
 let after={optionId:null,level:0,name:t('Sin Harmony','No Harmony'),valueText:t('Sin efecto adicional','No additional effect')};
 if(draft.optionId===null){if(draft.level!==0||!status.canClear)throw Error('Este Item no tiene Harmony que pueda quitarse.');}
 else {const option=status.choices.find(row=>row.optionId===draft.optionId),level=option?.levels.find(row=>row.level===draft.level);if(!status.canAdd||!option||!level)throw Error('Elige solamente una Option y Level ofrecidos para este Item.');after={optionId:option.optionId,level:level.level,name:plain(option.name),valueText:plain(level.valueText)};}
 if(status.current.optionId===after.optionId&&status.current.level===after.level)throw Error('Harmony ya coincide con el valor elegido.');
 const slots=['Left Hand','Right Hand','Helm','Armor','Pants','Gloves','Boots','Wings','Pet / Helper','Pendant','Ring 1','Ring 2'],slot=context.item.itemSlot;
 const target={account:context.identity.accountName,character:context.identity.characterName,item:plain(context.item.name)||'Item',level:context.item.level,location:context.storage==='vault'?t('Vault · posición ','Vault · cell ')+slot:slot<12?'Equipment · '+(slots[slot]??slot):t('Inventory · posición ','Inventory · cell ')+slot};
 return {target,before:status.current,after,body:{action:'equipmentHarmony',characterName:context.identity.characterName,payload:{itemId:context.item.id,storage:context.storage,optionId:after.optionId,level:after.level,catalogFingerprint:status.caps.catalogFingerprint}}};
}
export function highestHarmonyLevel(context,optionId){const status=harmonyStatus(context),option=status.ready&&status.canAdd?status.choices.find(row=>row.optionId===optionId):null;if(!option)throw Error('Elige primero una Option configurada.');return Math.max(...option.levels.map(row=>row.level));}
