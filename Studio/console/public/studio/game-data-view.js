// Renders the game data editors. Pure functions: the app wires events and requests.
import {monsterFields,monsterStatFields,gameRuleFields,duelFields,gameDataDiff,gameDataTitles,gameDataWarningLines,keptMonsterFields,keptRuleFields} from './game-data-model.js';

export const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const neutral=value=>typeof value==='string'?value.split('||')[0]:typeof value?.valueInNeutralLanguage==='string'?value.valueInNeutralLanguage:typeof value?.value==='string'?value.value.split('||')[0]:'';
const directions=[['Sin dirección','Undefined'],['Oeste','West'],['Suroeste','South-west'],['Sur','South'],['Sureste','South-east'],['Este','East'],['Noreste','North-east'],['Norte','North'],['Noroeste','North-west']];
export const gameDataTabs=[['monsters',['Monsters','Monsters']],['warps',['Warps','Warps']],['gates',['Gates','Gates']],['drops',['Grupos de Drop','Drop groups']]];

// keep: an unchanged value is sent as null (keep the saved value), so a saved value outside the bounds can stay.
const number=(name,value,min,max,{step='1',nullable=false,label,disabled=false,keep=false}={})=>
 `<label>${esc(label)}<input type="number" name="${name}" data-gd-type="${nullable?'nullable-number':step==='1'?'integer':'number'}" ${keep?`data-gd-keep="${esc(value)}"`:''} value="${value===null||value===undefined?'':esc(value)}" min="${keep?Math.min(min,Number(value)||0):min}" max="${keep?Math.max(max,Number(value)||0):max}" step="${step}" ${nullable?'':'required'} ${disabled?'disabled':''}></label>`;
const checkbox=(name,value,label,disabled)=>`<label class="gd-check"><input type="checkbox" name="${name}" data-gd-type="boolean" ${value?'checked':''} ${disabled?'disabled':''}>${esc(label)}</label>`;
const mapName=(t,map)=>(neutral(map?.name)||'#'+map?.number)+(map?.discriminator>0?' · '+t('variante','variant')+' '+map.discriminator:'')+(map?.isActive===false?' · '+t('inactivo','inactive'):'');
export const mapOptions=(maps,selected,t)=>`<option value="">${t('Elige un mapa…','Choose a map…')}</option>`+(maps??[]).map(map=>`<option value="${esc(map.id)}" ${map.id===selected?'selected':''}>${esc(map.number)} · ${esc(mapName(t,map))}</option>`).join('');
const bounds=b=>b?esc(`(${b.x1}, ${b.y1})–(${b.x2}, ${b.y2})`):'—';
const pager=(data,kind,t)=>!data||data.total<=data.limit&&data.offset===0?'':`<div class="gd-pager"><button type="button" class="button" data-gd-page="${kind}" data-gd-offset="${Math.max(0,data.offset-data.limit)}" ${data.offset===0?'disabled':''}>${t('← Anterior','← Previous')}</button><span>${data.items.length?data.offset+1:0}–${data.offset+data.items.length} ${t('de','of')} ${data.total}</span><button type="button" class="button" data-gd-page="${kind}" data-gd-offset="${data.offset+data.limit}" ${data.offset+data.items.length>=data.total?'disabled':''}>${t('Siguiente →','Next →')}</button></div>`;
const search=(kind,query,t,placeholder)=>`<form class="gd-search" data-gd-search="${kind}"><label>${esc(placeholder)}<input type="search" name="q" maxlength="60" value="${esc(query)}"></label><button class="button">${t('Buscar','Search')}</button></form>`;

