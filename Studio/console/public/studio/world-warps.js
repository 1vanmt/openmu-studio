import {mapFingerprint,mapGuid} from './map-identity-model.js';

const fields=['id','mapDefinitionId','gateId','index','name','x1','y1','x2','y2','direction','scopeFingerprint','stateFingerprint','levelRequirement','zen'];
const mutable=new Set(['levelRequirement','zen','stateFingerprint']);
const reasonLabels={
 warpIdentity:['El índice de este Warp no es único o está fuera de rango.','The Warp index is ambiguous or outside its supported range.'],
 warpDestination:['El destino requiere revisar su Gate o terreno en OpenMU.','Review the destination Gate or terrain in OpenMU.'],
 warpValues:['Los valores guardados exceden los límites de esta configuración.','The saved values exceed this configuration’s limits.'],
};
const validInt=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const warpText=(key,language)=>({
 heading:['Warps del mapa','Map Warps'],
 empty:['Este mapa no tiene Warps configurados.','No Warps are configured for this map.'],
 scope:['Los cambios se aplican al Level base y al costo que OpenMU comprueba. El menú Move del cliente puede mostrar y exigir sus propios valores. También se aplican los requisitos del mapa y los ajustes por clase.','Changes apply to the base Level and cost checked by OpenMU. The client Move menu can display and enforce its own values. Map requirements and class adjustments still apply.'],
 name:['Warp','Warp'],index:['Índice del servidor','Server index'],destination:['Destino','Destination'],level:['Level base','Base Level'],zen:['Costo en Zen','Zen cost'],
 review:['Revisar Warp','Review Warp'],edited:['Configuración del servidor','Server configuration'],
})[key][language==='en'?1:0];

export function warpSnapshot(value,mapDefinitionId,warpId){
 return !!value&&typeof value==='object'&&Object.keys(value).length===fields.length&&fields.every(key=>Object.hasOwn(value,key))
  &&mapGuid(value.id)&&(!warpId||value.id===warpId)&&mapGuid(value.gateId)&&value.mapDefinitionId===mapDefinitionId
  &&validInt(value.index,-2147483648,2147483647)&&typeof value.name==='string'&&value.name.length<=200
  &&['x1','y1','x2','y2'].every(key=>validInt(value[key],0,255))&&validInt(value.direction,0,255)
  &&validInt(value.levelRequirement,-2147483648,2147483647)&&validInt(value.zen,-2147483648,2147483647)
  &&mapFingerprint(value.scopeFingerprint)&&mapFingerprint(value.stateFingerprint);
}

export function verifyWarpsRead(data,{configurationId,mapDefinitionId,warpId=null,offset=0,limit=25}){
 const error=new Error('OpenMU no confirmó la lista exacta de Warps del mapa.');
 if(data?.configurationId!==configurationId||data.mapDefinitionId!==mapDefinitionId||data.identitySchemaVersion!==1||data.identityResolution!=='guid'
  ||!validInt(offset,0,100000)||!validInt(limit,1,100)||data.offset!==offset||data.limit!==limit||!validInt(data.total,0,100000)||!Array.isArray(data.items)||data.items.length!==Math.max(0,Math.min(limit,data.total-offset))
  ||warpId&&data.items.length!==1||!validInt(data.maximumLevel,0,32767)||!validInt(data.maximumZen,0,2147483647))throw error;
 const ids=new Set();
 for(const row of data.items){
  const value=row?.state;
  if(!warpSnapshot(value,mapDefinitionId,warpId)||row.id!==value.id||ids.has(value.id)||typeof row.canEdit!=='boolean'
   ||(row.canEdit?row.unavailableReason!==null||!validInt(value.index,0,65535)||!validInt(value.levelRequirement,0,data.maximumLevel)||!validInt(value.zen,0,data.maximumZen):!Object.hasOwn(reasonLabels,row.unavailableReason)))throw error;
  ids.add(value.id);
 }
 return data;
}

export function verifyWarpPreview(before,after,body){
 if(!warpSnapshot(before,body.mapDefinitionId,body.warpId)||!warpSnapshot(after,body.mapDefinitionId,body.warpId)
  ||before.stateFingerprint!==body.expectedStateFingerprint||after.stateFingerprint===before.stateFingerprint
  ||fields.some(key=>!mutable.has(key)&&before[key]!==after[key])||!validInt(after.levelRequirement,0,32767)||!validInt(after.zen,0,2147483647)
  ||after.levelRequirement!==body.levelRequirement||after.zen!==body.zen||after.levelRequirement===before.levelRequirement&&after.zen===before.zen){
  throw new Error('La revisión no corresponde al Warp y a los valores elegidos.');
 }
 return true;
}

export function warpRequest(data,row,values){
 const before=row?.state;
 const parse=(key,max)=>{
  if((typeof values?.[key]!=='string'&&typeof values?.[key]!=='number')||!/^\d+$/.test(String(values[key]))||!validInt(Number(values[key]),0,max))throw new Error('Introduce valores enteros dentro de los límites del servidor.');
  return Number(values[key]);
 };
 if(!row?.canEdit||!warpSnapshot(before,data?.mapDefinitionId))throw new Error('El Warp no permite editar estos valores.');
 const levelRequirement=parse('levelRequirement',data.maximumLevel),zen=parse('zen',data.maximumZen);
 if(levelRequirement===before.levelRequirement&&zen===before.zen)throw new Error('Cambia el Level base o el costo en Zen.');
 return {warpId:before.id,mapDefinitionId:before.mapDefinitionId,expectedStateFingerprint:before.stateFingerprint,levelRequirement,zen};
}

export function renderWarps(data,{language,blocked,draft}){
 const t=key=>warpText(key,language);
 const value=(name,maximum,initial)=>`<input type="number" required min="0" max="${maximum}" step="1" name="${name}" data-world-field="${name}" value="${esc(initial)}">`;
 const cards=data.items.map(row=>{
  const state=row.state;
  const d=draft(state.id,{levelRequirement:state.levelRequirement,zen:state.zen});
  const coordinates=state.x1===state.x2&&state.y1===state.y2?`(${state.x1}, ${state.y1})`:`(${state.x1}, ${state.y1})–(${state.x2}, ${state.y2})`;
  const currentCost=new Intl.NumberFormat(language==='en'?'en':'es-PE').format(state.zen);
  const form=row.canEdit?`<form data-world-form="warp" data-id="${state.id}"><fieldset class="world-drop-fields" ${blocked?'disabled':''}><label>${t('level')}${value('levelRequirement',data.maximumLevel,d.levelRequirement)}</label><label>${t('zen')}${value('zen',data.maximumZen,d.zen)}</label><button class="button" type="submit">${t('review')}</button></fieldset></form>`:`<p>${reasonLabels[row.unavailableReason][language==='en'?1:0]}</p>`;
  return `<article class="world-card"><h3>${esc(state.name||t('name'))}</h3><p>${t('index')} <strong>${state.index}</strong> · ${t('destination')} <strong>${coordinates}</strong></p><p>${t('edited')} · ${t('level')} <strong>${state.levelRequirement}</strong> · <strong>${currentCost} Zen</strong></p>${form}</article>`;
 }).join('');
 return `<h2>${t('heading')}</h2><p class="option-help">${t('scope')}</p>${cards?`<div class="world-cards">${cards}</div>`:`<p class="empty-state">${t('empty')}</p>`}`;
}
