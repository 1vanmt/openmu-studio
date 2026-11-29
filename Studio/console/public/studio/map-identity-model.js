// Map numbers and names are labels. All selections use persisted map identities.
export const mapGuid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
export const mapFingerprint=value=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
export const mapText=value=>typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??value?.value??'';
export function mapLabel(row,language='es'){
 const discriminator=row?.discriminator??row?.mapDiscriminator;
 const variant=Number(discriminator)>0?(language==='en'?' · variant ':' · variante ')+discriminator:'';
 const inactive=(row?.isActive??row?.mapIsActive)===false?(language==='en'?' · inactive':' · inactivo'):'';
 return mapText(row?.name??row?.mapName)+variant+inactive;
}

// OpenMU's Season 6 initializer assigns these IDs via GameMapDefinition.SetGuid(number, discriminator).
// Dedicated map geography is independent of its current schedule or activation. Other GUIDs stay in World.
const defaultMapId=(number,variant=0)=>'00000300-'+number.toString(16).padStart(4,'0')+'-'+variant.toString(16).padStart(4,'0')+'-0000-000000000000';
const eventMapIds=new Set([
 ...[1,2,3,4].map(variant=>defaultMapId(9,variant)),  // Devil Square 1–4
 ...[5,6,7].map(variant=>defaultMapId(32,variant)),   // Devil Square 5–7
 ...[11,12,13,14,15,16,17,52].map(number=>defaultMapId(number)), // Blood Castle
 ...[18,19,20,21,22,23,53].map(number=>defaultMapId(number)),    // Chaos Castle
 defaultMapId(39), // Kanturu Event, separate from the Kanturu world maps
 ...[45,46,47,48,49,50].map(number=>defaultMapId(number)),       // Illusion Temple
 ...[65,66,67,68].map(number=>defaultMapId(number)),             // Doppelgaenger
 ...[69,70,71,72].map(number=>defaultMapId(number)),             // Fortress of Imperial Guardian
]);

const optionText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Complete native choices: saved text searches never hide maps or merge their identities. */
export function mapSelectOptions(catalog,{
 selectedId=null,allValue=null,language='es',
 allLabel=language==='en'?'All maps':'Todos los mapas',
 chooseLabel=language==='en'?'Select a map…':'Elegir mapa…',
 includeChoose=true,
}={}){
 const option=(value,label)=>`<option value="${optionText(value)}" ${value===(selectedId??'')?'selected':''}>${optionText(label)}</option>`;
 const world=[],events=[];
 for(const row of catalog?.items??[]){
  const choices=typeof row.id==='string'&&eventMapIds.has(row.id.toLowerCase())?events:world;
  choices.push(option(row.id,mapLabel(row,language)));
 }
 const group=(label,choices)=>choices.length?`<optgroup label="${label}">${choices.join('')}</optgroup>`:'';
 return (includeChoose?option('',chooseLabel):'')+(allValue?option(allValue,allLabel):'')
  +group(language==='en'?'World maps':'Mapas del mundo',world)
  +group(language==='en'?'Event maps':'Mapas de eventos',events);
}
export function mapCatalogPageStatus(page,configurationId,offset=0,previous=null){
 return !!page&&mapGuid(configurationId)&&page.configurationId===configurationId&&page.identitySchemaVersion===1&&mapFingerprint(page.catalogFingerprint)&&(!previous||previous.catalogFingerprint===page.catalogFingerprint&&previous.total===page.total)&&(!Object.hasOwn(page,'truncated')||page.truncated===false)&&page.offset===offset&&page.limit===100&&Number.isInteger(page.total)&&page.total>=0&&page.total<=10000&&Array.isArray(page.items)&&page.items.length<=100&&page.offset+page.items.length<=page.total&&page.items.every(row=>mapGuid(row?.id)&&Number.isInteger(row.number)&&typeof row.discriminator==='number'&&Number.isInteger(row.discriminator)&&typeof row.isActive==='boolean'&&!!mapText(row.name))&&new Set(page.items.map(row=>row.id)).size===page.items.length;
}
export async function readMapCatalog(api,configurationId,isCurrent=()=>true){
 const items=[];let first=null;
 for(let offset=0;offset<10000;offset+=100){
  const page=await api('world/catalog?'+new URLSearchParams({kind:'maps',configurationId,offset:String(offset),limit:'100'}));
  if(!isCurrent())return null;
  if(!mapCatalogPageStatus(page,configurationId,offset,first))throw new Error('El catálogo de mapas cambió o no confirma sus identidades. Actualiza antes de elegir.');
  first??=page;items.push(...page.items);
  if(items.length===page.total){if(new Set(items.map(row=>row.id)).size!==items.length)throw new Error('El catálogo repite identidades de mapa. Actualiza.');return {...page,items,offset:0,truncated:false};}
  if(page.items.length!==100)throw new Error('Faltan páginas del catálogo de mapas.');
 }
 throw new Error('El catálogo de mapas excede el límite de consulta.');
}
export function mapScopeStatus(data,{configurationId,mapDefinitionId,catalogFingerprint}={}){
 const ready=!!data&&mapGuid(configurationId)&&mapGuid(mapDefinitionId)&&data.configurationId===configurationId&&data.mapDefinitionId===mapDefinitionId&&data.identitySchemaVersion===1&&data.identityResolution==='guid'&&mapFingerprint(data.catalogFingerprint)&&(!catalogFingerprint||data.catalogFingerprint===catalogFingerprint);
 return {ready,message:ready?'Mapa confirmado.':'La respuesta no confirma el mapa elegido. Actualiza; no se usará su número como reemplazo.'};
}
export function groupMapSpawns(rows){
 const groups=new Map();
 for(const row of rows){
  // Missing definition identity stays isolated instead of merging by label/number.
  const key=mapGuid(row.monsterDefinitionId)?row.monsterDefinitionId:'location:'+row.id;
  if(!groups.has(key))groups.set(key,{key,name:mapText(row.monster),number:row.monsterNumber,kind:row.objectKind,locations:[]});
  groups.get(key).locations.push(row);
 }
 return [...groups.values()];
}
// SpawnTrigger order is the persisted OpenMU enum in DataModel/Configuration/MonsterSpawnArea.cs.
const triggerNames=['Automatic','AutomaticDuringEvent','OnceAtEventStart','AutomaticDuringWave','OnceAtWaveStart','ManuallyForEvent','Wandering'];
const triggerLabels=['Automático','Durante un evento','Una vez al iniciar el evento','Durante una Wave','Una vez al iniciar la Wave','Controlado por el evento','Itinerante entre mapas'];
export function spawnTriggerLabel(value){const index=typeof value==='number'&&Number.isInteger(value)?value:triggerNames.indexOf(value);const original=typeof value==='number'||typeof value==='string'?String(value):'no indicado';return (triggerLabels[index]?triggerLabels[index]+' · ':'')+'Trigger '+original;}
export function locationSummary(location){return 'X '+location.x1+', Y '+location.y1+(location.x2!==location.x1||location.y2!==location.y1?' → X '+location.x2+', Y '+location.y2:'')+' · cantidad '+location.quantity+' · '+spawnTriggerLabel(location.spawnTrigger)+' · Wave '+location.waveNumber;}