export function renderReview(review,t){
 if(!review)return '';
 const {preview,applying,result,error}=review;
 const rows=gameDataDiff(preview.before,preview.after);
 const summary=preview.before===null?t('Se creará con estos valores.','It will be created with these values.'):preview.after===null?t('Se eliminará.','It will be removed.'):'';
 const list=rows.length?`<table class="gd-diff"><thead><tr><th>${t('Campo','Field')}</th><th>${t('Antes','Before')}</th><th>${t('Después','After')}</th></tr></thead><tbody>${rows.map(([key,a,b])=>`<tr><th scope="row">${esc(key)}</th><td>${esc(JSON.stringify(a??null))}</td><td>${esc(JSON.stringify(b??null))}</td></tr>`).join('')}</tbody></table>`:'';
 const done=result?`<p class="gd-ok" role="status">${esc(result)}</p>`:'';
 const warnings=gameDataWarningLines(preview.warnings,t);
 const notes=warnings.length?`<ul class="home-alert gd-warnings" role="alert">${warnings.map(line=>`<li>${esc(line)}</li>`).join('')}</ul>`:'';
 return `<section class="home-panel gd-review" aria-labelledby="gd-review-title"><h2 id="gd-review-title">${t('Revisión','Review')} · ${esc(preview.title)}</h2>${summary?`<p>${summary}</p>`:''}${notes}${list}
  <p class="muted small">${t('El cambio queda auditado en OpenMU. Planifica un reinicio controlado del canal para que el juego cargue los valores guardados.','The change is audited in OpenMU. Plan a controlled channel restart so the game loads the saved values.')} · ${t('Vence','Expires')} ${esc(new Date(preview.expiresAt).toLocaleTimeString())}</p>
  ${error?`<p class="home-alert" role="alert">${esc(error)}</p>`:''}${done}
  ${result?`<button type="button" class="button" data-gd-review="close">${t('Cerrar','Close')}</button>`:`<div class="gd-actions"><button type="button" class="button primary" data-gd-review="apply" ${applying?'disabled':''}>${t('Aplicar cambio','Apply change')}</button><button type="button" class="button" data-gd-review="cancel" ${applying?'disabled':''}>${t('Cancelar','Cancel')}</button></div>`}</section>`;
}

export function renderMonsters(state,t){
 const list=state.monsters;
 const rows=(list?.items??[]).map(row=>`<tr><th scope="row">${esc(row.name||'#'+row.number)} <span class="muted">#${esc(row.number)}</span></th><td>${esc(row.objectKind)}</td><td>${esc(row.level??'—')}</td><td>${esc(row.spawnAreas)}</td><td><button type="button" class="button" data-gd-open="monster" data-gd-id="${esc(row.id)}">${t('Editar','Edit')}</button></td></tr>`).join('');
 const table=list?(rows?`<table class="gd-table"><thead><tr><th>${t('Nombre','Name')}</th><th>${t('Tipo','Type')}</th><th>Level</th><th>Spawns</th><th></th></tr></thead><tbody>${rows}</tbody></table>`:`<p class="empty-state">${t('Sin resultados.','No results.')}</p>`)+pager(list,'monsters',t):'';
 return `<section class="home-panel"><h2>${t('Monsters y NPCs','Monsters and NPCs')}</h2>${search('monsters',state.query.monsters,t,t('Nombre o número','Name or number'))}${table}</section>`+renderMonsterEditor(state,t);
}

