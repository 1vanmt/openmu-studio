import {mapGuid} from './map-identity-model.js';
import {dropConditionText} from './world-drop-conditions.js';

export const sharedDropAction='worldSharedDropConditions';
const fields=['minimumMonsterLevel','maximumMonsterLevel','monsterDefinitionId','itemLevel'];
const labels={
 open:['Editar condiciones compartidas','Edit shared conditions'],
 title:['Condiciones del Drop compartido','Shared Drop conditions'],
 loading:['Consultando condiciones guardadas…','Loading saved conditions…'],
 loadError:['Vuelve a abrir el alcance guardado y a consultar esta regla.','Reopen the saved scope and inspect this rule again.'],
 maps:['Mapas vinculados','Linked maps'],
 eligible:['Tipos de Monster que cumplen las condiciones','Monster types matching the conditions'],
 many:['Se muestran los primeros 100 Monsters verificados. Puedes conservar el actual o quitar la restricción.','Showing the first 100 verified Monsters. You can keep the current restriction or clear it.'],
 matched:['Las condiciones son de una sola regla aplicada a todos estos mapas. Los requisitos propios de cada Item siguen aplicándose.','These conditions belong to one rule used by all these maps. Each Item retains its own drop requirements.'],
 noItemLevel:['Este grupo genera recompensas por categoría. Puedes editar las condiciones del Monster.','This group generates its rewards by category. You can edit the Monster conditions.'],
 keepItemLevel:['Conservar Level guardado','Keep saved Level'],
 clearItemLevel:['Usar Level del generador','Use generator Item Level'],
 reload:['Usa «Recargar condiciones de Drops» en cada canal después de guardar.','Use “Reload Drop conditions” for each channel after saving.'],
 review:['Revisar cambio compartido','Review shared change'],
 mixed:['Esta regla también tiene otros usos guardados. La edición de condiciones compartidas está disponible para reglas usadas sólo por mapas.','This rule has other saved uses. Shared condition editing is available for map-only rules.'],
 single:['El editor compartido requiere al menos dos mapas vinculados.','The shared editor requires at least two linked maps.'],
 mapsUnknown:['OpenMU no ha confirmado todos los mapas de la regla.','OpenMU could not verify all maps using the rule.'],
 monstersUnknown:['OpenMU no ha confirmado las identidades de todos los Monsters.','OpenMU could not verify the identities of all Monsters.'],
 unsupported:['La categoría de esta regla requiere su propio editor.','This rule category requires its dedicated editor.'],
};
const unavailable={'mixed-sources':'mixed','not-shared':'single','unverified-maps':'mapsUnknown','unverified-monsters':'monstersUnknown','unsupported-group':'unsupported'};
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const whole=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const byte=value=>value===null||whole(value,0,255);
const dig=value=>typeof value==='string'&&/^[A-F0-9]{64}$/.test(value);
const exact=(obj,keys)=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(key=>Object.hasOwn(obj,key));
const same=(before,after)=>fields.every(key=>before[key]===after[key]);
const conditionValues=value=>byte(value.minimumMonsterLevel)&&byte(value.maximumMonsterLevel)&&byte(value.itemLevel)&&(value.monsterDefinitionId===null||mapGuid(value.monsterDefinitionId));
const validConditions=value=>exact(value,fields)&&conditionValues(value)
 &&(value.minimumMonsterLevel===null||value.maximumMonsterLevel===null||value.minimumMonsterLevel<=value.maximumMonsterLevel);
const fail=()=>{throw new Error('OpenMU no confirmó las condiciones de este Drop compartido.');};
export const sharedDropText=(key,language='es')=>labels[key][language==='en'?1:0];

export function sharedDropSnapshot(value,scope){
 return exact(value,['id','configurationId','impactRevision','mapCount','eligibleMonsters','maximumItemLevel','scopeFingerprint','stateFingerprint',...fields])
  &&mapGuid(scope.groupId)&&mapGuid(scope.configurationId)&&value.id===scope.groupId&&value.configurationId===scope.configurationId
  &&dig(value.impactRevision)&&(scope.impactRevision===undefined||value.impactRevision===scope.impactRevision)
  &&whole(value.mapCount,2)&&whole(value.eligibleMonsters)&&byte(value.maximumItemLevel)&&conditionValues(value)
  &&dig(value.scopeFingerprint)&&dig(value.stateFingerprint);
}

export function verifySharedDropRead(value,scope){
 const monsters=value?.monsters;
 if(!exact(value,['configurationId','action','targetId','impactRevision','mapCount','unavailableReason','state','monsterChoiceCount','monsters','currentMonsterName'])
  ||value.configurationId!==scope.configurationId||value.targetId!==scope.groupId||value.action!==sharedDropAction
  ||!dig(value.impactRevision)||(scope.impactRevision!==undefined&&value.impactRevision!==scope.impactRevision)
  ||!whole(value.mapCount)||!whole(value.monsterChoiceCount)||!Array.isArray(monsters)||monsters.length!==Math.min(100,value.monsterChoiceCount)
  ||new Set(monsters.map(row=>row?.id)).size!==monsters.length
  ||monsters.some(row=>!exact(row,['id','number','name','level'])||!mapGuid(row.id)||!whole(row.number,0,32767)||typeof row.name!=='string'||!Number.isFinite(row.level))
  ||(value.currentMonsterName!==null&&typeof value.currentMonsterName!=='string'))fail();
 if(value.unavailableReason!==null){
  if(!Object.hasOwn(unavailable,value.unavailableReason)||value.state!==null||monsters.length!==0)fail();
 }else if(!sharedDropSnapshot(value.state,{...scope,impactRevision:value.impactRevision})||value.state.mapCount!==value.mapCount||value.state.eligibleMonsters>value.monsterChoiceCount)fail();
 return value;
}

