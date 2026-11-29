import {boxKinds,boxRuleKey} from './world-boxes.js';
import {worldDropHeading} from './world-model.js';

const translations={
 title:['Cajas y premios','Boxes and rewards'],
 active:['Activa','Active'],inactive:['Inactiva','Inactive'],source:['Level de la caja','Box Level'],required:['Level mínimo del personaje','Minimum character Level'],
 choose:['Elegir caja','Choose box'],kind:['Caja','Box'],group:['Grupo','Group'],configuredLevels:['Rango de Level del grupo','Group Level range'],effect:['Efecto','Effect'],
 noReward:['La regla no tiene Items explícitos.','This rule has no explicit Items.'],unavailable:['Fuera del sorteo','Excluded from the draw'],clamped:['Tope de este Item','Item-specific Level cap'],
 edit:['Editar lista de premios','Edit reward list'],search:['Buscar Item compatible','Find eligible Items'],searchAction:['Buscar','Search'],
 add:['Agregar Item','Add Item'],remove:['Retirar Item','Remove Item'],unchanged:['Conservar lista','Keep list'],review:['Revisar premios','Review rewards'],
 more:['Refina la búsqueda para ver otros resultados.','Refine the search to see other results.'],none:['Sin resultados compatibles.','No eligible results.'],
 noRules:['La variante no tiene reglas guardadas.','This variant has no saved rules.'],
 readOnly:['Esta regla está disponible para consulta.','This rule is available for reference.'],
 shared:['Otra parte del juego usa esta regla.','Another part of the game uses this rule.'],
 separate:['Firecracker también existe como Item independiente. Sus efectos se configuran por separado.','Firecracker also exists as a separate Item. Its effects are configured separately.'],
 effectOnly:['Efecto visual sin lista de premios.','Visual effect with no reward list.'],
 scope:['El editor cambia los Items del grupo. OpenMU conserva el orden, la probabilidad, los efectos y el Zen.','The editor changes the group’s Items. OpenMU retains the order, odds, effects and Zen.'],
 items:['Items en la lista','Items in the list'],
 chance:['Probabilidad del grupo','Group chance'],weight:['Peso guardado','Saved weight'],
 groupId:['Grupo','Group'],itemNumber:['Número','Number'],
 mechanics:['OpenMU elige un grupo antes de elegir el premio. El porcentaje indica la posibilidad de que toque ese grupo.','OpenMU selects a group before choosing the reward. The percentage shows the chance of selecting that group.'],
 partial:['OpenMU muestra los primeros 100 Items de la lista.','OpenMU shows the first 100 Items in this list.'],
};
export const boxText=(key,language)=>translations[key][language==='en'?1:0];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const boxItemLabel=item=>`${item.name} · ${item.group}/${item.number}`;
const options=(items,value,empty)=>`<option value="">${empty}</option>`+items.map(item=>`<option value="${esc(item.id)}" ${item.id===value?'selected':''}>${esc(boxItemLabel(item))}</option>`).join('');
const displayLevel=(row,entry)=>entry.maximumItemLevel<row.maximumLevel ? ` +${entry.maximumItemLevel}` : '';
const readOnlyReason=(row,t)=>row.editBlock==='shared-group'?t('shared'):t('readOnly');

export function boxRuleHeader(label,chance,configuredChance,language){
 const t=key=>boxText(key,language);
 const percent=new Intl.NumberFormat(language==='en'?'en-US':'es-PE',{style:'percent',maximumFractionDigits:4});
 return `<header class="world-reward-header"><h3>${esc(label)}</h3><div class="world-reward-chance"><strong>${percent.format(chance)}</strong><span>${t('chance')}</span></div></header>`
  +(Math.abs(configuredChance-chance)>0.00000000001?`<p class="world-reward-weight">${t('weight')} ${percent.format(configuredChance)}</p>`:'');
}

export function boxTabs(active,language){
 const t=key=>boxText(key,language);
 return `<nav class="kundun-variants world-reward-variants" aria-label="${t('choose')}">${Object.entries(boxKinds).map(([kind,info])=>`<button type="button" class="button" data-reward-box-kind="${kind}" aria-pressed="${kind===active}" data-world-focus="box-${kind}">${info.name}</button>`).join('')}</nav>`;
}