export function renderMonsterEditor(state,t){
 const data=state.monster;if(!data)return '';
 const s=data.state,blocked=!!data.unavailableReason||state.busy;
 const host=state.hostname==='localhost'?'localhost':'127.0.0.1';
 const spawns=(data.spawns??[]).map(row=>`<li><a class="plain-link" href="/studio/world/?${new URLSearchParams({configurationId:data.configurationId,mapDefinitionId:row.mapDefinitionId,section:'spawns'})}">${esc(row.mapNumber)} · ${esc(row.mapName)}${row.discriminator>0?' · '+t('variante','variant')+' '+esc(row.discriminator):''}</a> · ${bounds(row)} · ${t('cantidad','quantity')} ${esc(row.quantity)}${row.trigger!=='Automatic'?' · '+esc(row.trigger):''}</li>`).join('');
 const fields=monsterFields.map(([key,min,max,label])=>number(key,s[key],min,max,{label:t(...label),disabled:blocked,keep:keptMonsterFields.includes(key)})).join('');
 const stats=monsterStatFields.map(([key,min,max,label])=>number(key,s.stats[key],min,max,{label:t(...label),nullable:true,step:'any',disabled:blocked})).join('');
 return `<section class="home-panel gd-editor" aria-labelledby="gd-monster-title"><h2 id="gd-monster-title">${esc(s.name)} <span class="muted">#${esc(s.number)} · ${esc(s.objectKind)}</span></h2>
  ${data.unavailableReason?`<p class="home-alert">${t('Este Monster solo se puede editar en OpenMU','This Monster can only be edited in OpenMU')}: ${esc(data.unavailableReason)}</p>`:''}
  <form data-gd-form="worldMonster"><fieldset ${blocked?'disabled':''}><legend>${t('Combate','Combat')}</legend><div class="gd-grid">${stats}</div>
  <p class="muted small">${t('La EXP que da un Monster se calcula con su Level; no hay otro campo de EXP. Un campo vacío significa que el valor no está guardado.','The EXP a Monster grants is calculated from its Level; there is no other EXP field. An empty field means the value is not saved.')}</p></fieldset>
  <fieldset ${blocked?'disabled':''}><legend>${t('Movimiento y Drops','Movement and Drops')}</legend><div class="gd-grid">${fields}</div>
  <p class="muted small">Respawn: ${esc(data.respawnSeconds)} s · ${t('se cambia en Mundo → Spawns.','change it in World → Spawns.')}</p></fieldset>
  <button class="button primary" ${blocked?'disabled':''}>${t('Revisar cambios','Review changes')}</button>
  <a class="plain-link" href="http://${host}:8090/edit-config/MUnique.OpenMU.DataModel.Configuration.MonsterDefinition/${esc(s.id)}" target="_blank" rel="noopener noreferrer">${t('Otros campos en OpenMU','Other fields in OpenMU')} ↗</a></form>
  <h3>${t('Dónde aparece','Where it spawns')} · ${esc(data.spawnsTotal)}</h3>${spawns?`<ul class="gd-list">${spawns}</ul>`:`<p class="muted">${t('Sin Spawns configurados.','No configured Spawns.')}</p>`}</section>`;
}

export function renderWarps(state,t){
 const list=state.warps;
 const rows=(list?.items??[]).map(row=>`<tr><td>${esc(row.index)}</td><th scope="row">${esc(row.name)}</th><td>${esc(row.zen)}</td><td>${esc(row.levelRequirement)}</td><td>${row.mapNumber===null?t('Sin destino','No destination'):esc(row.mapNumber)+' · '+esc(row.mapName)+' '+bounds(row.gate)}</td><td><button type="button" class="button" data-gd-open="warp" data-gd-id="${esc(row.id)}">${t('Editar','Edit')}</button></td></tr>`).join('');
 const table=list?(rows?`<table class="gd-table"><thead><tr><th>${t('Índice','Index')}</th><th>${t('Nombre','Name')}</th><th>Zen</th><th>Level</th><th>${t('Destino','Destination')}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`:`<p class="empty-state">${t('Sin Warps.','No Warps.')}</p>`)+pager(list,'warps',t):'';
 return `<section class="home-panel"><h2>Warps</h2><p class="muted small">${t('La ventana Move del cliente muestra su propia lista; un índice nuevo funciona con el comando /move y con clientes que lo conozcan.','The client Move window shows its own list; a new index works with the /move command and with clients that know it.')}</p>${search('warps',state.query.warps,t,t('Nombre o índice','Name or index'))}<button type="button" class="button" data-gd-new="warp">${t('Nuevo Warp','New Warp')}</button>${table}</section>`+renderWarpEditor(state,t);
}