export function verifySharedDropPreview(result,body){
 const before=result.before,after=result.after;
 if(!validConditions(body.conditions)||!sharedDropSnapshot(before,body)||!sharedDropSnapshot(after,body)
  ||before.stateFingerprint!==body.expectedStateFingerprint||before.scopeFingerprint!==after.scopeFingerprint||before.mapCount!==after.mapCount
  ||before.maximumItemLevel!==after.maximumItemLevel||before.stateFingerprint===after.stateFingerprint
  ||same(before,after)||!same(after,body.conditions))fail();
 return true;
}

export function renderSharedDropEditor(row,impact,editor,language='es',blocked=false){
 if(!impact?.data||impact.scope.groupId!==row.id||impact.data.counts.maps<2)return '';
 const t=key=>sharedDropText(key,language),c=key=>dropConditionText(key,language);
 const id=esc(row.id),disable=blocked?'disabled':'';
 if(editor?.scope.groupId!==row.id)return `<button type="button" class="button" data-shared-drop-open="${id}" ${disable}>${t('open')}</button>`;
 const close=`<button type="button" class="button ghost" data-shared-drop-close="${id}" ${disable}>${c('close')}</button>`;
 if(!editor.data)return `<section class="world-drop-condition-editor"><p role="${editor.error?'alert':'status'}">${t(editor.error?'loadError':'loading')}</p>${close}</section>`;
 const data=editor.data;
 if(data.unavailableReason)return `<section class="world-drop-condition-editor"><p role="status">${t(unavailable[data.unavailableReason])}</p>${close}</section>`;
 const state=data.state,values={...state,...editor.draft},saved=state.monsterDefinitionId;
 const kept=saved&&!data.monsters.some(known=>known.id===saved)
  ?`<option value="${esc(saved)}" ${values.monsterDefinitionId===saved?'selected':''}>${esc(data.currentMonsterName||c('currentMonster'))}</option>`:'';
 const numeric=(key,hint,max)=>`<label>${c(key)}<input type="number" name="${key}" min="0" max="${max}" step="1" placeholder="${c(hint)}" value="${esc(values[key])}" data-shared-drop-field></label>`;
 return `<section class="world-drop-condition-editor" aria-label="${t('title')}">
  <div class="world-drop-condition-heading"><h4>${t('title')}</h4>${close}</div><p>${t('maps')} <strong>${state.mapCount}</strong> · ${t('matched')}</p>
  <form data-world-form="shared-drop" data-id="${id}"><fieldset class="world-drop-fields" ${disable}>
   <div class="world-drop-condition-levels">${numeric('minimumMonsterLevel','noLimit',255)}${numeric('maximumMonsterLevel','noLimit',255)}</div>
   <label>${c('monsterDefinitionId')}<select name="monsterDefinitionId" data-shared-drop-field>
    <option value="">${c('any')}</option>${kept}${data.monsters.map(monster=>`<option value="${esc(monster.id)}" ${values.monsterDefinitionId===monster.id?'selected':''}>${esc(monster.name)} · Level ${esc(monster.level)} · #${esc(monster.number)}</option>`).join('')}
   </select></label>
   ${data.monsterChoiceCount>data.monsters.length?`<p>${t('many')}</p>`:''}
   ${state.maximumItemLevel===null
    ?state.itemLevel===null?`<p>${t('noItemLevel')}</p>`:`<label>${c('itemLevel')}<select name="itemLevel" data-shared-drop-field>
     <option value="${esc(state.itemLevel)}" ${values.itemLevel===''?'':'selected'}>${t('keepItemLevel')} · ${esc(state.itemLevel)}</option>
     <option value="" ${values.itemLevel===''?'selected':''}>${t('clearItemLevel')}</option>
    </select></label>`
    :numeric('itemLevel','defaultLevel',Math.max(state.maximumItemLevel,state.itemLevel??0))}
   <p>${t('eligible')} <strong>${state.eligibleMonsters} / ${data.monsterChoiceCount}</strong></p>
   <button class="button primary" type="submit">${t('review')}</button>
  </fieldset></form>
 </section>`;
}

export function sharedDropRequest(editor,groupId,values,language='es'){
 const t=key=>dropConditionText(key,language);
 const data=editor?.data,state=data?.state;
 if(editor?.scope.groupId!==groupId||!state)throw new Error(sharedDropText('loadError',language));
 const number=key=>values[key]===''?null:typeof values[key]==='string'&&/^\d{1,3}$/.test(values[key])?Number(values[key]):undefined;
 const conditions={
  minimumMonsterLevel:number('minimumMonsterLevel'),maximumMonsterLevel:number('maximumMonsterLevel'),
  monsterDefinitionId:values.monsterDefinitionId===''?null:values.monsterDefinitionId,
  itemLevel:state.maximumItemLevel===null&&state.itemLevel===null?null:number('itemLevel'),
 };
 if(!validConditions(conditions)||conditions.monsterDefinitionId!==state.monsterDefinitionId&&conditions.monsterDefinitionId!==null
  &&!data.monsters.some(monster=>monster.id===conditions.monsterDefinitionId))throw new Error(t('invalid'));
 if(conditions.itemLevel!==state.itemLevel&&conditions.itemLevel!==null&&(state.maximumItemLevel===null||conditions.itemLevel>state.maximumItemLevel))throw new Error(t('itemLimit'));
 if(same(conditions,state))throw new Error(t('same'));
 return {groupId,impactRevision:data.impactRevision,expectedStateFingerprint:state.stateFingerprint,conditions};
}
