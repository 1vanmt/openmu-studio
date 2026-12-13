import {consumerDropChanceAction,consumerDropChanceRequest,consumerDropOwner,eventRewardRollsAction,eventRewardRollsRequest,renderConsumerDropChance,verifyConsumerDropChanceRead} from './world-consumer-drop-chance.js';
import {monsterDropLevelAction,monsterDropLevelRequest,monsterDropOwner,renderMonsterDropLevel,verifyMonsterDropLevelRead} from './world-monster-drop-level.js';
import {renderSharedDropEditor,sharedDropAction,sharedDropRequest,verifySharedDropRead} from './world-shared-drop-conditions.js';
import {restoreWorldDrafts,discardWorldDrafts,worldDraftCount,worldLocationSuggestion} from './world-navigation.js';
import {createWorldState,worldText,worldDropHeading,worldPercent,worldReadStatus,worldRequest,worldDraftKey,worldDraftBase,reconcileWorldDrafts,worldPageQuery,worldShopEditorHref,worldSpawnSections,worldDropExplainTarget,worldDropExplainStatus,worldAuthoringKey,worldAuthoringSection,validWorldDropDescription,verifyDropConditionsRead,dropConditionKeys,worldSectionUsesMap,WORLD_DROP_SOURCES,WORLD_PAGE_SIZE} from './world-model.js';
import {readMapCatalog,mapGuid,mapLabel,mapSelectOptions,locationSummary} from './map-identity-model.js';
import {renderDropConditions,dropConditionsRequest} from './world-drop-conditions.js';
import {canInspectDrop,renderDropImpact,verifyDropImpact} from './world-drop-impact.js';
import {renderWarps,warpRequest} from './world-warps.js';
import {STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {boxCatalog,boxRewardRequest,boxRuleKey,validBoxKind} from './world-boxes.js';
import {boxRuleHeader,boxTabs,renderBoxRewards} from './world-box-panel.js';
import {renderMonsterDirectory} from './world-monsters.js';
import {eventFilters,eventLevelFilter,renderEventDirectory} from './world-events.js';
import {openEventSchedule} from './world-event-schedule.js';
import {openSpawnTerrain,renderSpawnTerrainLauncher} from './world-spawn-terrain.js';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label={rates:'Rates',spawns:'Spawns',monsters:'Monsters',gates:'Gates',warps:'Warps',drops:'Drops',boxes:'Cajas',kundun:'Kundun',shops:'NPC Shops',events:'Eventos'};
const requiresMap=section=>['spawns','gates','warps'].includes(section);
const input=(key,value,min,max,step=1)=>`<input data-world-field="${key}" name="${key}" type="number" value="${esc(value)}" min="${min}" max="${max}" step="${step}" required>`;
const button=(action,title,disabled=false,focus=false)=>`<button type="button" class="button" data-world-action="${action}" ${focus?`data-world-focus="${action}"`:''} ${disabled?'disabled':''}>${title}</button>`;
const draft=(state,key,defaults)=>({...defaults,...state.drafts[worldDraftKey(state,key)]});
function clearWorldSearch(state){
 state.query='';state.searchText=null;state.offset=0;
}
const authoredDraft=(state,kind)=>state.authoredDrafts?.[worldAuthoringKey(state,kind)]??{};
const authoredForm={spawns:'spawn-create',gates:'gate-create',drops:'drop-create'};
const authoredField='data-world-authored-field';
const authoredInput=(name,value,min,max,step=1)=>`<input ${authoredField} name="${name}" type="number" value="${esc(value)}" min="${min}" max="${max}" step="${step}" required>`;
const rectangleFields=(data,prefix='')=>`<div class="world-coordinate-fields">${['x1','y1','x2','y2'].map(key=>`<label>${key.toUpperCase()}${authoredInput(prefix+key,data[prefix+key],0,255)}</label>`).join('')}</div>`;
const choiceOptions=(rows,selected,empty)=>`<option value="">${empty}</option>${rows.map(row=>`<option value="${esc(row.id)}" ${selected===row.id?'selected':''}>${esc(worldText(row.name))}${Number.isInteger(row.number)?` · ${row.number}`:''}</option>`).join('')}`;
const currentCatalog=(state,catalog)=>catalog&&catalog.configurationId===state.data?.configurationId?catalog.items??[]:[];
const spawnKinds=['Monster','PassiveNpc','Guard'];
const monsterRows=state=>{
 const rows=currentCatalog(state,state.monsterChoices).filter(row=>mapGuid(row.id)&&(row.objectKind===undefined||spawnKinds.includes(row.objectKind)));
 const selected=authoredDraft(state,'spawn-create').monster;
 return selected&&!rows.some(row=>row.id===selected.id)?[selected,...rows]:rows;
};
const mapDropMonsters=state=>{
 const rows=state.dropMonsterChoices?.mapDefinitionId===state.mapDefinitionId?currentCatalog(state,state.dropMonsterChoices):[];
 const selected=authoredDraft(state,'drop-create').monster;
 return selected&&!rows.some(row=>row.id===selected.id)?[selected,...rows]:rows;
};
const dropItems=state=>currentCatalog(state,state.itemChoices).filter(row=>row.isActive!==false&&mapGuid(row.id));
const activeMap=state=>state.mapScope==='map'&&state.maps?.configurationId===state.access?.configurationId&&state.maps?.items?.find(row=>row.id===state.mapDefinitionId&&row.isActive===true);
const knownMaps=state=>state.maps?.configurationId===state.access?.configurationId?state.maps?.items??[]:[];
const catalogForm=(kind,name,value,title,placeholder,blocked,t)=>`<form data-world-authoring-search="${kind}" class="world-authoring-search"><label>${title}<input name="${name}" value="${esc(value)}" maxlength="60" placeholder="${placeholder}" ${blocked?'disabled':''}></label><button class="button" ${blocked?'disabled':''}>${t('Buscar','Search')}</button></form>`;
const spawnRemovable=row=>row.canRemove===true;
const boundsLabel=(rect,t)=>rect?`X ${rect.x1}, Y ${rect.y1}${rect.x2===rect.x1&&rect.y2===rect.y1?'':` → X ${rect.x2}, Y ${rect.y2}`}`:t('sin coordenadas','no coordinates');

function spawnAuthoring(state,blocked,t,language){
 const values=authoredDraft(state,'spawn-create'),choices=monsterRows(state);
 return `<details class="world-authoring" data-world-details="create-spawn-${state.mapDefinitionId}"><summary>${t('Crear Spawn','Create Spawn')}</summary><p>${t('Elige una entidad y delimita su área en este mapa. Para un NPC o Guard, usa cantidad 1 y repite las coordenadas.','Choose an entity and its area on this map. For an NPC or Guard, use quantity 1 and enter the same coordinates twice.')}</p>${catalogForm('monsters','monsterQuery',state.monsterQuery,t('Buscar entidad','Find an entity'),t('Nombre o número','Name or number'),blocked,t)}<form data-world-form="spawn-create"><fieldset ${blocked?'disabled':''}><label>${t('Entidad','Entity')}<select ${authoredField} name="monsterDefinitionId" required>${choiceOptions(choices,values.monsterDefinitionId,t('Elige un resultado…','Select a result…'))}</select></label>${rectangleFields(values)}${renderSpawnTerrainLauncher(language,blocked)}<label>${t('Cantidad','Quantity')}${authoredInput('quantity',values.quantity??1,1,100)}</label><button class="button primary" ${!choices.length?'disabled':''}>${t('Revisar nuevo Spawn','Review new Spawn')}</button></fieldset></form></details>`;
}

function gateAuthoring(state,blocked,t,language){
 const values=authoredDraft(state,'gate-create'),targets={items:knownMaps(state).filter(row=>row.isActive===true)};
 return `<details class="world-authoring" data-world-details="create-gate-${state.mapDefinitionId}"><summary>${t('Crear par de Gates','Create Gate pair')}</summary><p>${t('La entrada activa el viaje. La salida define dónde aparece el personaje. Para permitir el regreso, crea otro par en sentido inverso.','The entrance starts travel. The exit is where the character appears. Create a separate pair for return travel.')}</p><form data-world-form="gate-create"><fieldset ${blocked?'disabled':''}><div class="world-coordinate-fields world-gate-settings"><label>${t('Número de entrada','Entrance number')}${authoredInput('number',values.number,1,32767)}</label><label>${t('Level mínimo','Minimum Level')}${authoredInput('levelRequirement',values.levelRequirement??0,0,32767)}</label></div><div class="world-gate-endpoints"><section aria-label="${t('Entrada','Entrance')}"><h3>${t('Entrada','Entrance')} · ${esc(mapLabel(activeMap(state),language))}</h3>${rectangleFields(values,'source_')}</section><section aria-label="${t('Salida','Exit')}"><h3>${t('Salida','Exit')}</h3><label>${t('Mapa de destino','Destination map')}<select ${authoredField} name="targetMapDefinitionId" required>${mapSelectOptions(targets,{selectedId:values.targetMapDefinitionId,language})}</select></label>${rectangleFields(values,'target_')}</section></div><p class="option-help">${t('OpenMU comprueba que el número esté libre y las coordenadas sean transitables antes de preparar la revisión.','OpenMU checks that the number is available and the coordinates are walkable before review.')}</p><button class="button primary">${t('Revisar par de Gates','Review Gate pair')}</button></fieldset></form></details>`;
}

function dropAuthoring(state,blocked,t){
 const values=authoredDraft(state,'drop-create'),choices=dropItems(state),selected=values.items??[],monsters=mapDropMonsters(state);
 const available=choices.filter(row=>(values.monsterDefinitionId||row.dropsFromMonsters!==false)&&!selected.some(item=>item.id===row.id));
 const selectedMarkup=selected.map(item=>`<li><span>${esc(item.name)}</span><button type="button" class="button ghost" data-world-remove-drop-item="${esc(item.id)}" aria-label="${t('Retirar','Remove')} ${esc(item.name)}" ${blocked?'disabled':''}>${t('Retirar','Remove')}</button></li>`).join('');
 return `<details class="world-authoring" data-world-details="create-drop-${state.mapDefinitionId}"><summary>${t('Crear y asignar un Drop','Create and assign a Drop')}</summary><p>${t('La nueva regla se asigna al mapa o al Monster elegido. Una asignación al Monster afecta sus apariciones en otros mapas.','Assign a rule to this map or a Monster. A Monster rule applies to all its Spawns, including other maps.')}</p>${catalogForm('drop-monsters','dropMonsterQuery',state.dropMonsterQuery,t('Buscar un Monster de este mapa','Find a Monster on this map'),t('Nombre o número','Name or number'),blocked,t)}${catalogForm('items','itemQuery',state.itemQuery,t('Buscar Items para la regla','Find Items for this rule'),t('Nombre del Item','Item name'),blocked,t)}<form data-world-form="drop-create"><fieldset ${blocked?'disabled':''}><label>${t('Asignar a','Assign to')}<select ${authoredField} name="monsterDefinitionId">${choiceOptions(monsters,values.monsterDefinitionId,t('Este mapa','This map'))}</select></label><label>${t('Nombre de la regla','Rule name')}<input ${authoredField} name="description" value="${esc(values.description)}" maxlength="100" required></label><label>${t('Probabilidad del grupo (%)','Group chance (%)')}${authoredInput('chance',values.chance,0,100,'any')}</label><div class="world-authoring-picker"><label>${t('Item para agregar','Item to add')}<select name="itemCandidate">${choiceOptions(available,'',t('Elige un Item…','Choose an Item…'))}</select></label><button type="button" class="button" data-world-add-drop-item ${!available.length||selected.length>=25?'disabled':''}>${t('Agregar Item','Add Item')}</button></div>${selected.length?`<ul class="world-authored-items" aria-label="${t('Items de la nueva regla','Items in the new rule')}">${selectedMarkup}</ul>`:'<p>'+t('Agrega al menos un Item.','Add at least one Item.')+'</p>'}<button class="button primary" ${!selected.length?'disabled':''}>${t('Revisar nuevo Drop','Review new Drop')}</button></fieldset></form></details>`;
}
const pageButtons=(state,t)=>{
 const total=state.data?.total??0,shown=state.data?.items?.length??0;
 if(!state.offset&&shown>=total)return '';
 return `<nav class="world-pagination" aria-label="${t('Páginas de resultados','Result pages')}">${button('previous',t('← Anterior','← Previous'),state.offset===0||state.loading,true)}<span>${shown?`${state.offset+1}–${state.offset+shown} ${t('de','of')} ${total}`:t('0 entradas en esta página','0 entries on this page')}</span>${button('next',t('Siguiente →','Next →'),state.loading||state.offset+shown>=total,true)}</nav>`;
};
const openMuHost=hostname=>hostname==='localhost'?'localhost':'127.0.0.1';
const worldGroups=[
 {title:['Balance','Balance'],sections:['rates','drops']},
 {title:['Mapas','Maps'],sections:['spawns','gates','warps']},
 {title:['Entidades','Entities'],sections:['shops','monsters']},
 {title:['Eventos y cajas','Events and boxes'],sections:['events','boxes','kundun']},
];

function worldTabs(state,disabled,t){
 const names={boxes:t('Cajas','Boxes'),events:t('Eventos','Events')};
 return `<div class="world-toolbar"><nav class="tabs world-mode-tabs" aria-label="${t('Secciones de Mundo','World sections')}">${worldGroups.map(group=>`<div class="world-mode-group" role="group" aria-label="${t(...group.title)}"><span class="world-mode-label" aria-hidden="true">${t(...group.title)}</span>${group.sections.map(key=>`<button type="button" data-world-section="${key}" data-world-focus="section-${key}" aria-pressed="${state.section===key}">${names[key]??label[key]}</button>`).join('')}</div>`).join('')}</nav>${button('refresh',t('Actualizar','Refresh'),disabled)}</div>`;
}

function worldSearch(state,disabled,t){
 const fields={
  warps:[t('Buscar Warp','Find a Warp'),t('Nombre o índice','Name or index')],
  drops:[t('Buscar Drops','Find Drops'),t('Grupo, ID, Item o entidad','Group, ID, Item or entity')],
  spawns:[t('Buscar entidad','Find an entity'),t('Nombre o número','Name or number')],
  shops:state.npcNumber===null?[t('Buscar NPC','Find an NPC'),t('Nombre o número','Name or number')]:[t('Buscar Item del surtido','Find a stocked Item'),t('Nombre del Item','Item name')],
 };
 const field=fields[state.section];if(!field)return '';
 const help=state.section==='drops'?t('Busca por nombre o ID del grupo, Item explícito o mapa, Monster u otro uso registrado.','Search by group name or ID, explicit Item, map, Monster, or another known use.'):t('La búsqueda no distingue mayúsculas y minúsculas.','Search is case-insensitive.');
 return `<form data-world-search class="world-search world-context-search"><label>${field[0]}<input id="world-filter-query" name="query" type="search" data-world-focus="search" value="${esc(state.searchText??state.query)}" maxlength="60" placeholder="${field[1]}" title="${help}" ${disabled?'disabled':''}></label><button class="button" data-world-focus="search-submit" ${disabled?'disabled':''}>${t('Buscar','Search')}</button>${state.query?button('clear-search',t('Limpiar','Clear'),disabled,true):''}</form>`;
}

function dropSourceFilter(state,disabled,t){
 if(state.section!=='drops')return '';
 const labels={
  all:t('Todos los usos','All uses'),
  map:t('Mapas','Maps'),
  monster:'Monsters',
  quest:'Quests',
  eventReward:t('Recompensas de eventos','Event rewards'),
  box:t('Cajas','Boxes'),
  shared:t('Varios usos guardados','Multiple saved uses'),
  unreferenced:t('Sin usos en el catálogo','No catalog uses'),
 };
 const selected=state.dropSource??'all';
 const options=WORLD_DROP_SOURCES.map(source=>`<option value="${source}" ${selected===source?'selected':''}>${labels[source]}</option>`).join('');
 return `<form class="world-drop-source" aria-label="${t('Usos guardados','Saved uses')}"><label for="world-drop-source">${t('Usado en','Used in')}<select id="world-drop-source" data-world-focus="drop-source" ${disabled||state.mapScope==='choose'?'disabled':''}>${options}</select></label></form>`;
}

function mapContext(state,disabled,hostname,language){
 if(!worldSectionUsesMap(state.section))return '';
 const t=(es,en)=>language==='en'?en:es,title=state.section==='warps'?t('Mapa de destino','Destination map'):t('Mapa','Map');
 const selected=state.maps?.configurationId===state.access?.configurationId&&state.maps?.items?.find(row=>row.id===state.mapDefinitionId&&mapGuid(row.id));
 const optionLabel=state.section==='drops'?t('Registro completo · todos los grupos','Full registry · all groups'):t('Todas las tiendas · incluye sin ubicación','All shops · includes unplaced shops');
 const options=mapSelectOptions(state.maps,{selectedId:state.mapDefinitionId??(state.mapScope==='registry'?'registry':''),allValue:requiresMap(state.section)?null:'registry',allLabel:optionLabel,language});
 const note=state.mapScope==='registry'?(state.section==='drops'?t('Registro de grupos: estar registrado no significa aplicarse globalmente. Revisa sus usos y condiciones.','The registry includes rules with different uses. Open a group to check where it applies.'):t('El directorio también incluye tiendas sin Spawns configurados.','The directory also includes shops with no configured Spawns.')):'';
 const original=selected&&['spawns','gates','drops'].includes(state.section)?`<a class="world-context-original" data-navigation href="http://${openMuHost(hostname)}:8090/map-editor/${selected.id}" target="_blank" rel="noopener noreferrer">${t('Map Editor de OpenMU ↗','OpenMU Map Editor ↗')}</a>`:'';
 const search=worldSearch(state,disabled||!state.access||state.mapScope==='choose'||!state.maps,t);
 const mapCount=state.maps?.items?.length??0;
 const help=state.maps?(mapCount===1?t('1 mapa disponible','1 map available'):mapCount+t(' mapas disponibles',' maps available')):t('Consultando mapas…','Loading maps…');
 return `<section class="world-map-context" data-world-context aria-label="${t('Filtros de mapa','Map filters')}"><div class="world-context-bar"><form data-world-map><label for="world-map-select">${title}<select id="world-map-select" data-world-focus="map" name="mapDefinitionId" ${disabled||!state.maps?'disabled':''} aria-describedby="world-map-help">${options}</select></label></form>${dropSourceFilter(state,disabled,t)}${search}</div><div class="world-context-foot"><small id="world-map-help">${help}</small>${original}${note?`<p>${note}</p>`:''}</div></section>`;
}

const draftCount=state=>worldDraftCount(state)+(state.mapScope==='map'&&authoredForm[state.section]&&Object.keys(authoredDraft(state,authoredForm[state.section])).length?1:0);
const draftMessage=(count,t)=>count?`${count} ${count===1?t('borrador sin guardar','unsaved draft'):t('borradores sin guardar','unsaved drafts')} ${t('en esta vista','in this view')}.`:'';

function renderWorldRates(state,blocked,t){
 const globals=[
  {key:'global-exp',rate:'experience',value:state.data.experienceRate,title:'EXP global',serverId:null},
  {key:'global-master',rate:'masterExperience',value:state.data.masterExperienceRate,title:'Master EXP global',serverId:null},
 ];
 if(state.data.moneyAmount.length===1)globals.push({key:'global-money',rate:'money',value:state.data.moneyAmount[0].value,title:t('Zen que sueltan los monstruos','Zen dropped by monsters'),serverId:null});
 const servers=state.data.servers.map(s=>{
  const server='Server '+s.serverId,description=worldText(s.description);
  return {key:'server-'+s.serverId,rate:'experience',value:s.experienceRate,title:description&&description!==server?server+' · '+description:server,serverId:s.serverId};
 });
 const cards=rows=>`<div class="world-cards">${rows.map(row=>{
  const d=draft(state,row.key,{value:row.value});
  return `<form data-world-form="rate" data-key="${row.key}" data-rate="${row.rate}" data-server="${row.serverId??''}" class="world-card world-rate-card"><h3>${esc(row.title)}</h3><p>${t('Guardado','Saved')}: ×${esc(row.value)}</p><div class="world-rate-controls"><label>${t('Multiplicador','Multiplier')}${input('value',d.value,row.rate==='money'?0:1,1000,'any')}</label><button class="button" ${blocked?'disabled':''}>${t('Revisar cambio','Review change')}</button></div></form>`;
 }).join('')}</div>`;
 return `<section class="world-rates-group" aria-label="${t('Rates globales','Global rates')}">${cards(globals)}${state.data.moneyAmount.length!==1?`<p class="option-help">${t('El Rate de Zen no se puede editar aquí: la configuración tiene más de un valor global de Zen (MoneyAmountRate).','The Zen rate cannot be edited here: the configuration has more than one global Zen value (MoneyAmountRate).')}</p>`:''}</section>`
  + (servers.length?`<section class="world-rates-group"><h2>${t('Rates por canal','Channel rates')}</h2><p class="option-help">${t('El multiplicador del canal se aplica a EXP y Master EXP. Los bonos de personaje o mapa también pueden influir. Se muestran hasta 100 servidores.','The channel multiplier applies to EXP and Master EXP. Character or map bonuses can also apply. This list shows up to 100 configured servers.')}</p>${cards(servers)}</section>`:'');
}
const consumerName=(kind,t)=>({map:t('Mapa','Map'),monster:'Monster',quest:'Quest',eventReward:t('Recompensa de evento','Event reward'),box:t('Caja','Box')})[kind]??t('Otro uso','Other use');
function dropScope(row,t){
 const items=row.consumers?.items,total=row.consumers?.total;
 const uses=Array.isArray(items)?items.filter(use=>use&&typeof use==='object'):[],maps=Array.isArray(row.maps)?row.maps:[];
 const summary=total>1?`${total} ${t('usos conocidos · regla compartida','known uses · shared rule')}`:total===1?t('1 uso conocido','1 known use'):t('Usos de la regla','Rule uses');
 const list=uses.map(use=>{
  const map=use.kind==='map'?maps.find(map=>map?.id===use.id):null;
  const name=map?mapLabel(map):worldText(use.name);
  return `<li><span>${esc(consumerName(use.kind,t))}</span><strong>${esc(name||t('Sin nombre','Unnamed'))}</strong>${use.references>1?`<small>${esc(use.references)} ${t('referencias','references')}</small>`:''}</li>`;
 }).join('');
 const scope=total>1?t('OpenMU reutiliza la misma regla en estos lugares. Guardarla cambia todos sus usos.','OpenMU shares this rule across these locations. A saved change applies to every use.'):t('Los usos son referencias guardadas a esta misma regla.','These are saved references to this rule.');
 const incomplete=!Array.isArray(items)||uses.length!==items.length||row.consumers?.truncated===true;
 return `<details class="world-drop-scope" data-world-details="drop-${esc(row.id)}"><summary>${summary}</summary><p>${scope}</p>${list?`<ul>${list}</ul>`:incomplete?'':'<p>'+t('No se encontraron referencias en esta lectura.','No references were returned.')+'</p>'}${incomplete?'<p>'+t('La lista de referencias está incompleta.','The reference list is incomplete.')+'</p>':''}<p>${t('La lectura cubre mapas, Monsters, Quests, eventos y cajas. El estado de personajes, Quests activas y plugins puede aportar otros usos.','This list covers maps, Monsters, Quests, events and boxes. Character state, active Quests and plugins can add related rules.')}</p></details>`;
}
function dropConditions(row,t){
 const conditions=row.conditions??{},min=conditions.minimumMonsterLevel??row.minimumMonsterLevel,max=conditions.maximumMonsterLevel??row.maximumMonsterLevel;
 const restriction=conditions.monsterRestriction;
 const level=min!=null&&max!=null?`${t('Nivel del Monster','Monster Level')} ${min}–${max}`:min!=null?`${t('Nivel mínimo del Monster','Minimum Monster Level')} ${min}`:max!=null?`${t('Nivel máximo del Monster','Maximum Monster Level')} ${max}`:'';
 const monster=restriction?`Monster ${worldText(restriction.name)||restriction.number}`:row.monsterNumber!=null?`Monster ${row.monsterNumber}`:'';
 return level||monster?`<p>${t('Condiciones','Conditions')} · ${esc([level,monster].filter(Boolean).join(' · '))}${row.warnings?.includes('monster-owned-rules-bypass-monster-level-and-monster-restriction-filters')?t(' · Se aplican a reglas del mapa, personaje o Quest. El Monster que tiene asignada esta regla directamente omite estos filtros.',' · Map, character and Quest rules use these filters. Direct Monster rules bypass them.'):''}</p>`:'';
}
function dropTechnicalDetails(row,language){
 const t=(es,en)=>language==='en'?en:es,description=worldText(row.description);
 return `<details class="world-drop-scope" data-world-details="drop-technical-${esc(row.id)}">
  <summary>${t('Detalles en OpenMU','OpenMU details')}</summary>
  ${description?`<p>${t('Descripción guardada','Saved description')} · ${esc(description)}</p>`:''}
  <p>${t('Tipo','Type')} · ${esc(row.itemType)}</p>
 </details>`;
}
function dropItemsSummary(row,heading,language){
 const t=(es,en)=>language==='en'?en:es;
 const names=(row.items??[]).map(item=>worldText(item.name)).filter(Boolean);
 if(row.itemType==='Ancient'&&names.length)
  return `<p>${t('El generador Ancient ignora la lista de Items guardada.','The Ancient generator ignores the saved Item list.')}</p>`;
 if(names.length===1&&names[0]===heading)return '';
 return names.length?`<p>${esc(names.join(', '))}</p>`:'';
}
function spawnDropExplanation(state,target,disabled,language){
 const t=(es,en)=>language==='en'?en:es;
 if(state.dropExplanation?.target.id!==target.id)return '';
 const {loading,error,data,offset}=state.dropExplanation;
 if(loading)return '<p role="status">'+t('Consultando reglas de Drops…','Loading Drop rules…')+'</p>';
 if(error)return `<p role="alert" class="status error">${esc(error)}</p>`;
 if(!data)return '';
 const rows=data.items.map(row=>`<article><h5>${esc(worldDropHeading(row,language))}</h5><p>${t('Probabilidad del grupo','Group chance')} <strong>${esc(worldPercent(row.chance))}%</strong></p><p>${t('Asignada a','Assigned to')} ${row.sources.map(source=>esc(consumerName(source.kind,t)+' '+source.name)+(source.occurrences>1?` (${esc(source.occurrences)} ${t('referencias','references')})`:'')).join(t(' y ',' and '))}</p>${dropConditions(row,t)}${dropScope(row,t)}${dropTechnicalDetails(row,language)}</article>`).join('');
 return `<div class="world-drop-explanation"><p>${t('Reglas que el generador predeterminado considera para','Rules the default generator evaluates for')} ${esc(target.name||t('este Monster','this Monster'))} ${t('en este mapa. Quest activas, Party, personaje y plugins pueden añadir condiciones. El porcentaje es del grupo.','on this map. Active Quests, Party, character state and plugins may add conditions. Percentages are group chances.')}</p>${rows||'<p>'+t('No hay reglas candidatas en esta lectura.','No candidate rules were returned.')+'</p>'}${data.total>WORLD_PAGE_SIZE?`<div class="world-pagination">${button('explain-previous',t('← Anterior','← Previous'),disabled||offset===0)}<span>${offset+1}–${offset+data.items.length} ${t('de','of')} ${data.total} ${t('reglas','rules')}</span>${button('explain-next',t('Siguiente →','Next →'),disabled||offset+data.items.length>=data.total)}</div>`:''}</div>`;
}
const kundunDraftKey=state=>JSON.stringify([state.data?.configurationId,state.data?.boxId,state.kundunVariant]);
function kundunPanel(state,blocked,t,language){
 const current=state.kundunDrafts?.[kundunDraftKey(state)]??{};
 const catalog=state.kundunChoices?.configurationId===state.data.configurationId?state.kundunChoices:null;
 const reasons={'shared-group':t('La misma regla está asignada a otro contenido. Puede consultarse aquí.','This rule is shared with other content. View its saved configuration here.'), 'custom-rules':t('Esta caja usa reglas personalizadas. Consulta su configuración avanzada.','This box uses custom rules. See its advanced settings.'), 'inactive-box':t('La variante de la caja está inactiva.','This box variant is inactive.'), 'incomplete-list':t('La lista completa no cabe en este editor.','The complete list exceeds this editor’s capacity.')};
 const requiredLevel=Math.max(0,...state.data.rules.map(rule=>rule.requiredCharacterLevel));
 let remaining=1;
 return `<section class="world-kundun" aria-label="Box of Kundun">
  <nav class="kundun-variants world-reward-variants" aria-label="${t('Variantes de Box of Kundun','Box of Kundun variants')}">${[1,2,3,4,5].map(variant=>`<button type="button" class="button" data-kundun-variant="${variant}" aria-pressed="${variant===state.kundunVariant}" data-world-focus="kundun-${variant}" aria-label="Box of Kundun +${variant}">+${variant}</button>`).join('')}</nav>
  <header class="world-reward-context"><div><h2>Box of Kundun +${state.kundunVariant}</h2><p>${t('Guardada como Item Level','Stored as Item Level')} ${state.data.sourceItemLevel} · ${state.data.isActive?t('Activa','Active'):t('Inactiva','Inactive')}</p></div>
   ${requiredLevel>0?`<p>${t('Level mínimo para abrir esta variante','Minimum Level to open this variant')} ${requiredLevel}</p>`:''}</header>
  <p class="option-help">${t('OpenMU elige un grupo antes de elegir el premio. El porcentaje indica la posibilidad de que toque ese grupo.','OpenMU selects a group before choosing the reward. The percentage shows the chance of selecting that group.')}</p>
  <div class="kundun-rules">${state.data.rules.map(row=>{
   const probability=Math.min(remaining,Math.max(0,row.chance));remaining=Math.max(0,remaining-probability);
   const selected=new Set(row.items.map(item=>item.id)),choices=catalog?.items?.filter(item=>!selected.has(item.id))??[];
   const retained=current.addItemId&&current.addName&&!selected.has(current.addItemId)&&!choices.some(item=>item.id===current.addItemId)?[{id:current.addItemId,name:current.addName},...choices]:choices;
   const list=row.items.length?`<details class="world-reward-items" data-world-details="kundun-items-${row.id}"><summary data-world-focus="kundun-items-${row.id}">${t('Items en la lista','Items in the list')} · ${row.itemsTotal}</summary>
    <ul class="kundun-items" aria-label="${t('Recompensas de','Rewards for')} ${esc(row.itemType)}">${row.items.map(item=>`<li><span>${esc(item.name)}</span>${item.eligible?'':`<small>${t('Fuera del sorteo actual','Unavailable in the current draw')}</small>`}</li>`).join('')}</ul>${row.itemsTotal>row.items.length?`<p>${t('OpenMU muestra sólo parte de esta lista.','OpenMU shows part of this list.')}</p>`:''}</details>`:'';
   return `<article class="world-card world-reward-group" data-box-reward-group="${row.id}">${boxRuleHeader(row.itemType==='Money'?'Zen':row.itemType,probability,row.chance,language)}
    ${row.description?`<p>${esc(row.description)}</p>`:''}${row.itemType==='Money'?`<p class="world-reward-zen">${Number(row.moneyAmount).toLocaleString(language==='en'?'en':'es-PE')} Zen</p>`:`<p>${row.itemsTotal} Items · ${t('Rango de Level configurado','Configured Level range')} +${row.minimumLevel}–+${row.maximumLevel}</p>${list||'<p>'+t('La regla no contiene una lista explícita de Items.','The rule has no explicit Item list.')+'</p>'}`}
    ${row.requiredCharacterLevel>0?`<p>${t('Level mínimo del personaje','Minimum character Level')} ${row.requiredCharacterLevel}</p>`:''}
    ${row.editBlock===null?`<details data-world-details="kundun-${row.id}"><summary>${t('Editar lista de recompensas','Edit reward list')}</summary><form data-world-kundun-search class="world-authoring-search"><label>${t('Buscar Item compatible','Find a compatible Item')}<input name="kundunQuery" maxlength="60" value="${esc(state.kundunQuery)}"></label><button class="button">${t('Buscar','Search')}</button></form>${catalog?`<p class="muted">${choices.length} ${t('disponibles de','available out of')} ${catalog.total} ${t('resultados. Refina la búsqueda para ver otros.','results. Narrow your search to see more.')}</p>`:''}<form data-world-form="kundun" data-id="${row.id}"><fieldset ${blocked?'disabled':''}><label>${t('Agregar Item','Add Item')}<select name="addItemId" data-kundun-field>${choiceOptions(retained,current.addItemId,t('Conservar lista','Keep list'))}</select></label><label>${t('Retirar Item','Remove Item')}<select name="removeItemId" data-kundun-field>${choiceOptions(row.items,current.removeItemId,t('Conservar todos','Keep all'))}</select></label><button class="button primary">${t('Revisar recompensas','Review rewards')}</button></fieldset></form></details>`:reasons[row.editBlock]?`<p class="option-help">${reasons[row.editBlock]}</p>`:''}</article>`;
  }).join('')||'<p>'+t('Esta variante no tiene grupos de recompensa en la configuración guardada.','The saved configuration has no reward groups for this variant.')+'</p>'}</div></section>`;
}

function worldShopDirectory(state,rows,t){
 if(!rows.length)return `<p class="empty-state">${state.query?t('No hay tiendas que coincidan con la búsqueda.','No shops match your search.'):t('No hay tiendas en esta selección.','No shops in this selection.')}</p>`;
 const merchants=rows.map(row=>{
  const href=worldShopEditorHref(state,row),name=esc(worldText(row.name));
  const productCount=row.itemCount+' '+(row.itemCount===1?t('Item configurado','configured Item'):t('Items configurados','configured Items'));
  return `<li class="world-shop-item"><div class="world-shop-row"><div><h3>${name}</h3>
   <p>NPC ${row.number} · ${productCount}${row.sharedAcrossMaps?' · '+t('Surtido compartido entre mapas','Assortment shared across maps'):''}</p></div>
   ${href?`<a class="button" data-navigation href="${esc(href)}">${t('Editar tienda','Edit shop')}</a>`:`<p>${t('Actualiza el directorio para confirmar la identidad de esta tienda.','Refresh the directory to confirm the current shop.')}</p>`}</div>
   <details class="world-shop-prices"><summary>${t('Precios y valores avanzados','Prices and advanced values')}</summary>
   <p>${t('Los precios base pueden afectar otras tiendas que usan la misma definición.','Other shops can use the same base prices.')}</p>
   <button class="button" data-world-npc="${row.number}">${t('Consultar valores y precios','View values and prices')}</button></details></li>`;
 }).join('');
 return `<ul class="world-shop-directory" aria-label="${t('Tiendas NPC','NPC shops')}">${merchants}</ul>`;
}

export function renderWorldPanel(state,options={}){
 const status=worldReadStatus(state.data,state),blocked=state.loading||options.disabled||options.readOnly||!status.ready;
 const directory=state.section==='monsters',events=state.section==='events',t=(es,en)=>options.language==='en'?en:es;
 let html=`<section class="world-panel" aria-label="${t('Administración de Mundo','World administration')}">${worldTabs(state,state.loading||options.disabled,t)}`;
 if(events&&state.eventScheduleNotice)html+=`<p role="status">${esc(state.eventScheduleNotice.runtimeVerified?t('Horario guardado y cargado por OpenMU.','OpenMU saved and loaded the schedule.'):t('Horario guardado. El estado en el juego aún no está confirmado.','Schedule saved. The live state is still unconfirmed.'))}</p>`;
 if(state.error)html+=`<p role="alert" class="status error">${esc(state.error)}</p>`;
 html+=mapContext(state,state.loading||options.disabled,options.hostname,options.language);
 if(state.loading)return html+`<p role="status">${directory?t('Consultando Monsters y NPCs…','Loading Monsters and NPCs…'):events?t('Consultando Eventos…','Loading Events…'):t('Consultando configuración…','Loading configuration…')}</p></section>`;
 if(events&&state.access&&(!state.data||status.ready))return html+renderEventDirectory(state.data,{disabled:state.loading||options.disabled,readOnly:options.readOnly,language:options.language,hostname:options.hostname,filter:state.eventFilter,levelFilter:state.eventLevelFilter})+'</section>';
 if(directory&&state.access&&(!state.data||status.ready))return html+renderMonsterDirectory(state.data,{query:state.query,disabled:state.loading||options.disabled,language:options.language,hostname:options.hostname})+'</section>';
 if(!state.data){
  if(state.access&&state.section==='boxes')return html+boxTabs(state.boxKind,options.language)+'</section>';
  if(state.access&&worldSectionUsesMap(state.section)&&state.mapScope==='choose'){
   const instructions={
    spawns:t('Consulta las entidades y sus ubicaciones en el mapa.','View the entities and their locations on the map.'),
    gates:t('Consulta entradas y destinos de los Gates del mapa.','View Gates leaving this map and their destinations.'),
    warps:t('Elige el destino para ver sus Warps y requisitos.','Choose the destination to view its Warps and requirements.'),
    drops:t('Consulta los grupos de Drops del mapa o abre el registro completo.','View the map’s Drop groups or open the full registry.'),
    shops:t('Consulta sus NPCs vendedores o abre el directorio completo.','View its NPC merchants or open the full directory.'),
   };
   return html+`<div class="empty-state"><strong>${t('Elige un mapa para empezar.','Choose a map to get started.')}</strong><p>${instructions[state.section]}</p></div></section>`;
  }
  if(state.access&&state.error)return html+`<p class="empty-state">${t('Actualiza la consulta para volver a ver esta sección.','Refresh the query to view this section again.')}</p></section>`;
  const hostname=openMuHost(options.hostname);
  return html+`<div class="empty-state">${t('Conecta una sesión Administrator de OpenMU para consultar y editar Mundo.','Sign in as OpenMU Administrator to view and edit World.')} <a href="http://${hostname}:8090/login" target="_blank" rel="noopener">${t('Abrir acceso OpenMU','Open OpenMU sign-in')}</a></div></section>`;
 }
 if(!status.ready)return html+`<p role="alert">${esc(status.message)}</p></section>`;
 if(state.section==='kundun')return html+kundunPanel(state,blocked,t,options.language)+'</section>';
 if(state.section==='boxes')return html+renderBoxRewards(state,blocked,options.language)+'</section>';
 const count=draftCount(state);
 html+=`<div class="world-draft-note" ${count?'':'hidden'}><span data-world-draft-count role="status">${draftMessage(count,t)}</span>${button('discard',t('Descartar borradores de esta vista','Discard drafts in this view'),state.loading||options.disabled)}</div>`;
 const rows=state.data.items??[];
 if(state.section==='rates'){
  html+=renderWorldRates(state,blocked,t);
 }else if(state.section==='drops'){
  html+='<div class="world-drop-actions">';
  if(activeMap(state))html+=dropAuthoring(state,blocked,t);
  const choices=state.itemChoices,lookupKey='drop-lookup-'+state.mapScope+'-'+(state.mapDefinitionId??'registry');
  html+=`<details class="world-authoring world-drop-tools" data-world-details="${lookupKey}"><summary>${t('Buscar Item para agregar','Find an Item to add')}</summary><form data-world-item-search><label>${t('Nombre del Item','Item name')}<input name="itemQuery" value="${esc(state.itemQuery)}" maxlength="60" placeholder="${t('Nombre del Item','Item name')}" ${state.loading||options.disabled?'disabled':''}></label><button class="button" ${state.loading||options.disabled?'disabled':''}>${t('Buscar Items','Search Items')}</button></form><p class="option-help">${choices?`${choices.items?.length??0} ${t('Items disponibles para elegir en los grupos de esta página.','Items available to select in the groups on this page.')} ${choices.total>WORLD_PAGE_LIMIT?t('Refina la búsqueda para encontrar otros.','Refine the search to find others.'):''}`:t('Los resultados aparecen en el selector Agregar Item de cada grupo.','Results appear in each group’s Add Item selector.')}</p></details></div><p class="option-help">${t('La probabilidad final de un Item depende de las condiciones y de las otras reglas que intervienen.','Group odds also depend on the rule conditions and generator order.')}</p><div class="world-cards">`;
  for(const row of rows){
   const d=draft(state,row.id,{chance:Number((row.chance*100).toPrecision(10)),removeItemId:'',addItemId:''}),caps=row.capabilities??{},chanceEditable=caps.canEditChance===true,membership=chanceEditable&&!row.itemsTruncated,dedicated=caps.chanceDisabledReason==='quest-event-requires-exact-editor',reason=dedicated?t('Consulta el alcance guardado para ver si esta regla admite el editor de probabilidad.','Check saved scope to see if the chance editor supports this rule.'):caps.chanceDisabledReason==='box-rules-require-dedicated-editor'?t('Las reglas de cajas usan su propio editor.','Box rules have a dedicated editor.'):!chanceEditable?t('Este grupo es de consulta en Studio. Usa su configuración avanzada para editarlo.','This group is read only in Studio. Open its advanced settings to edit it.'):caps.disabledReason?t('Su categoría no permite cambiar la lista de Items desde este editor.','This category does not support editing the Item list here.'):null;
   const heading=worldDropHeading(row,options.language);
   html+=`<article class="world-card"><h3>${esc(heading)}</h3><p>${t('Guardado','Saved')}: <strong>${esc(worldPercent(row.chance))}%</strong> · Level ${esc(row.itemLevel??t('variable','varies'))}</p>${dropConditions(row,t)}${dropItemsSummary(row,heading,options.language)}${dropScope(row,t)}${dropTechnicalDetails(row,options.language)}${renderDropImpact(row,state.dropImpact,options.language,blocked)}${renderSharedDropEditor(row,state.dropImpact,state.sharedDropEditor,options.language,blocked||options.readOnly)}${renderMonsterDropLevel(row,state.dropImpact,state.sharedDropEditor,options.language,blocked||options.readOnly)}${renderConsumerDropChance(row,state.dropImpact,state.sharedDropEditor,options.language,blocked||options.readOnly)}${reason?`<p class="world-drop-reason">${reason} <a href="http://${openMuHost(options.hostname)}:8090/edit-item-drops" target="_blank" rel="noopener">${t('Configuración avanzada','Advanced settings')} ↗</a></p>`:''}${row.itemsTruncated?'<p>'+t('La lista de Items es parcial. No se permite cambiar sus referencias.','Studio needs a complete Item list to change its references.')+'</p>':''}${dedicated?'':`<form data-world-form="drop" data-id="${row.id}"><fieldset class="world-drop-fields" ${!chanceEditable?'disabled':''}><label>${t('Probabilidad del grupo (%)','Group chance (%)')}${input('chance',d.chance,0,100,'any')}</label>${membership&&caps.canRemoveItem===true?`<label>${t('Retirar referencia','Remove reference')}<select name="removeItemId" data-world-field="removeItemId"><option value="">${t('Conservar todas','Keep all')}</option>${(row.items??[]).map(i=>`<option value="${i.id}" ${d.removeItemId===i.id?'selected':''}>${esc(worldText(i.name))}</option>`).join('')}</select></label>`:''}${membership&&caps.canAddItem===true?`<label>${t('Agregar Item','Add Item')}<select name="addItemId" data-world-field="addItemId"><option value="">${t('No agregar','Do not add')}</option>${d.addItemId&&!(state.itemChoices?.items??[]).some(i=>i.id===d.addItemId)?`<option value="${esc(d.addItemId)}" selected>${t('Item elegido en la búsqueda anterior','Item selected in a previous search')}</option>`:''}${(state.itemChoices?.items??[]).filter(i=>!(row.items??[]).some(current=>current.id===i.id)).map(i=>`<option value="${esc(i.id)}" ${d.addItemId===i.id?'selected':''}>${esc(worldText(i.name))}</option>`).join('')}</select></label>`:''}<button class="button" ${blocked||!chanceEditable?'disabled':''}>${t('Revisar cambio','Review change')}</button></fieldset></form>`}${caps.canReadConditions===true&&activeMap(state)?renderDropConditions(row,state.dropConditionEditor,options.language,blocked):''}</article>`;
  }
  html+='</div>'+pageButtons(state,t);
 }else if(state.section==='shops'){
  if(state.npcNumber===null)html+=worldShopDirectory(state,rows,t);
  else{
   html+=`${button('merchants',t('← Lista de NPC','← NPC list'))}<h2>${esc(worldText(state.data.npcName))} · NPC ${state.npcNumber}</h2><p>${t('Las tiendas reutilizan plantillas de Items. Cantidad está disponible sólo para Items apilables.','Shops share Item definitions. Quantity is available for stackable Items.')}</p><div class="world-cards">`;
   for(const row of rows){const d=draft(state,row.id,{level:row.level,quantity:row.quantity});html+=`<article class="world-card"><h3>${esc(worldText(row.name))} +${row.level}</h3><p>Slot ${row.itemSlot} · ${t('compra calculada','calculated buying price')} ${esc(row.calculatedBuyingPrice)} Zen ${t('antes de impuestos','before tax')}</p><form data-world-form="shop" data-id="${row.id}"><label>Level${input('level',d.level,0,Math.min(row.maximumLevel??0,15))}</label>${row.quantity!==null?`<label>${t('Cantidad por compra','Quantity per purchase')}${input('quantity',d.quantity,1,row.maximumQuantity)}</label>`:'<p>'+t('No apilable: cantidad fija de una pieza.','This Item does not stack. Each purchase includes one unit.')+'</p>'}<button class="button" ${blocked?'disabled':''}>${t('Revisar Item','Review Item')}</button></form><details><summary>${t('Precios base compartidos por Level','Shared base prices by Level')}</summary><p>${t('Un cambio afecta todos los Items y tiendas que usan esta definición de precio. Cantidad, Options e impuestos pueden cambiar el precio final.','The change applies anywhere this price definition is used. Quantity, Options and tax can affect the final price.')}</p>${(row.fixedPrices??[]).map(price=>{const pd=draft(state,price.id,{price:price.price});return `<form data-world-form="price" data-id="${row.id}" data-price-id="${price.id}"><label>${t('Base por unidad','Base price per unit')} · Level ${price.level}${input('price',pd.price,0,3000000000)}</label><button class="button" ${blocked?'disabled':''}>${t('Revisar precio compartido','Review shared price')}</button></form>`;}).join('')||'<p>'+t('Este Item usa una fórmula o cálculo automático. No tiene un precio fijo existente para editar aquí.','This Item uses a calculated price.')+'</p>'}</details></article>`;}
   html+='</div>';
  }
  html+=pageButtons(state,t);
 }else if(state.section==='warps'){
  html+=renderWarps(state.data,{language:options.language,blocked,draft:(id,values)=>draft(state,id,values)});
 }else if(state.section==='gates'){
   const enabled=activeMap(state);
   if(enabled)html+=gateAuthoring(state,blocked,t,options.language);
   html+='<div class="world-cards">'+rows.map(row=>{
    const target=knownMaps(state).find(map=>map.id===row.targetMapDefinitionId);
    return `<article class="world-card"><h3>Gate ${esc(row.number)} · ${esc(target?mapLabel(target,options.language):row.targetMapDefinitionId??t('sin destino configurado','no configured destination'))}</h3><p>${t('Entrada','Entrance')} ${esc(boundsLabel(row.source,t))} · ${t('salida','exit')} ${esc(boundsLabel(row.target,t))}</p><p>${t('Level mínimo','Minimum Level')} ${esc(row.levelRequirement)}</p>${row.canRemove===true&&enabled?`<form data-world-form="gate-remove" data-id="${esc(row.id)}"><button class="button" ${blocked?'disabled':''}>${t('Revisar retirada del par','Review pair removal')}</button></form>`:'<p>'+t('Este par no admite retirada desde Studio.','Studio cannot remove this pair.')+'</p>'}</article>`;
   }).join('')+'</div>'+pageButtons(state,t);
 }else if(state.section==='spawns'){
   if(activeMap(state))html+=spawnAuthoring(state,blocked,t,options.language);
   html+=`<p class="option-help">${rows.length} ${rows.length===1?t('ubicación','location'):t('ubicaciones','locations')} ${t('en esta página. Usa la búsqueda o cambia de página para ver más. Coordenadas MU: horizontal = Y; vertical = X. Cantidad 0 desactiva una aparición.','on this page. Search or change pages to see more. MU coordinates: Y is horizontal and X is vertical. Quantity 0 disables a Spawn.')}</p>`;
   for(const {title,groups} of worldSpawnSections(rows)){
    html+=`<section class="world-spawn-section"><h3>${title==='Objetos y otras entidades'?t(title,'Objects and other entities'):title}</h3><div class="world-spawn-groups">`;
    for(const group of groups){
     const target=worldDropExplainTarget(group);
     html+=`<details class="world-spawn-group" data-world-details="${esc(group.key)}"><summary><span><strong>${esc(group.name)}</strong><small>${esc(group.kind??'NPC / Monster')} · ${esc(group.number)}</small></span><span>${group.locations.length} ${group.locations.length===1?t('ubicación','location'):t('ubicaciones','locations')} ${t('en esta página','on this page')}</span></summary>${target?`<div class="world-spawn-inspect"><button type="button" class="button ghost" data-world-explain="${esc(target.id)}" ${state.loading||options.disabled?'disabled':''}>${t('Consultar Drops','View Drops')}</button>${spawnDropExplanation(state,target,state.loading||options.disabled,options.language)}</div>`:''}<div class="world-cards">`;
     for(const row of group.locations){const d=draft(state,row.id,{x1:row.x1,y1:row.y1,x2:row.x2,y2:row.y2,quantity:row.quantity,seconds:row.respawnSeconds});html+=`<article class="world-card"><h3>${esc(locationSummary(row))}</h3><p>${t('Dirección','Direction')} ${esc(row.direction)} · Spawn ${esc(row.id.slice(0,8))}</p><form data-world-form="spawn" data-id="${row.id}"><div class="option-fields">${['x1','y1','x2','y2'].map(k=>`<label>${k.toUpperCase()}${input(k,d[k],0,255)}</label>`).join('')}</div><label>${t('Cantidad','Quantity')}${input('quantity',d.quantity,0,32767)}</label>${renderSpawnTerrainLauncher(options.language,blocked||!activeMap(state))}<button class="button" ${blocked?'disabled':''}>${t('Revisar ubicación','Review location')}</button></form>${row.monsterNumber!==null?`<form data-world-form="respawn" data-id="${row.id}" data-monster="${row.monsterNumber}"><label>${t('Reaparición compartida (segundos)','Shared respawn time (seconds)')}${input('seconds',d.seconds,0,604800,'any')}</label><p>${t('Afecta todas las apariciones de','Applies to every Spawn of')} ${esc(worldText(row.monster))}, ${t('incluso en otros mapas.','including on other maps.')}</p><button class="button" ${blocked?'disabled':''}>${t('Revisar intervalo compartido','Review shared interval')}</button></form>`:''}${activeMap(state)&&spawnRemovable(row)?`<form data-world-form="spawn-remove" data-id="${esc(row.id)}"><button class="button" ${blocked?'disabled':''}>${t('Revisar retirada del Spawn','Review Spawn removal')}</button></form>`:''}</article>`;}
     html+='</div></details>';
    }
    html+='</div></section>';
   }
   html+=pageButtons(state,t);
 }
 if(!rows.length&&state.section!=='rates'){
  const query=esc(state.query), filtered=state.query||state.section==='drops'&&state.dropSource!=='all';
  html+=`<p class="empty-state">${state.query?t(`No hay resultados para «${query}».`,`No results for “${query}”.`):filtered?t('No hay resultados con estos filtros.','No results match these filters.'):t('No hay entradas en esta página.','There are no entries on this page.')}</p>`;
 }
 return html+'</section>';
}
const WORLD_PAGE_LIMIT=WORLD_PAGE_SIZE;
export function mountWorldPanel({root,api,onPreview,onInvalidate=()=>{},onError=()=>{},getState,disabled=()=>false,readOnly=()=>false,onChange=()=>{},locationSearch=globalThis.location?.search??'',windowObject=globalThis.window}){
 const state=getState?.()??createWorldState();let disposed=false;
 const language=()=>studioLanguage(root.ownerDocument);
 let suggestion=null,locationError=null,consumeLocation=false;try{suggestion=worldLocationSuggestion(locationSearch);}catch(error){locationError=error;}
 let locationHintPresent=!!suggestion||!!locationError;
 const dismissLocationSuggestion=()=>{suggestion=null;locationError=null;if(locationHintPresent)consumeLocation=true;};
 const consumeSuggestion=()=>{if(!consumeLocation)return;if(windowObject?.history?.replaceState&&windowObject.location?.href){const url=new URL(windowObject.location.href);for(const key of ['configurationId','mapDefinitionId','mapScope','section'])url.searchParams.delete(key);windowObject.history.replaceState(windowObject.history.state,'',url.pathname+url.search+url.hash);}consumeLocation=false;locationHintPresent=false;};
 const searchRequests={items:0,monsters:0,'drop-monsters':0,kundun:0};
 const boxTickets=new Map();
 const saveAuthored=(kind,values)=>{
  state.authoredDrafts??={};
  state.authoredDrafts[worldAuthoringKey(state,kind)]={...authoredDraft(state,kind),...values};
 };
 let focusedControl=null;
 const draw=()=>{
  if(disposed)return;
  const doc=root.ownerDocument,active=doc?.activeElement;
  if(active&&root.contains?.(active))focusedControl=active.dataset?.worldFocus??null;
  else if(active&&active!==doc?.body)focusedControl=null;
  const expanded=[...(root.querySelectorAll?.('details[open][data-world-details]')??[])].map(node=>node.dataset.worldDetails);
  root.innerHTML=renderWorldPanel(state,{disabled:disabled(),readOnly:readOnly(),hostname:globalThis.location?.hostname,language:language()});
  for(const node of root.querySelectorAll?.('details[data-world-details]')??[])node.open=expanded.includes(node.dataset.worldDetails);
  if(focusedControl&&!state.loading){
   const controls=[...(root.querySelectorAll?.('[data-world-focus]')??[])];
   const previous=focusedControl,find=key=>controls.find(node=>node.dataset.worldFocus===key&&!node.matches(':disabled'));
   const fallback={previous:'next',next:'previous','clear-search':'search'};
   (find(previous)||find(fallback[previous]))?.focus({preventScroll:true});
   focusedControl=null;
  }
  onChange(state);
 };
 function updateDraftNote(){
  const message=root.querySelector?.('[data-world-draft-count]');
  if(!message)return;
  const count=draftCount(state),t=(es,en)=>language()==='en'?en:es;
  const label=draftMessage(count,t);
  message.parentElement.hidden=!count;
  if(message.textContent!==label)message.textContent=label;
 }
 const onLanguage=()=>draw();
 const invalidate=()=>onInvalidate();
 const current=request=>!disposed&&state.request===request;
 async function reload(body){
  if(disposed)return null;
  if(body?.action==='worldBoxRewards'){
   state.section='boxes';state.boxKind=body.boxKind;
   const key=boxRuleKey(body,body.groupId);
   if(state.boxCatalogs)delete state.boxCatalogs[key];
   if(state.boxDrafts)delete state.boxDrafts[key];
  }
  if(body?.action==='worldDropConditions'){state.section='drops';state.mapDefinitionId=body.mapDefinitionId;state.mapScope='map';}
  if(body?.action==='worldWarp'){
   state.section='warps';state.mapDefinitionId=body.mapDefinitionId;state.mapScope='map';clearWorldSearch(state);
   const key=JSON.stringify([body.configurationId,'warps',body.mapDefinitionId,null,body.warpId]);
   delete state.drafts[key];
   delete state.draftBases[key];
   state.savedDraftRecords=state.savedDraftRecords?.filter(record=>record.key!==key);
  }
  if(disposed)return null;if(body?.action==='worldKundun'){state.section='kundun';state.kundunVariant=body.variant;if(state.kundunDrafts)delete state.kundunDrafts[kundunDraftKey(state)];}if(body){const authoredSection=worldAuthoringSection(body.action);if(authoredSection){state.section=authoredSection;clearWorldSearch(state);const kind={worldSpawnCreate:'spawn-create',worldGateCreate:'gate-create',worldDropCreate:'drop-create'}[body.action];if(kind&&state.authoredDrafts)delete state.authoredDrafts[JSON.stringify([body.configurationId,body.mapDefinitionId,kind])];}else if(body.action==='worldSpawn'||body.action==='worldRespawn')state.section='spawns';else if(body.action==='worldDrop')state.section='drops';else if(body.action==='worldRate')state.section='rates';else if(body.action.startsWith('worldShop')){state.section='shops';state.npcNumber=body.npcNumber;}if(body.mapDefinitionId){state.mapDefinitionId=body.mapDefinitionId;state.mapScope='map';}if(body.mapNumber!==undefined)state.mapNumber=body.mapNumber;}
  invalidate();const request=++state.request;state.loading=true;state.error=null;state.dropExplanation=null;state.dropConditionEditor=null;state.dropImpact=null;state.sharedDropEditor=null;draw();
  try{
   const access=await api('world/access');if(!current(request))return null;
   if(state.access&&state.access.configurationId!==access.configurationId||state.navigationConfigurationId&&state.navigationConfigurationId!==access.configurationId){state.mapDefinitionId=null;state.mapNumber=null;state.mapScope='choose';state.maps=null;state.npcNumber=null;state.drafts={};state.draftBases={};state.authoredDrafts={};state.itemChoices=null;state.monsterChoices=null;state.dropMonsterChoices=null;state.kundunChoices=null;state.kundunDrafts={};state.boxCatalogs={};state.boxDrafts={};state.savedDraftRecords=[];state.data=null;}
   state.navigationConfigurationId=access.configurationId;
   state.access=access;
   if(locationError){const error=locationError;locationError=null;throw error;}
   if(suggestion){if(suggestion.configurationId!==access.configurationId){suggestion=null;throw new Error('El enlace pertenece a otra configuración. Elige un mapa de la configuración actual.');}state.section='shops';}
   if(worldSectionUsesMap(state.section)){
    const maps=await readMapCatalog(api,access.configurationId,()=>current(request));if(!current(request))return null;state.maps=maps;
    if(suggestion){const next=suggestion;suggestion=null;if(next.mapDefinitionId&&!maps.items.some(map=>map.id===next.mapDefinitionId))throw new Error('El mapa del enlace ya no pertenece a esta configuración. Elige otro mapa.');state.mapDefinitionId=next.mapDefinitionId;state.mapScope=next.mapScope;state.mapNumber=null;state.npcNumber=null;clearWorldSearch(state);state.data=null;consumeLocation=true;}
    if(state.mapDefinitionId&&!maps.items.some(map=>map.id===state.mapDefinitionId)){state.mapDefinitionId=null;state.mapNumber=null;state.mapScope='choose';state.data=null;throw new Error('El mapa seleccionado ya no pertenece a esta configuración. Elige otro mapa.');}
    if(state.mapScope==='choose'||requiresMap(state.section)&&!state.mapDefinitionId){state.data=null;consumeSuggestion();return null;}
    if(state.mapDefinitionId)state.mapNumber=maps.items.find(map=>map.id===state.mapDefinitionId).number;
   }
   state.boxKind??='luck';
   const path=state.section==='boxes'?'boxes/rewards?'+new URLSearchParams({configurationId:access.configurationId,boxKind:state.boxKind}):state.section+'?'+worldPageQuery(state);
   const data=await api('world/'+path);if(!current(request))return null;
   if(data.configurationId!==access.configurationId)throw new Error('La configuración cambió durante la consulta. Actualiza Mundo.');
   const status=worldReadStatus(data,state);if(!status.ready)throw new Error(status.message);state.data=data;reconcileWorldDrafts(state);restoreWorldDrafts(state);consumeSuggestion();return data;
  }catch(error){if(current(request)){state.error=error.message;state.data=null;onError(error);}return null;}
  finally{if(current(request)){state.loading=false;draw();}}
 }
 const currentBoxRule=groupId=>state.section==='boxes'&&!state.loading&&worldReadStatus(state.data,state).ready
  ?state.data.rules.find(row=>row.id===groupId&&row.editBlock===null):null;
 function updateBoxDraft(key,value){
  state.boxDrafts??={};
  state.boxDrafts[key]={...state.boxDrafts[key],...value};
 }
 async function searchBox(groupId,query){
  if(readOnly()||!currentBoxRule(groupId))return;
  const data=state.data,key=boxRuleKey(data,groupId),request=state.request;
  const scope={configurationId:data.configurationId,boxId:data.boxId,boxKind:data.boxKind,groupId,offset:0,limit:25};
  query=String(query).slice(0,60);updateBoxDraft(key,{query});
  const ticket=(boxTickets.get(key)??0)+1;boxTickets.set(key,ticket);
  const active=()=>current(request)&&boxTickets.get(key)===ticket&&state.data===data&&!!currentBoxRule(groupId);
  try{
   const catalog=boxCatalog(await api('world/boxes/catalog?'+new URLSearchParams({...scope,q:query})),scope);
   if(!active())return;
   state.boxCatalogs??={};state.boxCatalogs[key]=catalog;
   if(!catalog.items.some(item=>item.id===state.boxDrafts[key]?.addItemId))updateBoxDraft(key,{addItemId:''});
   invalidate();draw();root.querySelector?.(`[data-box-search="${groupId}"] input`)?.focus({preventScroll:true});
  }catch(error){if(active())onError(error);}
 }
 async function searchCatalog(kind,query,focusSelector){
  if(disposed)return null;if(kind==='maps'){state.mapQuery=String(query).slice(0,60);draw();return state.maps;}
  const fields={items:['itemQuery','itemChoices'],monsters:['monsterQuery','monsterChoices'],'drop-monsters':['dropMonsterQuery','dropMonsterChoices']};
  if(!Object.hasOwn(fields,kind)||!mapGuid(state.data?.configurationId)||kind!=='items'&&(state.loading||!worldReadStatus(state.data,state).ready))return null;
  const mapMonsterSearch=kind==='drop-monsters';
  if(mapMonsterSearch&&(state.section!=='drops'||!activeMap(state))||kind==='monsters'&&(state.section!=='spawns'||!activeMap(state)))return null;
  const [field,destination]=fields[kind];
  query=String(query).slice(0,60);state[field]=query;
  const ticket=++searchRequests[kind],request=state.request,section=state.section,configurationId=state.data.configurationId,mapDefinitionId=state.mapDefinitionId;
  const valid=()=>current(request)&&searchRequests[kind]===ticket&&state.section===section&&state[field]===query&&state.data?.configurationId===configurationId&&(kind==='items'||state.mapDefinitionId===mapDefinitionId);
  try{
   const params=new URLSearchParams({limit:String(WORLD_PAGE_SIZE),configurationId,q:query});
   if(mapMonsterSearch)params.set('mapDefinitionId',mapDefinitionId);else params.set('kind',kind);
   const result=await api((mapMonsterSearch?'world/spawns?':'world/catalog?')+params);
   if(!valid())return null;
   if(result.configurationId!==configurationId||!worldReadStatus(result,mapMonsterSearch?{...state,section:'spawns'}:undefined).ready)throw new Error('El catálogo no corresponde a la configuración o mapa consultado.');
   state[destination]=mapMonsterSearch?{...result,items:worldSpawnSections(result.items).flatMap(section=>section.groups).map(worldDropExplainTarget).filter(Boolean)}:result;
   draw();
   if(focusSelector)root.querySelector?.(`${focusSelector} input`)?.focus({preventScroll:true});
   return state[destination];
  }catch(error){if(valid())onError(error);return null;}
 }
 async function chooseMap(value){const selected=state.maps?.items.find(row=>row.id===value);if(value&&value!=='registry'&&!selected)throw new Error('Elige un mapa de la lista actual.');if(value==='registry'&&requiresMap(state.section))throw new Error('Elige un mapa específico para esta sección.');dismissLocationSuggestion();invalidate();state.mapDefinitionId=selected?.id??null;state.mapNumber=selected?.number??null;state.mapScope=selected?'map':value==='registry'?'registry':'choose';state.npcNumber=null;clearWorldSearch(state);state.data=null;await reload();}
 async function explainDrops(targetId,offset=0){
  if(disposed||state.loading||state.section!=='spawns'||!worldReadStatus(state.data,state).ready)return;
  const group=worldSpawnSections(state.data.items).flatMap(section=>section.groups).find(group=>group.key===targetId);
  const target=group&&worldDropExplainTarget(group);
  if(!target||!Number.isInteger(offset)||offset<0||offset>100000)throw new Error('Selecciona un Monster del mapa actual.');
  const read={target,offset,loading:true,error:null,data:null},request=state.request;
   const explanationButton=`[data-world-explain="${target.id}"]`;
   const restoreFocus=()=>root.querySelector?.(explanationButton)?.focus({preventScroll:true});
   const active=root.ownerDocument?.activeElement,retainFocus=active&&root.contains?.(active);
   state.dropExplanation=read;draw();
   if(retainFocus)restoreFocus();
  try{
   const params=new URLSearchParams({configurationId:state.access.configurationId,mapDefinitionId:state.mapDefinitionId,monsterNumber:String(target.number),offset:String(offset),limit:String(WORLD_PAGE_SIZE)});
   const data=await api('world/drops/explain?'+params);
   if(!current(request)||state.dropExplanation!==read)return;
   const status=worldDropExplainStatus(data,state,target,offset);if(!status.ready)throw new Error(status.message);
   read.data=data;
  }catch(error){if(current(request)&&state.dropExplanation===read)read.error=error.message;}
   finally{if(current(request)&&state.dropExplanation===read){
    const focused=root.ownerDocument?.activeElement?.matches?.(explanationButton);
    read.loading=false;draw();
    if(focused)restoreFocus();
   }}
 }
 const stop=e=>e.stopPropagation();
 const usable=()=>!readOnly()&&!state.loading&&!!activeMap(state)&&worldReadStatus(state.data,state).ready;
 const focusImpact=(control,groupId)=>root.querySelector?.('[data-drop-impact-'+control+'="'+groupId+'"]')?.focus({preventScroll:true});
 async function openDropImpact(groupId,offset=0,previous=null){
  if(state.section!=='drops'||state.loading||!worldReadStatus(state.data,state).ready
   ||!state.data.items.some(row=>row.id===groupId&&canInspectDrop(row)))return;
  const scope={configurationId:state.access.configurationId,groupId,offset,limit:WORLD_PAGE_SIZE};
  const editor={scope,data:null,error:null},request=state.request;
  const isCurrent=()=>current(request)&&state.dropImpact===editor;
  if(!previous||state.sharedDropEditor?.scope.groupId!==groupId)state.sharedDropEditor=null;
  state.dropImpact=editor;
  draw();focusImpact('close',groupId);
  try{
   const params=new URLSearchParams({...scope,offset:String(offset),limit:String(scope.limit)});
   const data=verifyDropImpact(await api('world/drops/impact?'+params),scope);
   if(!isCurrent())return;
   if(previous&&previous.revision!==data.revision){editor.error='changed';state.sharedDropEditor=null;invalidate();}
   else editor.data=data;
  }catch{
   if(isCurrent())editor.error='unavailable';
  }
  if(isCurrent()){
   const retainFocus=root.ownerDocument?.activeElement?.dataset?.dropImpactClose===groupId;
   draw();
   if(retainFocus)focusImpact('close',groupId);
  }
 }
 async function impactClick(control){
  const {dropImpactOpen,dropImpactClose,dropImpactPrevious,dropImpactNext}=control.dataset;
  if(dropImpactOpen){await openDropImpact(dropImpactOpen);return;}
  if(dropImpactClose){
   state.dropImpact=null;state.sharedDropEditor=null;draw();focusImpact('open',dropImpactClose);return;
  }
  const currentPage=state.dropImpact?.data,id=dropImpactPrevious??dropImpactNext;
  if(!currentPage||currentPage.groupId!==id)return;
  const offset=currentPage.offset+(dropImpactPrevious?-currentPage.limit:currentPage.limit);
  if(offset>=0&&offset<currentPage.total)await openDropImpact(id,offset,currentPage);
 }
 async function sharedDropClick(control){
  const groupId=control.dataset.sharedDropOpen??control.dataset.sharedDropClose;
  if(state.section!=='drops'||readOnly()||!mapGuid(groupId))return;
  if(control.dataset.sharedDropClose){
   invalidate();state.sharedDropEditor=null;draw();
   root.querySelector?.('[data-shared-drop-open="'+groupId+'"]')?.focus({preventScroll:true});
   return;
  }
  const {data,scope}=state.dropImpact??{};
  const monsterDefinitionId=monsterDropOwner(data),consumer=consumerDropOwner(data);
  if(!data||scope.groupId!==groupId||data.counts.maps<2&&!monsterDefinitionId&&!consumer||scope.configurationId!==state.access?.configurationId)return;
  const target={configurationId:scope.configurationId,groupId,...(monsterDefinitionId?{monsterDefinitionId}:{})};
  const editor={scope:target,draft:{},data:null,error:false};
  const request=state.request;
  const keepCurrent=()=>current(request)&&state.sharedDropEditor===editor&&state.dropImpact?.data?.revision===data.revision;
  invalidate();state.sharedDropEditor=editor;draw();
  try{
   const route=consumer?'world/drops/consumer-chance?':monsterDefinitionId?'world/drops/monster-level?':'world/drops/shared-conditions?';
   const result=await api(route+new URLSearchParams(target));
   if(!keepCurrent())return;
   editor.data=(consumer?verifyConsumerDropChanceRead:monsterDefinitionId?verifyMonsterDropLevelRead:verifySharedDropRead)(result,{...target,...consumer,impactRevision:data.revision});
  }catch{if(keepCurrent())editor.error=true;}
  if(keepCurrent()){
   draw();
   root.querySelector?.(editor.data?.state?'[data-shared-drop-field]':'[data-shared-drop-close]')?.focus({preventScroll:true});
  }
 }
 async function openDropConditions(groupId){
  if(state.section!=='drops'||!usable()||!mapGuid(groupId)||!state.data.items.some(row=>row.id===groupId&&row.capabilities?.canReadConditions===true))return;
  const target={configurationId:state.data.configurationId,mapDefinitionId:state.mapDefinitionId,groupId};
  const editor={target,draft:{},data:null,failed:false},request=state.request;
  const isCurrent=()=>current(request)&&state.dropConditionEditor===editor;
  invalidate();state.dropConditionEditor=editor;draw();
  try{const data=await api('world/drops/conditions?'+new URLSearchParams(target));if(!isCurrent())return;editor.data=verifyDropConditionsRead(data,target);}
  catch{if(isCurrent())editor.failed=true;}
  if(isCurrent()){
   draw();
   root.querySelector?.(editor.data?'[data-drop-condition-field]':'[data-drop-conditions-close]')?.focus({preventScroll:true});
  }
 }
 const conditionClick=async control=>{
  if(control.dataset.dropConditionsOpen){await openDropConditions(control.dataset.dropConditionsOpen);return;}
  const groupId=control.dataset.dropConditionsClose;
  invalidate();state.dropConditionEditor=null;draw();
  if(mapGuid(groupId))root.querySelector?.('[data-drop-conditions-open="'+groupId+'"]')?.focus({preventScroll:true});
 };
 function editDropItems(node){
  if(state.section!=='drops'||!usable())return;
  const form=node.closest('[data-world-form="drop-create"]');
  if(!form)return;
  const draft=authoredDraft(state,'drop-create'),items=draft.items??[];
  if(node.dataset.worldRemoveDropItem)saveAuthored('drop-create',{items:items.filter(item=>item.id!==node.dataset.worldRemoveDropItem)});
  else{
   const candidate=form.elements?.namedItem('itemCandidate')?.value;
   const row=dropItems(state).find(item=>item.id===candidate);
   if(!row||!draft.monsterDefinitionId&&row.dropsFromMonsters===false||items.length>=25||items.some(item=>item.id===row.id))throw new Error('Elige un Item disponible para este destino.');
   saveAuthored('drop-create',{items:[...items,{id:row.id,name:worldText(row.name),dropsFromMonsters:row.dropsFromMonsters??null}]});
  }
  invalidate();draw();root.querySelector?.('[data-world-form="drop-create"] select[name="itemCandidate"]')?.focus({preventScroll:true});
 }
 const formNumber=(fields,key,min,max,whole=true)=>{
  const raw=fields[key],value=Number(raw);
  if(typeof raw!=='string'||!raw.trim()||!Number.isFinite(value)||whole&&!Number.isInteger(value)||value<min||value>max)throw new Error('Revisa el valor de '+key+'.');
  return value;
 };
 const formBounds=(fields,prefix='')=>{
  const rect=Object.fromEntries(['x1','y1','x2','y2'].map(key=>[key,formNumber(fields,prefix+key,0,255)]));
  if(rect.x1>rect.x2||rect.y1>rect.y2)throw new Error('Las coordenadas finales deben ser iguales o mayores que las iniciales.');
  return rect;
 };
 function authoredRequest(kind,form,fields){
  const actions={'spawn-create':'worldSpawnCreate','spawn-remove':'worldSpawnRemove','gate-create':'worldGateCreate','gate-remove':'worldGateRemove','drop-create':'worldDropCreate'};
  if(!Object.hasOwn(actions,kind))return null;
  const action=actions[kind];
  if(!usable()||state.section!==worldAuthoringSection(action))throw new Error('Consulta un mapa activo antes de preparar el cambio.');
  const mapDefinitionId=state.mapDefinitionId,remove=kind.endsWith('-remove'),values={mapDefinitionId};
  const row=remove?state.data.items.find(item=>item.id===form.dataset.id):null;
  if(remove&&(!row||row.canRemove!==true))throw new Error('La selección actual no admite esta retirada.');
  if(kind==='spawn-create'){
   const monster=monsterRows(state).find(item=>item.id===fields.monsterDefinitionId);
   if(!monster)throw new Error('Busca y elige una entidad de la configuración actual.');
   const coords=formBounds(fields),quantity=formNumber(fields,'quantity',1,100);
   if(['PassiveNpc','Guard'].includes(monster.objectKind)&&(quantity!==1||coords.x1!==coords.x2||coords.y1!==coords.y2))throw new Error('Usa cantidad 1 y un solo punto para un NPC o Guard.');
   Object.assign(values,{spawnId:crypto.randomUUID(),monsterDefinitionId:monster.id,...coords,quantity});
  }else if(kind==='spawn-remove')Object.assign(values,{spawnId:row.id});
  else if(kind==='gate-create'){
   const targetMap=knownMaps(state).find(map=>map.id===fields.targetMapDefinitionId&&map.isActive===true);
   if(!targetMap)throw new Error('Elige un mapa de destino activo.');
   Object.assign(values,{targetMapDefinitionId:targetMap.id,enterGateId:crypto.randomUUID(),exitGateId:crypto.randomUUID(),number:formNumber(fields,'number',1,32767),levelRequirement:formNumber(fields,'levelRequirement',0,32767),source:formBounds(fields,'source_'),target:formBounds(fields,'target_')});
  }else if(kind==='gate-remove'){
   if(!mapGuid(row.exitGateId)||!mapGuid(row.targetMapDefinitionId)||row.mapDefinitionId!==mapDefinitionId)throw new Error('La lectura no confirma ambos Gates del par.');
   Object.assign(values,{targetMapDefinitionId:row.targetMapDefinitionId,enterGateId:row.id,exitGateId:row.exitGateId});
  }else{
   const description=String(fields.description??'').trim(),chance=formNumber(fields,'chance',0,100,false)/100;
   const monster=fields.monsterDefinitionId?mapDropMonsters(state).find(item=>item.id===fields.monsterDefinitionId):null;
   const selected=authoredDraft(state,kind).items??[];
   if(fields.monsterDefinitionId&&!monster)throw new Error('Busca y elige un Monster del mapa actual.');
   if(!validWorldDropDescription(description))throw new Error('Usa un nombre de 1 a 100 caracteres sin barras verticales.');
   if(chance<=0||selected.length<1||selected.length>25)throw new Error('Indica una probabilidad mayor que 0 y elige entre 1 y 25 Items.');
   if(!monster&&selected.some(item=>item.dropsFromMonsters===false))throw new Error('Retira los Items que no pueden caer de Monsters o elige un Monster como destino.');
   Object.assign(values,{groupId:crypto.randomUUID(),description,chance,itemIds:selected.map(item=>item.id)});
   if(monster)values.monsterDefinitionId=monster.id;
  }
  return worldRequest(state,action,values);
 }
 let terrainPicker=null;
 function showSpawnTerrain(opener){
  const map=activeMap(state);
  const form=opener.closest('[data-world-form]');
  if(disabled()||!root.ownerDocument?.body||state.section!=='spawns'||!map||!form||!usable()||terrainPicker?.dialog.open)return;
  const kind=form.dataset.worldForm,creating=kind==='spawn-create';
  if(!creating&&kind!=='spawn')return;
  const row=creating?null:state.data.items.find(item=>item.id===form.dataset.id);
  if(!creating&&!row)return;
  const currentEntity=creating?authoredDraft(state,kind).monster:row;
  const pointOnly=creating&&!!currentEntity?.objectKind&&currentEntity.objectKind!=='Monster';
  const names=['x1','y1','x2','y2'];
  const initial=Object.fromEntries(names.map(name=>[name,form.elements.namedItem(name).valueAsNumber]));
  const scope={configurationId:state.data.configurationId,mapDefinitionId:map.id,catalogFingerprint:state.maps.catalogFingerprint};
  const request=state.request;
  terrainPicker=openSpawnTerrain({document:root.ownerDocument,api,scope,rows:state.data.items,initial,pointOnly,language:language(),opener,
   onAdopt(area){
    if(disposed||disabled()||state.request!==request||state.section!=='spawns'||state.mapDefinitionId!==scope.mapDefinitionId||!usable())return;
    if(creating)saveAuthored(kind,Object.fromEntries(names.map(name=>[name,String(area[name])])));
    else{
     const key=worldDraftKey(state,row.id);
     state.draftBases??={};
     state.draftBases[key]??=JSON.stringify(worldDraftBase(state,row.id));
     state.drafts[key]={...state.drafts[key],...area};
    }
    invalidate();draw();
    const selector=creating?'[data-world-form="spawn-create"]':`[data-world-form="spawn"][data-id="${row.id}"]`;
    root.querySelector?.(selector+' [data-world-spawn-terrain]')?.focus({preventScroll:true});
   },
  });
 }
 // Let the shell enforce its review and failed-persistence navigation guards.
 const click=async e=>{if(e.target.closest('a[data-navigation]')?.tagName==='A')return;stop(e);
  const terrain=e.target.closest('[data-world-spawn-terrain]');
  if(terrain?.hasAttribute?.('data-world-spawn-terrain')){try{showSpawnTerrain(terrain);}catch(error){onError(error);}return;}
  const schedule=e.target.closest('[data-event-schedule]');
  if(schedule?.dataset?.eventSchedule){
   if(!disabled()&&!readOnly()&&!state.loading&&state.section==='events'&&worldReadStatus(state.data,state).ready){
    await openEventSchedule({api,configurationId:state.data.configurationId,eventType:schedule.dataset.eventSchedule,language:language(),document:root.ownerDocument,
     onSaved:async result=>{if(!disposed){state.eventScheduleNotice={runtimeVerified:result.runtimeVerified};await reload();}},
     onError});
   }
   return;
  }
  const rewardBox=e.target.closest('[data-reward-box-kind]')?.dataset?.rewardBoxKind;
  if(state.section==='boxes'&&validBoxKind(rewardBox)){
   if(disabled()||rewardBox===state.boxKind)return;
   state.boxKind=rewardBox;state.data=null;
   await reload();root.querySelector?.('[data-reward-box-kind="'+rewardBox+'"]')?.focus({preventScroll:true});return;
  }
  const node=e.target.closest('[data-world-section],[data-world-action],[data-world-npc],[data-world-explain],[data-world-add-drop-item],[data-world-remove-drop-item],[data-kundun-variant],[data-drop-conditions-open],[data-drop-conditions-close],[data-drop-impact-open],[data-drop-impact-close],[data-drop-impact-previous],[data-drop-impact-next],[data-shared-drop-open],[data-shared-drop-close]');if(!node||disabled())return;try{if(node.dataset.sharedDropOpen||node.dataset.sharedDropClose){await sharedDropClick(node);return;}if(node.dataset.dropImpactOpen||node.dataset.dropImpactClose||node.dataset.dropImpactPrevious||node.dataset.dropImpactNext){await impactClick(node);return;}if(node.dataset.dropConditionsOpen||node.dataset.dropConditionsClose){await conditionClick(node);return;}if(node.dataset.kundunVariant){const variant=Number(node.dataset.kundunVariant);if(!Number.isInteger(variant)||variant<1||variant>5)throw new Error('Elige una variante de +1 a +5.');state.kundunVariant=variant;state.data=null;await reload();root.querySelector?.('[data-kundun-variant='+variant+']')?.focus({preventScroll:true});return;}if(Object.hasOwn(node.dataset,'worldAddDropItem')||Object.hasOwn(node.dataset,'worldRemoveDropItem')){editDropItems(node);}else if(node.dataset.worldExplain){await explainDrops(node.dataset.worldExplain);}else if(node.dataset.worldSection){dismissLocationSuggestion();invalidate();state.section=node.dataset.worldSection;if(requiresMap(state.section)&&!state.mapDefinitionId)state.mapScope='choose';state.npcNumber=null;clearWorldSearch(state);state.data=null;await reload();}else if(node.dataset.worldNpc){invalidate();state.npcNumber=Number(node.dataset.worldNpc);clearWorldSearch(state);state.data=null;await reload();}else{const action=node.dataset.worldAction;if(action==='discard'){discardWorldDrafts(state);if(state.authoredDrafts&&authoredForm[state.section])delete state.authoredDrafts[worldAuthoringKey(state,authoredForm[state.section])];invalidate();draw();return;}if(action==='clear-search'&&!state.loading){clearWorldSearch(state);await reload();return;}if(action==='refresh')await reload();if(action==='explain-previous'||action==='explain-next'){const read=state.dropExplanation;if(read?.data)await explainDrops(read.target.id,read.offset+(action==='explain-next'?WORLD_PAGE_SIZE:-WORLD_PAGE_SIZE));}if(action==='previous'||action==='next'){state.offset=Math.max(0,state.offset+(action==='next'?WORLD_PAGE_LIMIT:-WORLD_PAGE_LIMIT));await reload();}if(action==='merchants'){state.npcNumber=null;clearWorldSearch(state);state.data=null;await reload();}}}catch(error){onError(error);}};
 const edit=async e=>{stop(e);if(disabled())return;if(e.type==='change'&&e.target.id==='world-map-select'){try{await chooseMap(String(e.target.value));}catch(error){onError(error);}return;}
  if(e.type==='change'&&e.target.id==='world-drop-source'){
   if(state.section==='drops'&&!state.loading&&state.dropSource!==e.target.value&&WORLD_DROP_SOURCES.includes(e.target.value)){
    invalidate();state.dropSource=e.target.value;state.offset=0;state.data=null;
    await reload();
   }
   return;
  }
  if(e.type==='change'&&e.target.id==='world-event-server'){
   const id=Number(e.target.value);
   if(state.section==='events'&&!state.loading&&state.data?.channels.some(row=>row.id===id)){
    state.eventServerId=id;state.data=null;await reload();
    root.querySelector?.('#world-event-server')?.focus({preventScroll:true});
   }
   return;
  }
  if(e.type==='change'&&e.target.id==='world-event-filter'){
   if(state.section==='events'&&!state.loading&&eventFilters.includes(e.target.value)){
    state.eventFilter=e.target.value;draw();
   }
   return;
  }
  const sharedCondition=e.target.closest('[data-shared-drop-field]');
  if(sharedCondition){
   const editor=state.sharedDropEditor,form=sharedCondition.closest('[data-world-form="shared-drop"],[data-world-form="event-reward-rolls"]');
   if(!readOnly()&&editor?.data?.state&&form?.dataset.id===editor.scope.groupId){
    editor.draft[sharedCondition.name]=sharedCondition.value;
    if(sharedCondition.name==='chanceMode')form.elements.namedItem('chance').disabled=sharedCondition.value==='legacy';
    invalidate();
   }
   return;
  }
  const condition=e.target.closest('[data-drop-condition-field]');
  const boxField=e.target.closest('[data-box-field]');
  if(boxField){
   const row=currentBoxRule(boxField.closest('[data-world-form]')?.dataset.id);
   if(!readOnly()&&row&&['addItemId','removeItemId'].includes(boxField.name)){
    updateBoxDraft(boxRuleKey(state.data,row.id),{[boxField.name]:boxField.value});invalidate();
   }
   return;
  }
  if(condition){
   const editor=state.dropConditionEditor;
   if(usable()&&editor?.data&&dropConditionKeys.includes(condition.name)){editor.draft[condition.name]=condition.value;invalidate();}
   return;
  }
  const reward=e.target.closest('[data-kundun-field]');
  if(reward){
   if(readOnly()||state.section!=='kundun'||!worldReadStatus(state.data,state).ready)return;
   const key=kundunDraftKey(state);state.kundunDrafts??={};const previous=state.kundunDrafts[key]??{};
   const candidate=state.kundunChoices?.items.find(item=>item.id===reward.value);
   state.kundunDrafts[key]={...previous,[reward.name]:reward.value,...(reward.name==='addItemId'?{addName:candidate?.name??(previous.addItemId===reward.value?previous.addName:'')}: {})};
   invalidate();return;
  }
  const authored=e.target.closest(`[${authoredField}]`),authoredForm=authored?.closest('[data-world-form]');
  if(authoredForm){
   if(!usable())return;
   const kind=authoredForm.dataset.worldForm,values={[authored.name]:authored.value};
   if(authored.name==='monsterDefinitionId'){
    const choices=kind==='spawn-create'?monsterRows(state):mapDropMonsters(state);
    values.monster=choices.find(row=>row.id===authored.value)??null;
   }
   saveAuthored(kind,values);invalidate();
   if(kind==='drop-create'&&authored.name==='monsterDefinitionId'&&e.type==='change'){draw();root.querySelector?.('[data-world-form="drop-create"] select[name="monsterDefinitionId"]')?.focus({preventScroll:true});}
   return;
  }
  if(e.target.id==='world-filter-query'){
   state.searchText=String(e.target.value).slice(0,60);
   return;
  }
  const field=e.target.closest('[data-world-field]'),form=field?.closest('[data-world-form]');
  if(!form)return;
  const kind=form.dataset.worldForm,key=form.dataset.priceId??form.dataset.id??form.dataset.key;
  const owner=worldDraftKey(state,key),values=state.drafts[owner]??{},base=worldDraftBase(state,key);
  const numeric=field.type==='number'&&kind!=='warp';
  const value=numeric&&!(kind==='rate'&&field.value==='')?Number(field.value):field.value;
  const savedRate=typeof base==='number'?base:base?.experienceRate??base?.value;
  if(kind==='rate'&&field.name==='value'&&Number.isFinite(savedRate)&&value===savedRate){
   delete state.drafts[owner];delete state.draftBases[owner];
   state.savedDraftRecords=state.savedDraftRecords?.filter(record=>record.key!==owner);
  }else{
   state.draftBases[owner]??=JSON.stringify(base);
   state.drafts[owner]={...values,[field.name]:value};
  }
  invalidate();updateDraftNote();onChange(state);
 };
 const submit=async e=>{stop(e);e.preventDefault();if(disabled())return;const form=e.target;if(!form.matches('form'))return;try{
  const fields=Object.fromEntries(new FormData(form)),kind=form.dataset.worldForm;
  if(form.matches('[data-world-event-level]')){
   if(state.section!=='events'||state.loading||!worldReadStatus(state.data,state).ready)return;
   if(e.submitter?.name==='action'&&e.submitter.value==='clear'){
    state.eventLevelFilter=null;draw();root.querySelector?.('[data-world-focus="event-level"]')?.focus();return;
   }
   const levelFilter=eventLevelFilter(fields.level,fields.range,fields.master==='on');
   if(!levelFilter)throw Error(language()==='en'?'Choose a valid Character Level and class range.':'Elige un Level de personaje y un rango válidos.');
   state.eventLevelFilter=levelFilter;state.eventFilter='games';draw();
   root.querySelector?.('#world-event-level-result')?.focus({preventScroll:true});return;
  }
  if(form.matches('[data-world-search]')){
   if(state.loading||!state.access||(worldSectionUsesMap(state.section)&&(!state.maps||state.mapScope==='choose')))return;
   state.query=String(fields.query??'').trim().slice(0,60);state.searchText=null;state.offset=0;await reload();return;
  }
  if(form.matches('[data-world-map]')){await chooseMap(String(fields.mapDefinitionId??''));return;}
  if(form.matches('[data-world-map-search]')){state.mapQuery=String(fields.mapQuery??'').slice(0,60);draw();return;}
  if(form.matches('[data-world-item-search]')){await searchCatalog('items',fields.itemQuery??'','[data-world-item-search]');return;}
  if(form.dataset.boxSearch){await searchBox(form.dataset.boxSearch,fields.query??'');return;}
  if(form.matches('[data-world-kundun-search]')){
   if(state.section!=='kundun'||!worldReadStatus(state.data,state).ready)return;
   const request=state.request,variant=state.kundunVariant,configurationId=state.data.configurationId,ticket=++searchRequests.kundun;
   state.kundunQuery=String(fields.kundunQuery??'').slice(0,60);
   const catalog=await api('world/kundun/catalog?'+new URLSearchParams({configurationId,q:state.kundunQuery,limit:'25'}));
   if(!current(request)||searchRequests.kundun!==ticket||state.kundunVariant!==variant)return;
   if(catalog?.configurationId!==configurationId||catalog.offset!==0||catalog.limit!==25||!Array.isArray(catalog.items)||catalog.items.length!==Math.min(catalog.total,25)||catalog.items.some(item=>!mapGuid(item?.id)||item.canAddAsExcellent!==true||typeof item.name!=='string')||new Set(catalog.items.map(item=>item.id)).size!==catalog.items.length)throw new Error('El catálogo de recompensas no pertenece a la configuración elegida.');
   state.kundunChoices=catalog;draw();root.querySelector?.('[data-world-kundun-search] input')?.focus({preventScroll:true});return;
  }
  if(form.dataset.worldAuthoringSearch){const catalog=form.dataset.worldAuthoringSearch;await searchCatalog(catalog,fields.itemQuery??fields.monsterQuery??fields.dropMonsterQuery??'',`[data-world-authoring-search="${catalog}"]`);return;}
  if(readOnly())throw new Error('Los cambios están bloqueados en esta vista. Consulta el estado pendiente o actualiza antes de preparar otra revisión.');
  if(kind==='box-rewards'){
   const row=currentBoxRule(form.dataset.id);
   if(!row)throw Error('Vuelve a consultar la lista de premios de esta caja.');
   const values=boxRewardRequest(state.data,row,state.boxCatalogs?.[boxRuleKey(state.data,row.id)],fields);
   await onPreview(worldRequest(state,'worldBoxRewards',values));return;
  }
  const authored=authoredRequest(kind,form,fields);if(authored){await onPreview(authored);return;}
  if(kind==='event-reward-rolls'){
   const values=eventRewardRollsRequest(state.sharedDropEditor,form.dataset.id,fields,language());
   await onPreview(worldRequest(state,eventRewardRollsAction,values));return;
  }
  if(kind==='shared-drop'){
   const editor=state.sharedDropEditor;
   if(editor?.data?.action===consumerDropChanceAction){
    await onPreview(worldRequest(state,consumerDropChanceAction,consumerDropChanceRequest(editor,form.dataset.id,fields,language())));return;
   }
   const direct=editor?.data?.action===monsterDropLevelAction;
   const values=direct?monsterDropLevelRequest(editor,form.dataset.id,fields):sharedDropRequest(editor,form.dataset.id,fields,language());
   await onPreview(worldRequest(state,direct?monsterDropLevelAction:sharedDropAction,values));return;
  }
  if(kind==='drop-conditions'){
   if(!usable())return;
   const values=dropConditionsRequest(state.dropConditionEditor,form.dataset.id,fields,language());
   await onPreview(worldRequest(state,'worldDropConditions',values));return;
  }
  if(kind==='warp'){
   if(state.section!=='warps'||!usable())return;
   const row=state.data.items.find(candidate=>candidate.id===form.dataset.id);
   await onPreview(worldRequest(state,'worldWarp',warpRequest(state.data,row,fields)));return;
  }
  let action,values;
  if(kind==='kundun'){
   const row=state.data?.rules?.find(rule=>rule.id===form.dataset.id),saved=state.kundunDrafts?.[kundunDraftKey(state)];
   if(state.section!=='kundun'||row?.editBlock!==null||!saved)throw new Error('Elige una recompensa de esta caja para revisar.');
   const addItemId=fields.addItemId||null,removeItemId=fields.removeItemId||null;
   if(!addItemId&&!removeItemId||addItemId&&(!mapGuid(addItemId)||saved.addItemId!==addItemId)||removeItemId&&(!mapGuid(removeItemId)||!row.items.some(item=>item.id===removeItemId)))throw new Error('Elige una recompensa válida para agregar o retirar.');
   action='worldKundun';values={boxId:state.data.boxId,variant:state.kundunVariant,groupId:row.id,addItemId,removeItemId};
  }
  if(kind==='rate'){action='worldRate';values={rate:form.dataset.rate,serverId:form.dataset.server===''?null:Number(form.dataset.server),value:Number(fields.value)};}
  if(kind==='drop'){const row=state.data?.items.find(item=>item.id===form.dataset.id),caps=row?.capabilities;if(caps?.canEditChance!==true||fields.addItemId&&caps.canAddItem!==true||fields.removeItemId&&caps.canRemoveItem!==true)throw new Error('Este grupo no permite el cambio seleccionado. Actualiza sus capacidades.');action='worldDrop';values={groupId:form.dataset.id,chance:Number(fields.chance)/100,addItemId:fields.addItemId||null,removeItemId:fields.removeItemId||null};}
  if(kind==='spawn'){action='worldSpawn';values={spawnId:form.dataset.id,mapDefinitionId:state.mapDefinitionId,mapNumber:state.mapNumber,...Object.fromEntries(['x1','y1','x2','y2','quantity'].map(k=>[k,Number(fields[k])]))};}
  if(kind==='respawn'){action='worldRespawn';values={monsterNumber:Number(form.dataset.monster),seconds:Number(fields.seconds)};}
  if(kind==='shop'){action='worldShop';values={npcNumber:state.npcNumber,itemId:form.dataset.id,level:Number(fields.level),quantity:fields.quantity===undefined?null:Number(fields.quantity)};}
  if(kind==='price'){action='worldShopPrice';values={npcNumber:state.npcNumber,itemId:form.dataset.id,priceId:form.dataset.priceId,price:Number(fields.price)};}
  if(action){const body=worldRequest(state,action,values);await onPreview(body);}
 }catch(error){onError(error);}};
 root.addEventListener('click',click);root.addEventListener('input',edit);root.addEventListener('change',edit);root.addEventListener('submit',submit);root.addEventListener('dragstart',stop);root.ownerDocument?.addEventListener?.(STUDIO_LANGUAGE_EVENT,onLanguage);draw();
 return {state,reload,searchCatalog,render:draw,dispose(){disposed=true;terrainPicker?.close();state.request++;root.removeEventListener('click',click);root.removeEventListener('input',edit);root.removeEventListener('change',edit);root.removeEventListener('submit',submit);root.removeEventListener('dragstart',stop);root.ownerDocument?.removeEventListener?.(STUDIO_LANGUAGE_EVENT,onLanguage);},getDraft:()=>structuredClone(state.drafts)};
}
