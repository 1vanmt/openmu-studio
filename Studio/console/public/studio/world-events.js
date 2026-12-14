import {editableEventSchedule,invasionEventNames,periodicEventNames} from './world-event-schedule.js';

const guid=value=>typeof value==='string'&&/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const id=value=>Number.isInteger(value)&&value>=0&&value<=255;
const utc=value=>typeof value==='string'&&/^\d{4}-\d\d-\d\dT.*(?:Z|\+00:00)$/.test(value)&&Number.isFinite(Date.parse(value));
const optionalTime=value=>value===null||utc(value);
const rows=(value,max)=>Array.isArray(value)&&value.length<=max;
const count=(value,visible)=>Number.isInteger(value)&&value>=visible.length;
const unique=(value,key)=>new Set(value.map(row=>row[key])).size===value.length;

export function verifyEventDirectory(data,{configurationId,serverId}){
 if(!guid(configurationId)||data?.configurationId!==configurationId||!id(serverId)||data.serverId!==serverId||!utc(data.observedAtUtc)
    ||(data.kanturuScheduleEditable!==undefined&&typeof data.kanturuScheduleEditable!=='boolean')
    ||!rows(data.editableInvasionSchedules,Object.keys(invasionEventNames).length)
    ||!data.editableInvasionSchedules.every(type=>typeof type==='string'&&Object.hasOwn(invasionEventNames,type))
    ||new Set(data.editableInvasionSchedules).size!==data.editableInvasionSchedules.length
    ||data.editablePeriodicSchedules!==undefined&&(!rows(data.editablePeriodicSchedules,Object.keys(periodicEventNames).length)
     ||!data.editablePeriodicSchedules.every(type=>typeof type==='string'&&Object.hasOwn(periodicEventNames,type))||new Set(data.editablePeriodicSchedules).size!==data.editablePeriodicSchedules.length)
    ||!rows(data.channels,256)||!data.channels.every(row=>id(row?.id)&&typeof row.state==='string')||!unique(data.channels,'id')
    ||!rows(data.miniGames,100)||!data.miniGames.every(event=>typeof event?.type==='string'&&rows(event.tiers,100)&&count(event.tierCount,event.tiers)
        &&event.tiers.every(tier=>guid(tier?.id)&&id(tier.level)&&typeof tier.active==='boolean'&&rows(tier.rewards,100)&&count(tier.rewardCount,tier.rewards)
            &&tier.rewards.every(reward=>typeof reward?.type==='string'&&(reward.itemGroup===null||typeof reward.itemGroup==='string')&&Number.isInteger(reward.amount)))
        &&unique(event.tiers,'id')&&(event.runtime===null||typeof event.runtime?.enabled==='boolean'
            &&typeof event.runtime.active==='boolean'&&optionalTime(event.runtime.nextStartUtc)
            &&(event.runtime.towerOpenUntilUtc===undefined||optionalTime(event.runtime.towerOpenUntilUtc))))||!unique(data.miniGames,'type')){
  throw new Error('OpenMU no confirmó la configuración y el canal de Eventos.');
 }
 if(data.runtime===null){
  if(data.invasions!==null||data.castleSiege!==null||data.miniGames.some(event=>event.runtime!==null))throw new Error('OpenMU devolvió un estado sin identificar su canal activo.');
 }else if(!guid(data.runtime?.instanceId)||typeof data.runtime.timeZone!=='string'||!data.channels.some(row=>row.id===serverId&&row.state==='Started')
    ||!rows(data.invasions,100)||!data.invasions.every(event=>typeof event?.type==='string'&&(event.enabled===null||typeof event.enabled==='boolean')&&optionalTime(event.nextStartUtc))
    ||!unique(data.invasions,'type')||typeof data.castleSiege?.status!=='string'||!optionalTime(data.castleSiege.stateEndTimeUtc)){
  throw new Error('El canal activo o su calendario cambió. Actualiza Eventos.');
 }
 return data;
}