function exitGatePicker(state,t,selectedGateId,prefix){
 const gates=state.exitGates?.[prefix];
 const options=(gates?.items??[]).map(gate=>`<option value="${esc(gate.id)}" ${gate.id===selectedGateId?'selected':''}>${bounds(gate)}${gate.isSpawnGate?' · '+t('punto de reaparición','respawn point'):''} · ${gate.usage.entrances.length} ${t('entradas','entrances')} · ${gate.usage.warps.length} Warps</option>`).join('');
 return `<label>${t('Mapa de destino','Destination map')}<select data-gd-exit-map="${prefix}">${mapOptions(state.maps,gates?.mapDefinitionId??state.exitMap?.[prefix]??'',t)}</select></label>
  <label>${t('Salida (área de llegada)','Exit (arrival area)')}<select name="${prefix==='warp'?'gateId':'targetGateId'}" data-gd-type="text" required><option value="">${t('Elige una salida…','Choose an exit…')}</option>${options}</select></label>
  ${gates&&!gates.staticTerrain?`<p class="home-alert">${t('Este mapa no tiene terreno estático; OpenMU rechazará el destino.','This map has no static terrain; OpenMU will refuse the destination.')}</p>`:''}`;
}

export function renderWarpEditor(state,t){
 const data=state.warp;if(!data)return '';
 const s=data.state??{index:data.nextIndex??0,name:'',zen:0,levelRequirement:0,gateId:''},creating=data.state===null;
 return `<section class="home-panel gd-editor"><h2>${creating?t('Nuevo Warp','New Warp'):'Warp · '+esc(s.name)}</h2>
  <form data-gd-form="worldWarpEntry" data-gd-mode="${creating?'create':'edit'}"><fieldset ${state.busy?'disabled':''}><div class="gd-grid">
  ${number('index',s.index,0,65535,{label:t('Índice','Index')})}
  <label>${t('Nombre (también para /move)','Name (also for /move)')}<input name="name" data-gd-type="text" maxlength="100" required value="${esc(s.name)}" ${data.canRename===false?'readonly':''}></label>
  ${number('zen',s.zen,0,data.maximumZen??2147483647,{label:'Zen'})}${number('levelRequirement',s.levelRequirement,0,data.maximumLevel??32767,{label:t('Level requerido','Required Level')})}</div>
  ${exitGatePicker(state,t,s.gateId,'warp')}</fieldset>
  <div class="gd-actions"><button class="button primary">${t('Revisar','Review')}</button>${creating?'':`<button type="button" class="button danger" data-gd-remove="worldWarpEntry">${t('Retirar Warp','Remove Warp')}</button>`}</div></form></section>`;
}

export function renderGates(state,t){
 const map=state.gateMap;
 const entries=(state.enterGates?.items??[]).map(gate=>`<tr><td>${esc(gate.number)}</td><td>${bounds(gate.source)}</td><td>${esc(gate.levelRequirement)}</td><td>${gate.target?bounds(gate.target):'—'}</td><td><button type="button" class="button" data-gd-open="enter-gate" data-gd-id="${esc(gate.id)}">${t('Cambiar destino','Change target')}</button></td></tr>`).join('');
 const exits=(state.exitGates?.list?.items??[]).map(gate=>`<tr><td>${bounds(gate)}</td><td>${esc(t(...directions[gate.direction]??directions[0]))}</td><td>${gate.usage.entrances.length}</td><td>${gate.usage.warps.map(w=>esc(w.name)).join(', ')||'—'}</td><td><button type="button" class="button" data-gd-open="exit-gate" data-gd-id="${esc(gate.id)}">${t('Mover salida','Move exit')}</button></td></tr>`).join('');
 return `<section class="home-panel"><h2>Gates</h2><label>${t('Mapa','Map')}<select data-gd-gate-map>${mapOptions(state.maps,map,t)}</select></label>
  ${map?`<h3>${t('Entradas de este mapa','Entrances on this map')}</h3>${entries?`<table class="gd-table"><thead><tr><th>${t('Número','Number')}</th><th>${t('Área de entrada','Entrance area')}</th><th>Level</th><th>${t('Llegada','Arrival')}</th><th></th></tr></thead><tbody>${entries}</tbody></table>`:`<p class="muted">${t('Sin entradas.','No entrances.')}</p>`}
  <h3>${t('Salidas de este mapa','Exits on this map')}</h3>${exits?`<table class="gd-table"><thead><tr><th>${t('Área','Area')}</th><th>${t('Dirección','Direction')}</th><th>${t('Entradas','Entrances')}</th><th>Warps</th><th></th></tr></thead><tbody>${exits}</tbody></table>`:`<p class="muted">${t('Sin salidas.','No exits.')}</p>`}
  <p class="muted small">${t('Para crear o retirar un par de Gates usa Mundo → Gates.','To create or remove a Gate pair use World → Gates.')}</p>`:''}</section>`+renderEnterGateEditor(state,t)+renderExitGateEditor(state,t);
}