export function renderBoxRewards(state,blocked,language){
 const data=state.data,t=key=>boxText(key,language),locale=language==='en'?'en-US':'es-PE';
 const name=boxKinds[data.boxKind].name;
 const rules=data.rules.map(row=>{
  const key=boxRuleKey(data,row.id),draft=state.boxDrafts?.[key]??{},catalog=state.boxCatalogs?.[key];
  const money=row.itemType==='Money',selected=new Set(row.items.map(entry=>entry.id));
  const choices=catalog?.items.filter(entry=>!selected.has(entry.id))??[];
  const items=row.items.length?`<details class="world-reward-items" data-world-details="box-items-${row.id}"><summary data-world-focus="box-items-${row.id}">${t('items')} · ${row.itemsTotal.toLocaleString(locale)}</summary>
   <ul class="kundun-items" aria-label="${t('items')}">${row.items.map(entry=>`<li><span>${esc(entry.name)} <small>${t('groupId')} ${entry.group} · ${t('itemNumber')} ${entry.number}</small></span>${!entry.eligible||entry.maximumItemLevel<row.maximumLevel?`<small>${entry.eligible?esc(t('clamped')+displayLevel(row,entry)):t('unavailable')}</small>`:''}</li>`).join('')}</ul>
   ${row.itemsTotal>row.items.length?`<p>${t('partial')}</p>`:''}</details>`:`<p class="option-help">${t('noReward')}</p>`;
  const summary=money?`<p class="world-reward-zen">${row.moneyAmount.toLocaleString(locale)} Zen</p>`:`<p>${row.itemsTotal.toLocaleString(locale)} Items · ${t('configuredLevels')} +${row.minimumLevel}–+${row.maximumLevel}</p>${items}`;
  const editor=row.editBlock===null&&data.isActive?
   `<details data-world-details="box-rule-${row.id}"><summary>${t('edit')}</summary><form class="world-authoring-search" data-box-search="${row.id}"><label>${t('search')}<input name="query" value="${esc(draft.query)}" maxlength="60"></label><button type="submit" class="button">${t('searchAction')}</button></form>${catalog?`<p class="muted">${choices.length?choices.length+' Items':t('none')} ${catalog.total>catalog.limit?t('more'):''}</p>`:''}<form data-world-form="box-rewards" data-id="${row.id}"><fieldset ${blocked?'disabled':''}><label>${t('add')}<select name="addItemId" data-box-field>${options(choices,draft.addItemId,t('unchanged'))}</select></label><label>${t('remove')}<select name="removeItemId" data-box-field>${options(row.items,draft.removeItemId,t('unchanged'))}</select></label><button type="submit" class="button primary">${t('review')}</button></fieldset></form></details>`:
   `<p class="option-help">${readOnlyReason(row,t)}</p>`;
  const heading=worldDropHeading(row,language);
  return `<article class="world-card world-reward-group" data-box-reward-group="${row.id}">${boxRuleHeader(heading,row.effectiveChance,row.chance,language)}
   ${row.description&&row.description!==heading?`<p>${esc(row.description)}</p>`:''}${summary}
   ${row.requiredCharacterLevel?`<p>${t('required')} ${row.requiredCharacterLevel}</p>`:''}${['None','Undefined'].includes(row.dropEffect)?'':`<p><span>${t('effect')}</span> · ${esc(row.dropEffect)}</p>`}${editor}</article>`;
 });
 const other=data.otherItem?`<p class="option-help">${t('separate')} <strong>${data.otherItem.group}/${data.otherItem.number}</strong>${data.otherItemEffectOnly?' · '+t('effectOnly'):''}</p>`:'';
 return `<section class="world-kundun" lang="${language==='en'?'en':'es'}" aria-label="${t('title')}">
  ${boxTabs(data.boxKind,language)}
  <header class="world-reward-context"><div><h2>${name}</h2><p>${t('source')} ${data.sourceItemLevel} · ${data.isActive?t('active'):t('inactive')}</p></div>
   ${data.requiredCharacterLevel?`<p>${t('required')} ${data.requiredCharacterLevel}</p>`:''}</header>
  <p class="option-help">${t('mechanics')} ${t('scope')}</p>${other}
  <div class="kundun-rules">${rules.join('')||`<p class="empty-state">${t('noRules')}</p>`}</div></section>`;
}
