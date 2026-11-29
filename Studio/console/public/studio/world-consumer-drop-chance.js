import {mapGuid} from './map-identity-model.js';

export const consumerDropChanceAction='worldConsumerDropChance';
export const eventRewardRollsAction='worldEventRewardRolls';
export const consumerDropAction=action=>action===consumerDropChanceAction||action===eventRewardRollsAction;
const maxEventRewardRolls=10;
const labels={
 edit:['Editar probabilidad','Edit chance'], editReward:['Editar recompensa','Edit reward'], chance:['Probabilidad (%)','Chance (%)'],
 review:['Revisar probabilidad','Review chance'], close:['Cerrar','Close'],
 loading:['Consultando la recompensa o requisito…','Loading the reward or requirement…'],
 unavailable:['Este editor requiere un único propietario y una lista compatible de Items.','This editor needs a single owner and a supported Item list.'],
 event:['Evento','Event'], quest:['Quest','Quest'], reward:['Recompensa','Reward'], required:['Item requerido','Required Item'],
 eventHelp:['Se aplica a cada intento de esta recompensa cuando el jugador cumple las condiciones del evento.','Applies to each roll for this reward when the player meets its event requirements.'],
 questHelp:['Se aplica al grupo cuando la Quest está activa y el Monster cumple las condiciones. La selección de Drops puede cambiar la probabilidad final de obtener el Item.','Applies to the group when the Quest is active and the Monster is eligible. How OpenMU selects Drops can affect the final chance of getting the Item.'],
 legacy:['Garantía heredada (100%)','Legacy guarantee (100%)'],
 numericRange:['Introduce una probabilidad mayor que 0% y hasta 100%.','Enter a chance greater than 0% and up to 100%.'],
 mode:['Modo','Mode'], manual:['Introducir probabilidad','Enter a chance'],
 item:['Item al Inventory','Item to Inventory'], itemDrop:['Item al suelo','Item dropped on the ground'],
 rolls:['Intentos de recompensa','Reward rolls'], reviewRolls:['Revisar intentos','Review rolls'],
 rollsHelp:['Cada intento usa la probabilidad guardada y puede generar un Item.','Each roll uses the saved chance and can generate one Item.'],
 rollsRange:['Elige otro número entero de 1 a 10.','Choose a different whole number from 1 to 10.'],
};
export const consumerDropChanceText=(key,language='es')=>labels[key][language==='en'?1:0];
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const digest=value=>typeof value==='string'&&/^[A-F0-9]{64}$/.test(value);
const caption=value=>typeof value==='string'&&value.trim().length>0&&value.length<=256;
const integral=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const positiveChance=value=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1;
export const validConsumerDropChance=value=>value===null||positiveChance(value);
export const validEventRewardRolls=value=>integral(value,1,maxEventRewardRolls);
const scopeFields=['configurationId','id','ownerKind','ownerId','ownerName','ownerNumber','bindingId','bindingLabel','impactRevision','scopeFingerprint'];
const fail=()=>{throw new Error('OpenMU no confirma la probabilidad o el propietario exacto de este Drop.');};

export function consumerDropOwner(data){
 if(data?.offset!==0||data.total!==1||data.items?.length!==1||!data.counts
  ||['maps','monsters','characterLinks'].some(key=>data.counts[key]!==0))return null;
 const row=data.items[0];
 if(!mapGuid(row.ownerId)||row.references!==1)return null;
 if(row.kind==='quest'&&data.counts.questRequirements===1&&data.counts.eventRewards===0)return {ownerKind:row.kind,ownerId:row.ownerId};
 if(row.kind==='eventReward'&&data.counts.eventRewards===1&&data.counts.questRequirements===0)return {ownerKind:row.kind,ownerId:row.ownerId};
 return null;
}