const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const names={
 BloodCastle:'Blood Castle',DevilSquare:'Devil Square',ChaosCastle:'Chaos Castle',IllusionTemple:'Illusion Temple',
 ImperialGuardian:'Imperial Guardian',Doppelganger:'Doppelganger',...invasionEventNames,...periodicEventNames,
};
const gameName=event=>Object.hasOwn(names,event.type)?names[event.type]:
 typeof event.name==='string'&&event.name?event.name:event.type;
const link=(base,path,label)=>'<a href="'+base+path+'" target="_blank" rel="noopener">'+label+'</a>';
const formatTime=(value,formatter)=>'<time datetime="'+esc(value)+'">'+esc(formatter.format(new Date(value)))+'</time>';
export const eventFilters=Object.freeze(['all','games','invasions','periodic','siege']);

export function eventLevelFilter(level, range, master) {
 if(typeof level!=='string'||!/^[1-9]\d{0,9}$/.test(level)
  ||Number(level)>2147483647||!['standard','special'].includes(range)||typeof master!=='boolean')return null;
 return {level:Number(level),range,master};
}

export function matchesEventTier(tier, filter) {
 const [minimum,maximum]=filter.range==='special'
  ?[tier.minimumSpecialLevel,tier.maximumSpecialLevel]:[tier.minimumLevel,tier.maximumLevel];
 return tier.active===true&&typeof tier.master==='boolean'&&(!tier.master||filter.master)
  &&Number.isInteger(minimum)&&Number.isInteger(maximum)&&minimum<=filter.level&&filter.level<=maximum;
}

function renderLevelFilter(levelFilter, counts, partial, disabled, t) {
 const flag=disabled?' disabled':'';
 const level=levelFilter?.level??'';
 const result=levelFilter===null?'':counts.tiers===0
  ?t('Ningún tramo coincide en la consulta de este canal.','No matching tiers in this channel snapshot.')
  :counts.tiers+' '+(counts.tiers===1?t('tramo','matching tier'):t('tramos','matching tiers'))
   +' '+t('en','across')+' '+counts.events+' '+(counts.events===1?t('minijuego.','mini-game.'):t('minijuegos.','mini-games.'));
 return '<form class="world-event-level" data-world-event-level aria-labelledby="world-event-level-title">'
  +'<div class="world-event-level-copy"><h3 id="world-event-level-title">'+t('Buscar por Level','Find by Level')+'</h3><p>'
  +t('Consulta tramos habilitados de minijuegos. Ticket, Zen, cupo y horario se revisan aparte.',
    'Find enabled mini-game tiers. Check the Ticket, Zen, capacity and schedule separately.')+'</p></div>'
  +'<label>'+t('Level del personaje','Character Level')
  +'<input name="level" type="number" inputmode="numeric" min="1" max="2147483647" step="1" value="'+esc(level)+'" required data-world-focus="event-level"'+flag+'></label>'
  +'<label>'+t('Rango de la clase','Class level range')+'<select name="range" data-world-focus="event-range"'+flag+'>'
  +'<option value="standard">'+t('Estándar','Standard')+'</option><option value="special"'+(levelFilter?.range==='special'?' selected':'')+'>'
  +t('Especial (por ejemplo, MG / DL)','Special (for example, MG / DL)')+'</option></select></label>'
  +'<label class="world-event-level-master"><input name="master" type="checkbox" data-world-focus="event-master"'
  +(levelFilter?.master?' checked':'')+flag+'>'+t('Clase Master','Master class')+'</label>'
  +'<button type="submit" class="button" data-world-focus="event-level-apply"'+flag+'>'+t('Buscar tramos','Find tiers')+'</button>'
  +(levelFilter?'<button type="submit" class="button" name="action" value="clear" formnovalidate data-world-focus="event-level-clear"'+flag+'>'+t('Limpiar','Clear')+'</button>':'')
  +'<p class="world-event-level-result" id="world-event-level-result" role="status" tabindex="-1">'+esc(result)
  +(levelFilter&&partial?' '+t('La consulta incluye hasta 100 tramos por minijuego. Puede haber otros.',
    'The snapshot includes up to 100 tiers per mini-game. More may exist.'):'')+'</p></form>';
}

