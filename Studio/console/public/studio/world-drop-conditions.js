import {mapGuid} from './map-identity-model.js';
import {dropConditionKeys,validDropConditions} from './world-model.js';

const labels={
 open:['Editar condiciones','Edit conditions'],close:['Cerrar','Close'],loading:['Consultando condiciones…','Loading conditions…'],
 loadError:['No se pudo abrir este Drop. Vuelve a consultar el mapa y la regla.','This Drop could not be opened. Refresh the map and rule.'],
 minimumMonsterLevel:['Level mínimo del Monster','Minimum Monster Level'],
 maximumMonsterLevel:['Level máximo del Monster','Maximum Monster Level'],
 monsterDefinitionId:['Restringir a un Monster','Restrict to one Monster'],
 itemLevel:['Level del Item que cae','Dropped Item Level'],
 any:['Cualquier Monster elegible','Any eligible Monster'],
 noLimit:['Sin límite','No limit'],defaultLevel:['Level predeterminado','Default Level'],
 currentMonster:['Monster guardado fuera de las opciones actuales','Saved Monster outside current options'],
 help:['OpenMU filtra las apariciones configuradas. Cada Item conserva sus propios requisitos de Drop.','OpenMU filters configured Spawns. Each Item keeps its own drop requirements.'],
 savedMatches:['Monsters que cumplen los filtros guardados','Monsters matching the saved filters'],
 preview:['Revisar condiciones','Review conditions'],
 invalid:['Revisa el orden de los Levels y las condiciones de este Drop.','Check the Level range and the conditions for this Drop.'],
 itemLimit:['Un Item de esta regla no admite el Level elegido.','One Item in this rule does not support the chosen Level.'],
 same:['Cambia una condición antes de abrir la revisión.','Change a condition before opening the review.'],
 rule:['Regla','Rule'],map:['Mapa','Map'],scope:['Alcance','Scope'],configuredMap:['Regla explícita asignada a este mapa','Explicit rule assigned to this map'],
 restart:['Guardar configuración y verificar su carga en el canal','Save configuration and verify it loads in the game server'],
 reviewTitle:['Condiciones del Drop','Drop conditions'],reviewEyebrow:['VISTA PREVIA DE OPENMU','OPENMU PREVIEW'],
 reviewHeading:['Revisar antes de guardar','Review before saving'],reviewCancel:['Cancelar','Cancel'],
 reviewCancelLabel:['Cancelar revisión','Cancel review'],reviewApply:['Confirmar cambio real','Confirm change'],
 reviewHint:['Confirmación de un solo uso. Se guarda la configuración. Verifica su carga en el canal después del reinicio controlado.','This confirmation can be used once. Verify the new settings after restarting the game server.'],
};
export const dropConditionText=(key,language='es')=>labels[key][language==='en'?1:0];
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function renderDropConditions(row,editor,language,blocked){
 const t=key=>dropConditionText(key,language);
 const id=esc(row.id);
 if(editor?.target.groupId!==row.id)return `<button type="button" class="button" data-drop-conditions-open="${id}" ${blocked?'disabled':''}>${t('open')}</button>`;
 const close=`<button type="button" class="button ghost" data-drop-conditions-close="${id}" ${blocked?'disabled':''}>${t('close')}</button>`;
 if(!editor.data)return `<section class="world-drop-condition-editor"><p role="${editor.failed?'alert':'status'}">${t(editor.failed?'loadError':'loading')}</p>${close}</section>`;
 const {state,monsters,maximumItemLevel,currentMonsterName}=editor.data;
 const values={...state,...editor.draft};
 const numeric=(key,placeholder,max)=>`<label>${t(key)}<input type="number" name="${key}" min="0" max="${max}" step="1" placeholder="${t(placeholder)}" value="${esc(values[key])}" data-drop-condition-field></label>`;
 const current=state.monsterDefinitionId;
 const retained=current&&!monsters.some(row=>row.id===current)
  ?`<option value="${esc(current)}" ${values.monsterDefinitionId===current?'selected':''} disabled>${esc(currentMonsterName||t('currentMonster'))}</option>`:'';
 return `<section class="world-drop-condition-editor" aria-label="${t('open')}">
  <div class="world-drop-condition-heading"><h4>${t('open')}</h4>${close}</div>
  <p>${t('help')}</p>
  <form data-world-form="drop-conditions" data-id="${id}"><fieldset class="world-drop-fields" ${blocked?'disabled':''}>
   <div class="world-drop-condition-levels">${numeric('minimumMonsterLevel','noLimit',255)}${numeric('maximumMonsterLevel','noLimit',255)}</div>
   <label>${t('monsterDefinitionId')}<select name="monsterDefinitionId" data-drop-condition-field><option value="">${t('any')}</option>${retained}${monsters.map(monster=>`<option value="${esc(monster.id)}" ${values.monsterDefinitionId===monster.id?'selected':''}>${esc(monster.name)} · Level ${esc(monster.level)} · #${esc(monster.number)}</option>`).join('')}</select></label>
   ${numeric('itemLevel','defaultLevel',Math.max(maximumItemLevel,state.itemLevel??0))}
   <p>${t('savedMatches')} <strong>${state.eligibleMonsters} / ${monsters.length}</strong></p>
   <button class="button primary">${t('preview')}</button>
  </fieldset></form>
 </section>`;
}

export function dropConditionsRequest(editor,groupId,fields,language){
 const t=key=>dropConditionText(key,language);
 if(editor?.target.groupId!==groupId||!editor.data)throw new Error(t('loadError'));
 const {state,maximumItemLevel,monsters}=editor.data;
 const optionalByte=key=>fields[key]===''?null:typeof fields[key]==='string'&&/^\d{1,3}$/.test(fields[key])?Number(fields[key]):undefined;
 const monsterDefinitionId=fields.monsterDefinitionId===''?null:fields.monsterDefinitionId;
 const conditions={minimumMonsterLevel:optionalByte('minimumMonsterLevel'),maximumMonsterLevel:optionalByte('maximumMonsterLevel'),monsterDefinitionId,itemLevel:optionalByte('itemLevel')};
 if(!validDropConditions(conditions)||monsterDefinitionId!==null&&(!mapGuid(monsterDefinitionId)||!monsters.some(monster=>monster.id===monsterDefinitionId)))throw new Error(t('invalid'));
 if(conditions.itemLevel!==state.itemLevel&&conditions.itemLevel>maximumItemLevel)throw new Error(t('itemLimit'));
 if(dropConditionKeys.every(key=>conditions[key]===state[key]))throw new Error(t('same'));
 return {mapDefinitionId:editor.target.mapDefinitionId,groupId,expectedStateFingerprint:state.stateFingerprint,conditions};
}