export function renderEnterGateEditor(state,t){
 const data=state.enterGate;if(!data)return '';
 const s=data.state;
 return `<section class="home-panel gd-editor"><h2>${t('Entrada','Entrance')} ${esc(s.number)} · ${esc(s.mapName)}</h2>
  <p>${t('Llega ahora a','Currently arrives at')} ${s.targetMapNumber===null?'—':esc(s.targetMapNumber)+' · '+esc(s.targetMapName)+' '+bounds(s.target)}</p>
  <form data-gd-form="worldEnterGate"><fieldset ${state.busy?'disabled':''}>${number('levelRequirement',s.levelRequirement,0,data.maximumLevel,{label:t('Level requerido','Required Level')})}${exitGatePicker(state,t,s.targetGateId,'enter')}</fieldset>
  <button class="button primary">${t('Revisar','Review')}</button></form></section>`;
}

export function renderExitGateEditor(state,t){
 const data=state.exitGate;if(!data)return '';
 const s=data.state;
 const uses=[...s.usage.entrances.map(e=>t('Entrada','Entrance')+' '+e.number+' · '+e.mapName),...s.usage.warps.map(w=>'Warp '+w.name)];
 return `<section class="home-panel gd-editor"><h2>${t('Salida','Exit')} · ${esc(s.mapName)} ${bounds(s)}</h2>
  <p>${t('La usan','Used by')}: ${uses.length?esc(uses.join(', ')):'—'}${s.usage.events?' · '+esc(s.usage.events)+' '+t('eventos','events'):''}${s.usage.duel?' · '+t('duelos','duels'):''}</p>
  ${data.staticTerrain?'':`<p class="home-alert">${t('El mapa no tiene terreno estático; OpenMU no permite moverla desde Studio.','The map has no static terrain; OpenMU does not allow moving it from Studio.')}</p>`}
  <form data-gd-form="worldExitGate"><fieldset ${state.busy||!data.staticTerrain?'disabled':''}><div class="gd-grid">${['x1','y1','x2','y2'].map(key=>number(key,s[key],0,255,{label:key.toUpperCase()})).join('')}
  <label>${t('Dirección al llegar','Facing on arrival')}<select name="direction" data-gd-type="integer">${directions.map((d,i)=>`<option value="${i}" ${i===s.direction?'selected':''}>${esc(t(...d))}</option>`).join('')}</select></label></div>
  <p class="muted small">${t('OpenMU exige al menos una casilla transitable dentro del área.','OpenMU requires at least one walkable tile inside the area.')}</p></fieldset>
  <button class="button primary" ${!data.staticTerrain?'disabled':''}>${t('Revisar','Review')}</button></form></section>`;
}

