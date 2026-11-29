import {mapGuid,mapText} from './map-identity-model.js';

const kinds={
 Monster:['Monster','Monster'],
 PassiveNpc:['NPC pasivo','Passive NPC'],
 Guard:['Guard','Guard'],
 Trap:['Trampa','Trap'],
 Gate:['Gate','Gate'],
 Statue:['Estatua','Statue'],
 SoccerBall:['Balón','Soccer ball'],
 Destructible:['Objeto destructible','Destructible object'],
};
const integer=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const identity=value=>value&&mapGuid(value.id)&&typeof value.name==='string'&&integer(value.number,-32768,32767)&&typeof value.isActive==='boolean';
const unique=rows=>new Set(rows.map(row=>row.id.toLowerCase())).size===rows.length;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function verifyMonsterDirectory(data,{configurationId,offset,limit}){
 const validMap=map=>identity(map)&&integer(map.discriminator)&&integer(map.spawnAreas,1);
 const validMonster=row=>identity(row)&&Object.hasOwn(kinds,row.objectKind)
  &&(row.level===null||finite(row.level))
  &&(['Monster','Destructible'].includes(row.objectKind)?finite(row.respawnSeconds):row.respawnSeconds===null)
  &&integer(row.spawnAreas)&&integer(row.spawnMapsTotal,0,row.spawnAreas)
  &&Array.isArray(row.spawnMaps)&&row.spawnMaps.length===Math.min(100,row.spawnMapsTotal)
  &&row.spawnMaps.every(validMap)&&unique(row.spawnMaps)
  &&(row.spawnMapsTotal<=100?row.spawnMaps.reduce((sum,map)=>sum+map.spawnAreas,0)===row.spawnAreas:
    row.spawnMaps.reduce((sum,map)=>sum+map.spawnAreas,0)<row.spawnAreas);
 if(!mapGuid(configurationId)||data?.configurationId!==configurationId||data.catalogKind!=='monster-directory'
  ||!integer(offset,0,100000)||!integer(limit,1,100)||data.offset!==offset||data.limit!==limit
  ||!integer(data.total,0,100000)||!Array.isArray(data.items)||data.items.length!==Math.max(0,Math.min(limit,data.total-offset))
  ||!data.items.every(validMonster)||!unique(data.items)){
  throw Error('OpenMU no confirmó el catálogo de Monsters y NPCs. Actualiza Mundo.');
 }
 return data;
}

export function renderMonsterDirectory(data,{query,disabled,language,hostname}){
 const t=(es,en)=>language==='en'?en:es;
 const format=new Intl.NumberFormat(t('es-PE','en-US'));
 const identifier=new Intl.NumberFormat(t('es-PE','en-US'),{useGrouping:false});
 const host=hostname==='localhost'?'localhost':'127.0.0.1';
 const count=value=>format.format(value);
 const name=(row,label)=>esc(row.name.trim()||label);
 const mapName=map=>(mapText(map.name)||'#'+identifier.format(map.number))
  +(map.discriminator>0?' · '+t('variante','variant')+' '+identifier.format(map.discriminator):'')
  +(map.isActive?'':' · '+t('inactivo','inactive'));
 const pageButton=(action,label,blocked)=>`<button class="button" data-world-action="${action}" type="button" ${blocked?'disabled':''}>${label}</button>`;
 const search=`<form data-world-search class="world-search"><label>${t('Nombre o número','Name or number')}<input name="query" value="${esc(query)}" maxlength="60" type="search" ${disabled?'disabled':''}></label><button type="submit" class="button" ${disabled?'disabled':''}>${t('Buscar','Search')}</button></form>`;
 const header=`<h2>${t('Monsters y NPCs','Monsters and NPCs')}</h2>`;
 if(!data)return header+search;
 const rows=data.items.map(row=>{
  const kind=kinds[row.objectKind][language==='en'?1:0];
  const locations=row.spawnMaps.map(map=>`<li>${esc(mapName(map))} · ${count(map.spawnAreas)}</li>`).join('');
  const maps=row.spawnMapsTotal
   ?`<details data-world-details="monster-maps-${row.id}"><summary>${count(row.spawnMapsTotal)} ${t('mapas','maps')} · ${count(row.spawnAreas)} Spawns</summary><ul>${locations}</ul>${row.spawnMapsTotal>row.spawnMaps.length?`<p>${t('Se muestran los primeros 100 mapas.','Showing the first 100 maps.')}</p>`:''}</details>`
   :t('Sin Spawns con cantidad positiva','No Spawns with a positive quantity');
  const number=identifier.format(row.number);
  return `<tr><th scope="row">${name(row,kind)} <span class="muted">#${number}</span></th><td>${kind}</td><td>${row.isActive?t('Activo','Active'):t('Inactivo','Inactive')}</td><td>${row.level===null?'—':count(row.level)}</td><td>${row.respawnSeconds===null?'—':count(row.respawnSeconds)+' s'}</td><td>${maps}</td><td><a href="http://${host}:8090/edit-config/MUnique.OpenMU.DataModel.Configuration.MonsterDefinition/${row.id}" target="_blank" rel="noopener noreferrer" aria-label="${t('Abrir en OpenMU','Open in OpenMU')}: ${name(row,kind)} #${number}">OpenMU ↗</a></td></tr>`;
 }).join('');
 const headings=[t('Definición','Definition'),t('Tipo','Type'),t('Estado','Status'),'Level','Respawn',t('Ubicaciones configuradas','Configured locations'),t('Editor original','Original editor')];
 const table=rows?`<p class="option-help">${t('Las ubicaciones cuentan áreas de Spawn con cantidad positiva en la configuración guardada.','Locations count Spawn areas with a positive quantity in saved configuration.')}</p><div class="world-monster-table"><table><thead><tr>${headings.map(heading=>`<th scope="col">${heading}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
  :`<p class="empty-state">${t('No hay resultados para esta búsqueda.','No results match this search.')}</p>`;
 const from=data.items.length?data.offset+1:0;
 const to=data.items.length?data.offset+data.items.length:0;
 const pagination=`<div class="world-pagination">${pageButton('previous',t('← Anterior','← Previous'),disabled||data.offset===0)}<span>${count(from)}–${count(to)} ${t('de','of')} ${count(data.total)}</span>${pageButton('next',t('Siguiente →','Next →'),disabled||data.offset+data.items.length>=data.total)}</div>`;
 return header+search+table+(data.offset>0||data.total>data.limit?pagination:'');
}