export function consumerDropChanceSnapshot(value,scope){
 if(!exact(value,[...scopeFields,'count','chance','effectiveChance','stateFingerprint'])
  ||!mapGuid(scope.configurationId)||value.configurationId!==scope.configurationId||!mapGuid(scope.groupId)||value.id!==scope.groupId
  ||!mapGuid(value.ownerId)||!mapGuid(value.bindingId)||!caption(value.ownerName)||!caption(value.bindingLabel)
  ||!integral(value.ownerNumber,0,32767)||!integral(value.count,1,2147483647)
  ||!digest(value.impactRevision)||!digest(value.scopeFingerprint)||!digest(value.stateFingerprint)
  ||['ownerKind','ownerId','bindingId','impactRevision'].some(key=>scope[key]!==undefined&&scope[key]!==value[key]))return false;
 if(value.ownerKind==='eventReward')return ['Item','ItemDrop'].includes(value.bindingLabel)
  &&(value.chance===0||positiveChance(value.chance))&&value.effectiveChance===(value.chance||1);
 return value.ownerKind==='quest'&&positiveChance(value.chance)&&value.effectiveChance===value.chance;
}

export function verifyConsumerDropChanceRead(result,scope){
 if(!exact(result,['configurationId','action','targetId','state'])||result.configurationId!==scope.configurationId
  ||result.targetId!==scope.groupId||result.action!==consumerDropChanceAction||!consumerDropChanceSnapshot(result.state,scope))fail();
 return result;
}

export function verifyConsumerDropChancePreview({before,after},body){
 if(!mapGuid(body.ownerId)||!mapGuid(body.bindingId)||!validConsumerDropChance(body.chance)
  ||!consumerDropChanceSnapshot(before,body)||!consumerDropChanceSnapshot(after,body)||scopeFields.some(key=>before[key]!==after[key])
  ||before.stateFingerprint!==body.expectedStateFingerprint||before.stateFingerprint===after.stateFingerprint
  ||after.count!==before.count||after.chance!==(body.chance??0)||after.chance===before.chance)fail();
 return true;
}

export function verifyEventRewardRollsPreview({before,after},body){
 if(!mapGuid(body.ownerId)||!mapGuid(body.bindingId)||!validEventRewardRolls(body.rewardRolls)
  ||!consumerDropChanceSnapshot(before,body)||!consumerDropChanceSnapshot(after,body)||before.ownerKind!=='eventReward'
  ||scopeFields.some(key=>before[key]!==after[key])||before.stateFingerprint!==body.expectedStateFingerprint
  ||before.stateFingerprint===after.stateFingerprint||after.chance!==before.chance||after.effectiveChance!==before.effectiveChance
  ||!validEventRewardRolls(before.count)||after.count!==body.rewardRolls||after.count===before.count)fail();
 return true;
}

export function formatConsumerChance(state,language='es'){
 if(state.ownerKind==='eventReward'&&state.chance===0)return consumerDropChanceText('legacy',language);
 return new Intl.NumberFormat(language==='en'?'en':'es',{style:'percent',maximumSignificantDigits:12}).format(state.effectiveChance);
}

export function consumerBindingLabel(state,language='es'){
 return state.count+' × '+(state.ownerKind==='quest'?state.bindingLabel:consumerDropChanceText(state.bindingLabel==='ItemDrop'?'itemDrop':'item',language));
}