export function renderDrops(state,t){
 const list=state.drops;
 const rows=(list?.items??[]).map(row=>`<tr><th scope="row">${esc(neutral(row.description)||row.id)}</th><td>${esc(row.itemType)}</td><td>${esc(Math.round(row.chance*1e6)/1e4)}%</td><td>${esc(row.sharedConsumerCount??0)}</td><td><button type="button" class="button" data-gd-open="drop-group" data-gd-id="${esc(row.id)}">${t('Usos y Items','Uses and Items')}</button></td></tr>`).join('');
 const table=list?(rows?`<table class="gd-table"><thead><tr><th>${t('Grupo','Group')}</th><th>${t('Tipo','Type')}</th><th>${t('Probabilidad','Chance')}</th><th>${t('Usos','Uses')}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`:`<p class="empty-state">${t('Sin resultados.','No results.')}</p>`)+pager(list,'drops',t):'';
 return `<section class="home-panel"><h2>${t('Grupos de Drop','Drop groups')}</h2>${search('drops',state.query.drops,t,t('Nombre, Item o uso','Name, Item or use'))}${table}</section>`+renderDropGroup(state,t)+renderItemDropLevel(state,t);
}

export function renderDropGroup(state,t){
 const data=state.dropGroup;if(!data)return '';
 if(data.state===null)return `<section class="home-panel"><p>${t('El grupo ya no existe.','The group no longer exists.')}</p></section>`;
 const s=data.state;
 const name=row=>row.kind==='map'?(state.mapNames?.[row.ownerId]??row.ownerId):row.kind==='monster'?(state.monsterNames?.[row.ownerId]??row.ownerId):row.ownerId;
 const consumers=s.consumers.map(row=>`<li>${esc(row.kind)} · ${esc(name(row))}${row.references>1?' ×'+row.references:''} ${['map','monster'].includes(row.kind)?`<button type="button" class="button" data-gd-unlink="${esc(row.kind)}" data-gd-owner="${esc(row.ownerId)}" ${state.busy?'disabled':''}>${t('Desvincular','Unlink')}</button>`:''}</li>`).join('');
 const other=s.otherUses.map(use=>`<li>${esc(use.kind)} · ${esc(use.name)}</li>`).join('');
 const canDelete=s.consumersTotal===0&&s.characterLinks===0&&s.otherUses.length===0;
 const items=(data.items??[]).map(item=>`<tr><th scope="row">${esc(item.name)}</th><td>${esc(item.dropLevel)}</td><td>${esc(item.maximumDropLevel??'—')}</td><td><button type="button" class="button" data-gd-open="item-drop-level" data-gd-id="${esc(item.id)}">${t('Rango de Level','Level range')}</button></td></tr>`).join('');
 return `<section class="home-panel gd-editor"><h2>${esc(s.description||s.id)}</h2>
  <h3>${t('Dónde se usa','Where it is used')}</h3>${consumers||other?`<ul class="gd-list">${consumers}${other}</ul>`:`<p class="muted">${t('Sin usos guardados.','No saved uses.')}</p>`}
  ${s.characterLinks?`<p class="muted small">${t('Personajes con este grupo','Characters with this group')}: ${esc(s.characterLinks)}</p>`:''}
  <p class="muted small">${t('Solo se puede eliminar un grupo sin mapas, Monsters, Quests, eventos, cajas ni personajes. Desvincular no borra el grupo.','Only a group without maps, Monsters, Quests, events, boxes or characters can be deleted. Unlinking does not delete the group.')}</p>
  <button type="button" class="button danger" data-gd-delete-group ${canDelete&&!state.busy?'':'disabled'}>${t('Eliminar grupo','Delete group')}</button>
  <h3>${t('Rango de Level de Drop de sus Items','Drop Level range of its Items')}</h3>
  <p class="muted small">${t('OpenMU guarda el rango en cada Item, no en el grupo: vale para todos los grupos de mapa y globales y para los Drops aleatorios. Los grupos propios de un Monster lo ignoran.','OpenMU stores the range on each Item, not on the group: it applies to every map and global group and to random drops. Groups owned by a Monster ignore it.')}</p>
  ${items?`<table class="gd-table"><thead><tr><th>Item</th><th>${t('Level mínimo del Monster','Minimum Monster Level')}</th><th>${t('Level máximo','Maximum Level')}</th><th></th></tr></thead><tbody>${items}</tbody></table>`:`<p class="muted">${t('El grupo no tiene Items explícitos.','The group has no explicit Items.')}</p>`}</section>`;
}