function renderTier(tier,host,t){
 const range=(min,max)=>[min,max].map(esc).join('–');
 const requirements=[
  [t('Mapa','Map'),tier.map?esc(tier.map.name)+' · #'+esc(tier.map.number):'—'],
  [t('Nivel normal','Standard level'),range(tier.minimumLevel,tier.maximumLevel)],
  [t('Nivel MG / DL','MG / DL level'),range(tier.minimumSpecialLevel,tier.maximumSpecialLevel)],
  [t('Requiere Master','Requires Master'),tier.master?t('Sí','Yes'):t('No','No')],
  [t('Cupo','Capacity'),esc(tier.maximumPlayers)],
  [t('Entrada','Entry'),tier.ticket?esc(tier.ticket.name)+' +'+esc(tier.ticket.level):'—'],
  ['Zen',esc(tier.zen)],
 ];
 const rows=tier.rewards.map(reward=>'<li>'+esc(reward.type)+(reward.itemGroup?' · '+esc(reward.itemGroup):'')+' · '+esc(reward.amount)
  +(reward.rank==null?'':' · '+t('puesto','rank')+' '+esc(reward.rank))
  +(reward.requirements&&reward.requirements!=='None'?' · '+esc(reward.requirements):'')
  +(reward.requiredKill?' · '+t('derrotar a','defeat')+' '+esc(reward.requiredKill):'')+'</li>').join('');
 return '<details class="world-event-tier" data-world-details="event-tier-'+tier.id+'"><summary>'+t('Nivel','Tier')+' '+tier.level+' · '+(tier.active?t('Habilitado','Enabled'):t('Deshabilitado','Disabled'))+'</summary>'
  +'<dl>'+requirements.map(([name,value])=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>').join('')+'</dl>'
  +'<p>'+t('Recompensas guardadas','Saved rewards')+' · '+tier.rewardCount+'</p>'+(rows?'<ul>'+rows+'</ul>':'')
  +(tier.rewardCount>tier.rewards.length?'<p>'+t('Se muestran las primeras 100 recompensas.','Showing the first 100 rewards.')+'</p>':'')
  +link(host,'edit-config/MUnique.OpenMU.DataModel.Configuration.MiniGameDefinition/'+tier.id,t('Abrir configuración del nivel','Open tier configuration'))+'</details>';
}

function scheduleStatus(runtime,formatter,t){
 if(runtime===null)return {rank:2,label:t('Sin programador periódico visible','No periodic scheduler found')};
 if(!runtime)return {rank:2,label:t('Estado no disponible','State unavailable')};
 if(runtime.active)return {rank:0,label:t('En curso','Running')};
 if(runtime.enabled===false)return {rank:3,label:t('Excluido del canal','Excluded from this channel')};
 if(runtime.enabled===null)return {rank:2,label:t('Estado no disponible','State unavailable')};
 if(runtime.nextStartUtc)return {rank:1,label:t('Próximo inicio programado','Next scheduled start'),date:runtime.nextStartUtc,time:formatTime(runtime.nextStartUtc,formatter)};
 return {rank:2,label:t('Sin próximo inicio informado','No upcoming start reported')};
}

export function renderEventDirectory(data,{language,hostname,disabled=false,readOnly=false,filter='all',levelFilter=null}={}){
 const t=(es,en)=>language==='en'?en:es;
 const host='http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':8090/';
 if(!data)return '<div class="empty-state">'+t('Consulta los próximos eventos del canal y los requisitos de cada nivel.','Check the channel event schedule and each tier’s requirements.')+'</div>';
 const formatter=new Intl.DateTimeFormat(language==='en'?'en-US':'es-PE',
  {day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
 const channelStates={Started:t('En línea','Online'),Stopped:t('Detenido','Stopped'),Starting:t('Iniciando','Starting'),Stopping:t('Deteniendo','Stopping')};
 const choices=data.channels.map(row=>'<option value="'+row.id+'" '+(row.id===data.serverId?'selected':'')+'>'+t('Canal','Channel')+' '+row.id+' · '+(row.description?esc(row.description)+' · ':'')+esc(channelStates[row.state]||row.state)+'</option>').join('');
 const missed=data.channels.every(row=>row.id!==data.serverId);
 const categories={all:t('Todos los eventos','All events'),games:t('Minijuegos','Mini-games'),
  invasions:t('Invasiones','Invasions'),periodic:t('Happy Hour y mercaderes','Happy Hour and merchants'),siege:'Castle Siege'};
 const category=eventFilters.includes(filter)?filter:'all';
 const editableInvasions=new Set(data.editableInvasionSchedules);
 const games=data.miniGames.map(event=>({
  event,category:'games',editable:editableEventSchedule(event.type)&&(event.type!=='Kanturu'||data.kanturuScheduleEditable===true),
  status:scheduleStatus(data.runtime?event.runtime:undefined,formatter,t),
 }));
 const invasionRows=[...(data.invasions??[])];
 for(const type of editableInvasions){
  if(!invasionRows.some(event=>event.type===type))invasionRows.push({type});
 }
 const invasions=invasionRows.map(event=>({
  event,category:'invasions',editable:editableInvasions.has(event.type),
  status:scheduleStatus(typeof event.enabled==='undefined'?undefined:event,formatter,t),
 }));
 // Happy Hour and Wandering Merchant have no channel snapshot: only their saved timetable is offered.
 const periodic=(data.editablePeriodicSchedules??[]).map(type=>({event:{type},category:'periodic',editable:true,status:scheduleStatus(undefined,formatter,t)}));
 const agenda=[...games,...invasions,...periodic].sort((a,b)=>a.status.rank-b.status.rank
  ||(a.status.date&&b.status.date?Date.parse(a.status.date)-Date.parse(b.status.date):0)
  ||gameName(a.event).localeCompare(gameName(b.event),formatter.resolvedOptions().locale));
 const matching=new Map(levelFilter?games.map(({event})=>[event.type,event.tiers.filter(tier=>matchesEventTier(tier,levelFilter))]):[]);
 const partial=games.some(({event})=>event.tierCount>event.tiers.length);
 const counts={events:0,tiers:0};
 for(const rows of matching.values()){
  if(rows.length>0)counts.events++;
  counts.tiers+=rows.length;
 }
 const included=row=>(category==='all'||category===row.category)
  &&(row.category!=='games'||!levelFilter||matching.get(row.event.type).length>0);
 const visible=agenda.filter(included).length;
 const items=agenda.map(row=>{
  const {event,status}=row, title=esc(gameName(event));
  const edit=row.editable&&!readOnly?'<button class="button" type="button" data-event-schedule="'+esc(event.type)+'" data-world-focus="event-edit-'+esc(event.type)+'" aria-label="'+t('Editar horario de ','Edit schedule for ')+title+'" '+(disabled?'disabled':'')+'>'+t('Editar horario','Edit schedule')+'</button>':'';
  const tower=event.type==='Kanturu'&&event.runtime?.towerOpenUntilUtc
   ?'<p class="world-agenda-tower">'+t('Torre abierta hasta','Tower open until')+' · '+formatTime(event.runtime.towerOpenUntilUtc,formatter)+'</p>':'';
  const matched=row.category==='games'?matching.get(event.type):undefined;
  const shownTiers=matched??event.tiers;
  const tierCount=matched?.length??event.tierCount;
  const tiers=tierCount?'<details class="world-event-tiers" data-world-details="event-tiers-'+esc(event.type)+'"><summary data-world-focus="event-tiers-'+esc(event.type)+'">'
   +t('Ver requisitos y recompensas','View requirements and rewards')+' · '+tierCount+' '+(tierCount===1?t('nivel','tier'):t('niveles','tiers'))+'</summary>'
   +shownTiers.map(tier=>renderTier(tier,host,t)).join('')
   +(event.tierCount>event.tiers.length?'<p>'+t('Se muestran los primeros 100 niveles.','Showing the first 100 tiers.')+'</p>':'')+'</details>':'';
  return '<li class="world-agenda-row" data-event-category="'+row.category+'" data-event-type="'+esc(event.type)+'"'+(included(row)?'':' hidden')+'>'
   +'<div class="world-agenda-entry"><div><h3>'+title+'</h3><small>'+categories[row.category]+'</small></div>'
   +'<p class="world-agenda-status" data-event-rank="'+status.rank+'">'+(status.time?status.time+'<small>'+status.label+'</small>':status.label)+'</p>'
   +(edit?'<div class="world-agenda-actions">'+edit+'</div>':'')+'</div>'
   +(row.category==='periodic'?'<p class="option-help">'+(event.type==='HappyHourPlugIn'?t('El multiplicador de EXP y la duración se cambian en','The EXP multiplier and duration are changed in'):t('La duración de la visita se cambia en','The visit duration is changed in'))+' <a class="plain-link" href="/studio/plugins/">Plugins</a>.</p>':'')
   +(matched?.length?'<p class="world-event-match">'+t('Tramos compatibles por Level','Matching Level tiers')+' · '+matched.map(tier=>tier.level).join(', ')+'</p>':'')
   +tower+tiers+'</li>';
 }).join('');
 const siege=data.castleSiege;
 return '<section class="world-events" aria-labelledby="world-event-heading"><header class="world-event-heading"><h2 id="world-event-heading">'+t('Calendario del canal','Channel schedule')+'</h2></header>'
  +'<div class="world-event-controls">'
  +(choices?'<label for="world-event-server">'+t('Canal','Channel')+'<select id="world-event-server" data-world-focus="event-server" '+(disabled?'disabled':'')+'>'
    +(missed?'<option selected disabled>'+t('Elige un canal','Choose a channel')+'</option>':'')+choices+'</select></label>':'')
  +'<label for="world-event-filter">'+t('Tipo de evento','Event type')+'<select id="world-event-filter" data-world-focus="event-filter" '+(disabled?'disabled':'')+'>'
  +eventFilters.map(key=>'<option value="'+key+'" '+(key===category?'selected':'')+'>'+categories[key]+'</option>').join('')+'</select></label>'
  +(data.runtime?'<dl class="world-event-clock"><div><dt>'+t('Zona del servidor','Server time zone')+'</dt><dd>'+esc(data.runtime.timeZone)+'</dd></div>'
   +'<div><dt>'+t('Consulta en tu zona horaria','Snapshot in your time zone')+'</dt><dd>'+formatTime(data.observedAtUtc,formatter)+'</dd></div></dl>'
   :'<p role="status">'+t('El canal no tiene estado local disponible. Se muestran sus definiciones guardadas.','Local channel state is unavailable. Showing saved definitions.')+'</p>')+'</div>'
  +(['all','games'].includes(category)?renderLevelFilter(levelFilter,counts,partial,disabled,t):'')
  +(category==='siege'?'':'<div class="world-event-list-heading"><h3>'+t('Agenda de eventos','Event agenda')+'</h3><p>'+t('Las horas se muestran en tu zona horaria.','Times are shown in your time zone.')+'</p></div>')
  +'<ul class="world-agenda"'+(category==='siege'?' hidden':'')+' aria-label="'+t('Agenda de eventos','Event agenda')+'">'+items+'</ul>'
  +(category!=='siege'&&visible===0&&(!levelFilter||category==='invasions')?'<p class="empty-state">'+t('No hay eventos de este tipo en la consulta del canal.','The channel snapshot has no events of this type.')+'</p>':'')
  +'<section class="world-card world-event-siege"'+(['all','siege'].includes(category)?'':' hidden')+'><h3>Castle Siege</h3>'
  +(siege?.state?'<p>'+esc(siege.state)+(siege.stateEndTimeUtc?' · '+t('Fin de fase','Phase ends')+' '+formatTime(siege.stateEndTimeUtc,formatter):'')+'</p>'
   +(siege.owner?'<p>'+t('Gremio propietario','Owning guild')+' · '+esc(siege.owner)+'</p>':'')
   :'<p>'+t('Estado no disponible en este canal.','State unavailable in this channel.')+'</p>')
  +link(host,'castle-siege',t('Abrir Castle Siege en OpenMU','Open Castle Siege in OpenMU'))+'</section>'
  +'<p class="option-help">'+t('El inicio depende de las condiciones del evento.','Events start when their conditions are met.')+' · '+link(host,'plugins',t('Plugins de OpenMU','OpenMU plugins'))+'</p></section>';
}