export function renderConsumerDropChance(row,impact,editor,language='es',blocked=false){
 const owner=consumerDropOwner(impact?.data);
 if(impact?.scope.groupId!==row.id||!owner||!row.itemsTotal||row.itemsTruncated||!['None','Jewel',...(owner.ownerKind==='eventReward'?['Excellent']:[])].includes(row.itemType))return '';
 const t=key=>consumerDropChanceText(key,language),id=escape(row.id),disable=blocked?'disabled':'';
 const title=t(owner.ownerKind==='eventReward'?'editReward':'edit');
 if(editor?.scope.groupId!==row.id)return '<button type="button" class="button" data-shared-drop-open="'+id+'" '+disable+'>'+title+'</button>';
 const close='<button type="button" class="button ghost" data-shared-drop-close="'+id+'" '+disable+'>'+t('close')+'</button>';
 if(!editor.data)return '<section class="world-drop-condition-editor"><p role="'+(editor.error?'alert':'status')+'">'+t(editor.error?'unavailable':'loading')+'</p>'+close+'</section>';
 const {state}=editor.data;
 const isEvent=state.ownerKind==='eventReward';
 const chance=escape(editor.draft.chance??String(state.effectiveChance*100));
 const mode=editor.draft.chanceMode??'manual';
 const choice=isEvent?'<label>'+t('mode')+'<select data-shared-drop-field name="chanceMode"><option value="manual" '+(mode==='manual'?'selected':'')+'>'+t('manual')
  +'</option><option value="legacy" '+(mode==='legacy'?'selected':'')+'>'+t('legacy')+'</option></select></label>':'';
 return '<section class="world-drop-condition-editor" aria-label="'+title+'"><div class="world-drop-condition-heading"><h4>'+title+'</h4>'+close+'</div>'
  +'<p><strong>'+escape(state.ownerName)+' #'+state.ownerNumber+'</strong> · '+escape(consumerBindingLabel(state,language))+' · '+escape(formatConsumerChance(state,language))+'</p>'
  +'<p>'+t(isEvent?'eventHelp':'questHelp')+'</p>'
  +'<form data-world-form="shared-drop" data-id="'+id+'"><fieldset class="world-drop-fields" '+disable+'>'+choice
  +'<label>'+t('chance')+'<input data-shared-drop-field name="chance" type="number" max="100" step="any" value="'+chance+'" '+(mode==='legacy'?'disabled':'required')+'><small>'+t('numericRange')+'</small></label>'
 +'<button class="button primary" type="submit">'+t('review')+'</button></fieldset></form>'
  +(isEvent&&validEventRewardRolls(state.count)?'<form data-world-form="event-reward-rolls" data-id="'+id+'"><fieldset class="world-drop-fields" '+disable+'>'
   +'<label>'+t('rolls')+'<input data-shared-drop-field name="rewardRolls" type="number" min="1" max="'+maxEventRewardRolls+'" step="1" required value="'+escape(editor.draft.rewardRolls??state.count)+'"><small>'+t('rollsHelp')+'</small></label>'
   +'<button class="button primary" type="submit">'+t('reviewRolls')+'</button></fieldset></form>':'')+'</section>';
}

export function consumerDropChanceRequest(editor,groupId,values,language='es'){
 const state=editor?.data?.state;
 if(editor?.scope.groupId!==groupId||!state)fail();
 const mode=values.chanceMode??'manual';
 const input=typeof values.chance==='string'&&values.chance.trim()!==''?Number(values.chance)/100:NaN;
 const chance=mode==='legacy'&&state.ownerKind==='eventReward'?null:mode==='manual'&&positiveChance(input)?input:undefined;
 if(mode==='manual'&&!positiveChance(input))throw new Error(consumerDropChanceText('numericRange',language));
 if(!validConsumerDropChance(chance)||(chance??0)===state.chance)fail();
 return {...consumerDropBindingRequest(state,groupId),chance};
}

function consumerDropBindingRequest(state,groupId){
 return {groupId,ownerId:state.ownerId,bindingId:state.bindingId,impactRevision:state.impactRevision,expectedStateFingerprint:state.stateFingerprint};
}

export function eventRewardRollsRequest(editor,groupId,values,language='es'){
 const state=editor?.data?.state;
 if(editor?.scope.groupId!==groupId||state?.ownerKind!=='eventReward'||!validEventRewardRolls(state.count))fail();
 const rewardRolls=typeof values.rewardRolls==='string'&&/^[0-9]+$/.test(values.rewardRolls)?Number(values.rewardRolls):NaN;
 if(!validEventRewardRolls(rewardRolls)||rewardRolls===state.count)throw new Error(consumerDropChanceText('rollsRange',language));
 return {...consumerDropBindingRequest(state,groupId),rewardRolls};
}