export function renderItemDropLevel(state,t){
 const data=state.itemDropLevel;if(!data)return '';
 const s=data.state;
 return `<section class="home-panel gd-editor"><h2>${esc(s.name)} · ${t('rango de Level de Drop','drop Level range')}</h2><p class="muted small">${t('Grupos con este Item','Groups with this Item')}: ${esc(s.groups)}</p>
  <form data-gd-form="worldItemDropLevel"><fieldset ${state.busy?'disabled':''}><div class="gd-grid">${number('dropLevel',s.dropLevel,0,255,{label:t('Level mínimo del Monster','Minimum Monster Level')})}${number('maximumDropLevel',s.maximumDropLevel,0,255,{label:t('Level máximo del Monster (vacío = sin límite)','Maximum Monster Level (empty = no limit)'),nullable:true})}</div></fieldset>
  <button class="button primary">${t('Revisar','Review')}</button></form></section>`;
}

/** Game rules editor, used by the Rules page. */
export function renderRulesEditor(data,t,busy){
 const s=data.state;
 const groups=[['progression',t('Progreso','Progression')],['accounts',t('Cuentas y Party','Accounts and Party')],['money','Zen'],['drops','Drops'],['pvp','PvP']];
 const field=([key,kind,min,max,label])=>kind==='boolean'?checkbox(key,s[key],t(...label),busy):number(key,s[key],min,key==='duelMinimumCharacterLevel'?s.maximumLevel:max,{label:t(...label)+(key==='infoRange'&&s.infoRange>max?t(' · guardado '+s.infoRange+': se conserva si no lo cambias; un valor nuevo va de '+min+' a '+max,' · saved '+s.infoRange+': kept unless you change it; a new value goes from '+min+' to '+max):''),disabled:busy,keep:keptRuleFields.includes(key)});
 const duel=s.duel?duelFields.map(([key,field,min,max,label])=>number(key,s.duel[field],min,key==='duelMinimumCharacterLevel'?s.maximumLevel:max,{label:t(...label),disabled:busy})).join(''):'';
 return `<form data-gd-form="worldGameRules" class="gd-rules">${groups.map(([group,title])=>`<fieldset ${busy?'disabled':''}><legend>${title}</legend><div class="gd-grid">${gameRuleFields.filter(row=>row[5]===group).map(field).join('')}${group==='pvp'?duel:''}</div></fieldset>`).join('')}
  <p class="muted small">${t('Personajes por cuenta y Party llegan a 5: es lo que muestra el cliente Season 6; el tamaño de Party se aplica tras reiniciar el servidor. Rates se editan en Mundo → Rates; el Reset, en Plugins. Las penalizaciones PK no son campos de la configuración de OpenMU.','Characters per account and Party go up to 5: that is what the Season 6 client shows; the Party size applies after a server restart. Rates are edited in World → Rates; Reset, in Plugins. PK penalties are not fields of the OpenMU configuration.')}</p>
  <button class="button primary" ${busy?'disabled':''}>${t('Revisar cambios','Review changes')}</button> <button type="button" class="button" data-rules-cancel>${t('Cancelar','Cancel')}</button></form>`;
}

/** Reads the values of an editor form into the exact typed object expected by OpenMU. */
export function readForm(form){
 const values={};
 for(const input of form.querySelectorAll('[name][data-gd-type]')){
  const type=input.dataset.gdType,raw=input.value;
  if(type==='boolean')values[input.name]=input.checked;
  else if(type==='integer')values[input.name]=raw===''?NaN:Number(raw);
  else if(type==='number')values[input.name]=raw===''?NaN:Number(raw);
  else if(type==='nullable-number')values[input.name]=raw===''?null:Number(raw);
  else values[input.name]=raw;
  // An unchanged kept field is sent as null: OpenMU keeps the saved value, even one above today's bound.
  if(input.dataset.gdKeep!==undefined&&raw===input.dataset.gdKeep)values[input.name]=null;
 }
 return values;
}
export const reviewTitle=(action,t)=>t(...gameDataTitles[action]);
