// Existing offline Items only. Effects and valid Sphere Levels come from OpenMU.
export const SOCKET_TYPE='aab309d3-cd97-4f77-ae1b-e9f904102502';
export const SOCKET_BONUS_TYPE='43da2c68-d6e1-4b94-adb1-8864d92f8fb9';
const id=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const keys=(value,names)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).sort().join(',')===[...names].sort().join(',');
const whole=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
const readable=value=>typeof value==='string'&&value.trim().length>0&&value.length<=4096&&!/[\u0000-\u001f\u007f]/.test(value);
const identityKeys=['accountName','accountId','characterName','characterId'];
const translator=language=>(es,en)=>language==='en'?en:es;
const reasons=t=>({unsupported:t('Este Item no ofrece edición de Sockets. Puedes consultar su estado actual.','Sockets are read only for this Item. You can view their saved state.'),catalogMissing:t('Falta el catálogo de Seeds configurados. Actualiza antes de editar.','The Seed catalog is incomplete. Refresh before editing.'),catalogAmbiguous:t('El catálogo contiene opciones ambiguas y necesita revisión.','The catalog contains ambiguous Options. Review its configuration.'),invalidCurrent:t('La lectura de Sockets necesita conciliación antes de editar.','Verify the saved Sockets before editing.'),ancient:t('Las reglas actuales no combinan Ancient con Sockets. Ancient tiene su propio editor.','The server does not allow Ancient with Sockets. Use the dedicated Ancient editor.'),harmony:t('Las reglas actuales no combinan Harmony con Sockets. Harmony tiene su propio editor.','The server does not allow Harmony with Sockets. Use the dedicated Harmony editor.')});
export const socketElements=['Fire','Water','Ice','Wind','Lightning','Earth'];
export function currentSockets(item){
 const advanced=item?.advancedOptions,count=item?.socketCount;
 if(!whole(count,5)||advanced?.socketCount!==count||!Array.isArray(advanced.socketOptions)||advanced.socketOptions.length>5||!Array.isArray(advanced.socketBonusOptions)||advanced.socketBonusOptions.length>1)return null;
 const seen=new Set(),links=new Set();
 for(const row of [...advanced.socketOptions,...advanced.socketBonusOptions]){if(!id(row?.id)||!id(row.optionId)||links.has(row.id)||!readable(row.name))return null;links.add(row.id);}
 for(const row of advanced.socketOptions){if(!whole(row.index,4)||row.index>=count||seen.has(row.index)||!Number.isInteger(row.level)||row.level<1||row.level>5)return null;seen.add(row.index);}
 if(advanced.socketBonusOptions.some(row=>row.index!==0||row.level!==0))return null;
 return {socketCount:count,slots:Array.from({length:count},(_,index)=>{const row=advanced.socketOptions.find(row=>row.index===index);return {index,optionId:row?.optionId??null,level:row?.level??0};}),bonus:advanced.socketBonusOptions[0]??null};
}
export function socketStatus(context,language){
 const t=translator(language),copy=reasons(t);
 const {identity,item,storage,online,accountOnline}=context??{},current=currentSockets(item),caps=item?.editCapabilities?.socketDetails;
 const blocked=reason=>({ready:false,reason,current});
 if(!current)return blocked(copy.invalidCurrent);
 if(!identity||!identityKeys.every(key=>typeof identity[key]==='string'&&identity[key])||!id(identity.accountId)||!id(identity.characterId)||!/^[a-zA-Z0-9]{3,10}$/.test(identity.accountName)||!/^[a-zA-Z0-9]{3,10}$/.test(identity.characterName))return blocked(t('Selecciona una cuenta y un personaje verificados.','Select a verified account and character.'));
 if(online!==false||accountOnline!==false)return blocked(t('Sal de la cuenta y detén Offline Helper antes de editar.','Sign out of the game and stop Offline Helper before editing.'));
 if(!['inventory','vault'].includes(storage)||!id(item?.id)||!id(item?.definitionId)||!whole(item.level,255))return blocked(t('Selecciona un Item guardado en Equipment, Inventory o Vault.','Select a saved Item in Equipment, Inventory or Vault.'));
 const binding=caps?.binding;
 if(caps?.version!==1||!binding||!identityKeys.every(key=>binding.identity?.[key]===identity[key])||binding.itemId!==item.id||binding.definitionId!==item.definitionId||binding.storage!==storage||binding.itemLevel!==item.level||!/^[a-f0-9]{64}$/.test(caps.catalogFingerprint??''))return blocked(t('El catálogo no corresponde a este Item y su origen. Actualiza para editar.','The catalog does not match this Item or location. Refresh before editing.'));
 if(typeof caps.eligible!=='boolean'||typeof caps.canClear!=='boolean'||!whole(caps.maximumCount,5)||current.socketCount>caps.maximumCount||!Array.isArray(caps.choices)||caps.choices.length>50||!(caps.reasonCode===null||Object.hasOwn(copy,caps.reasonCode))||caps.eligible&&caps.reasonCode!==null)return blocked(copy.catalogAmbiguous);
 const optionIds=new Set(),encoded=new Set(),limits=[10,6,5,8,7,14];
 for(const choice of caps.choices){if(!keys(choice,['optionId','name','subOptionType','number','levels'])||!id(choice.optionId)||optionIds.has(choice.optionId)||!readable(choice.name)||!whole(choice.subOptionType,5)||!Number.isInteger(choice.number)||choice.number<0||choice.number>=limits[choice.subOptionType]||encoded.has(choice.subOptionType+':'+choice.number)||!Array.isArray(choice.levels)||choice.levels.length<1||choice.levels.length>5||new Set(choice.levels.map(row=>row?.level)).size!==choice.levels.length)return blocked(copy.catalogAmbiguous);
  optionIds.add(choice.optionId);encoded.add(choice.subOptionType+':'+choice.number);
  if(choice.levels.some(row=>!keys(row,['level','requiredItemLevel','valueText'])||!Number.isInteger(row.level)||row.level<1||row.level>5||!whole(row.requiredItemLevel,2147483647)||row.requiredItemLevel>item.level||!readable(row.valueText)))return blocked(copy.catalogMissing);
 }
 const bonus=caps.bonusPolicy;
 if(!keys(bonus,['addingSupported','canClearCurrent','canPreserveCurrent','currentWireRepresentable','currentImportRoundTripSupported','currentImportWarning','firstThreeChangeRequiresClear','eligibleBonus','packageBonusesReadOnly'])||bonus.addingSupported!==false||bonus.packageBonusesReadOnly!==true||bonus.firstThreeChangeRequiresClear!==true||['canClearCurrent','canPreserveCurrent','currentWireRepresentable','currentImportRoundTripSupported'].some(key=>typeof bonus[key]!=='boolean')||!(bonus.currentImportWarning===null||readable(bonus.currentImportWarning))||!bonus.currentImportRoundTripSupported&&!readable(bonus.currentImportWarning))return blocked(copy.catalogAmbiguous);
 if(bonus.eligibleBonus!==null&&(!keys(bonus.eligibleBonus,['optionId','name','wireRepresentable','importRoundTripSupported'])||!id(bonus.eligibleBonus.optionId)||!readable(bonus.eligibleBonus.name)||typeof bonus.eligibleBonus.wireRepresentable!=='boolean'||typeof bonus.eligibleBonus.importRoundTripSupported!=='boolean'))return blocked(copy.catalogAmbiguous);
 if(bonus.canPreserveCurrent&&(!current.bonus||!bonus.currentWireRepresentable||bonus.eligibleBonus?.optionId!==current.bonus.optionId||bonus.eligibleBonus.wireRepresentable!==true)||bonus.canClearCurrent!==!!current.bonus||caps.canClear!==(current.socketCount>0||!!current.bonus))return blocked(copy.invalidCurrent);
 return {ready:true,current,caps,choices:caps.choices,canEdit:caps.eligible,canClear:caps.canClear,reason:caps.eligible?null:copy[caps.reasonCode]??copy.unsupported};
}
export function socketDraft(item){const current=currentSockets(item);return current?{socketCount:current.socketCount,slots:structuredClone(current.slots),bonusMode:'preserve'}:{socketCount:0,slots:[],bonusMode:'preserve'};}
export function socketFirstThreeChanged(current,draft){return [0,1,2].some(index=>{const a=current.slots.find(row=>row.index===index),b=draft.slots.find(row=>row.index===index);return (a?.optionId??null)!==(b?.optionId??null)||(a?.level??0)!==(b?.level??0);});}
export function socketProposal(context,draft,language){
 const t=translator(language),status=socketStatus(context,language);if(!status.ready)throw Error(status.reason);
 if(!keys(draft,['socketCount','slots','bonusMode'])||!whole(draft.socketCount,status.caps.maximumCount)||!['preserve','clear'].includes(draft.bonusMode)||!Array.isArray(draft.slots)||draft.slots.length!==draft.socketCount||new Set(draft.slots.map(row=>row?.index)).size!==draft.socketCount)throw Error(t('Elige una cantidad válida y completa cada Socket una sola vez.','Choose an available Count and fill in each Socket once.'));
 if(!status.canEdit&&!(status.canClear&&draft.socketCount===0&&draft.bonusMode==='clear'))throw Error(status.reason??t('Este Item sólo permite quitar los Sockets existentes.','This Item only permits removing existing Sockets.'));
 for(const row of draft.slots){if(!keys(row,['index','optionId','level'])||!whole(row.index,draft.socketCount-1))throw Error(t('La propuesta necesita todos los Sockets en orden.','Include every Socket in order.'));
  if(row.optionId===null){if(row.level!==0)throw Error(t('Un Socket vacío debe quedar sin Sphere Level.','An Empty Socket has no Sphere Level.'));}
  else {const choice=status.choices.find(choice=>choice.optionId===row.optionId);if(!choice?.levels.some(level=>level.level===row.level))throw Error(t('Elige sólo Seeds y Sphere Levels activos del catálogo.','Choose available Seeds and Sphere Levels from the catalog.'));}
 }
 const slots=[...draft.slots].sort((a,b)=>a.index-b.index),normalized={socketCount:draft.socketCount,slots,bonusMode:draft.bonusMode};
 if(status.current.bonus&&draft.bonusMode==='preserve'&&(!status.caps.bonusPolicy.canPreserveCurrent||socketFirstThreeChanged(status.current,normalized)))throw Error(t('Para cambiar los primeros tres Sockets, elige explícitamente quitar el Socket Bonus actual.','Choose to remove the current Socket Bonus before editing the first three Sockets.'));
 const retainBonus=!!status.current.bonus&&draft.bonusMode==='preserve';
 if(status.current.socketCount===draft.socketCount&&JSON.stringify(status.current.slots)===JSON.stringify(slots)&&(!status.current.bonus||retainBonus))throw Error(t('Sockets ya coincide con el estado actual.','The proposed Sockets already match the saved state.'));
 const locations=['Left Hand','Right Hand','Helm','Armor','Pants','Gloves','Boots','Wings','Pet / Helper','Pendant','Ring 1','Ring 2'],position=context.item.itemSlot,name=typeof context.item.name==='string'?context.item.name.split('||')[0]:context.item.name?.valueInNeutralLanguage;
 const target={account:context.identity.accountName,character:context.identity.characterName,item:name||'Item',level:context.item.level,location:context.storage==='vault'?t('Vault · posición ','Vault · cell ')+position:position<12?'Equipment · '+locations[position]:t('Inventory · posición ','Inventory · cell ')+position};
 return {target,before:status.current,after:{...normalized,bonus:retainBonus?status.current.bonus:null},body:{action:'equipmentSockets',characterName:context.identity.characterName,payload:{itemId:context.item.id,storage:context.storage,...normalized,catalogFingerprint:status.caps.catalogFingerprint}}};
}
export function highestSocketLevel(context,optionId){const status=socketStatus(context),choice=status.ready&&status.canEdit?status.choices.find(choice=>choice.optionId===optionId):null;if(!choice)throw Error('Elige primero un Seed configurado.');return Math.max(...choice.levels.map(row=>row.level));}
export function socketSlotDescription(status,row,language){const t=translator(language);if(!row)return {name:t('No habilitado','Unavailable'),effect:t('Aumenta Count para habilitar este Socket.','Increase Count to enable this Socket.')};if(row.optionId===null)return {name:'Empty',effect:t('Socket vacío · Sin efecto adicional','Empty Socket · No additional effect')};const choice=status.choices?.find(choice=>choice.optionId===row.optionId),level=choice?.levels.find(level=>level.level===row.level),current=status.current?.slots.find(slot=>slot.index===row.index&&slot.optionId===row.optionId);return {name:choice?socketElements[choice.subOptionType]+' · '+choice.name:t('Seed actual · Fuera del catálogo activo','Current Seed · Outside the active catalog'),effect:level?.valueText??(current?'Sphere Level '+row.level+t(' · Efecto no activo en este Level',' · Effect unavailable at this Level'):t('Elige un Sphere Level válido','Choose an available Sphere Level'))};}
export function expectedSocketLinkPlan(item,proposal){
 const rows=item?.optionLinkIdentities;if(!Array.isArray(rows))throw Error('Faltan las identidades de Options para revisar Sockets.');
 const old=rows.filter(row=>[SOCKET_TYPE,SOCKET_BONUS_TYPE].includes(row.typeId)),desired=[...proposal.slots.filter(row=>row.optionId!==null).map(row=>({...row,typeId:SOCKET_TYPE})),...(proposal.bonus?[{optionId:proposal.bonus.optionId,index:0,level:0,typeId:SOCKET_BONUS_TYPE}]:[])];
 const preserved=[],create=[],removedLinkIds=[];
 for(const row of desired){const match=old.find(link=>link.typeId===row.typeId&&link.optionId===row.optionId&&link.index===row.index);if(match)preserved.push({linkId:match.id,optionId:row.optionId,typeId:row.typeId,index:row.index,level:row.level});else {if(row.typeId!==SOCKET_TYPE)throw Error('Este editor no puede crear un Socket Bonus.');create.push({optionId:row.optionId,typeId:row.typeId,index:row.index,level:row.level});}}
 for(const row of old)if(!preserved.some(link=>link.linkId===row.id))removedLinkIds.push(row.id);
 const sort=rows=>rows.sort((a,b)=>a.index-b.index||a.typeId.localeCompare(b.typeId)||a.optionId.localeCompare(b.optionId));return {preserved:sort(preserved),removedLinkIds:removedLinkIds.sort(),create:sort(create)};
}
