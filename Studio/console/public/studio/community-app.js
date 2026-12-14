import {renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {openGuildNoticeEditor} from './guild-notice-editor.js';
import {openGuildRankEditor} from './guild-rank-editor.js';
import {rankDestinations} from './guild-rank-model.js';
import {guildMasterForTransfer} from './guild-leadership-model.js';
import {openGuildLeadershipEditor} from './guild-leadership-editor.js';
import {checkGuildRoster} from './guild-membership-model.js';
import {openGuildMembershipEditor} from './guild-membership-editor.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,studioLanguage} from './navigation-state.js';
import {escapeHistory as esc} from './history-model.js';
import {
 checkGuildPage,checkGuildDetail,checkAlliance,checkRankings,gameNames,
 guildRoles,visibleGuildMembers,GUILD_PAGE_SIZE,GUILD_MAX_OFFSET,
} from './community-model.js';

const positions={
 NormalMember:['Miembro','Member'],GuildMaster:['Guild Master','Guild Master'],
 BattleMaster:['Battle Master','Battle Master'],AssistantMaster:['Assistant Master','Assistant Master'],
};
const rankingPeriods={
 all:['Histórico','All time'],
 '7':['Últimos 7 días','Last 7 days'],
 '30':['Últimos 30 días','Last 30 days'],
};
const t=(language,es,en)=>language==='en'?en:es;
const numeric=language=>new Intl.NumberFormat(language==='en'?'en-US':'es-PE');
const fmt=(value,language)=>numeric(language).format(value);
const originalOrigin=hostname=>'http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':8090';
const button=(text,action,rest='')=>`<button type="button" class="button" data-community-action="${action}" data-community-focus="${action}" ${rest}>${text}</button>`;
const option=(value,label,selected)=>`<option value="${value}" ${value===selected?'selected':''}>${label}</option>`;
const cell=(value,language)=>value===null||value===''?'—':esc(typeof value==='number'?fmt(value,language):value);
const column=heading=>`<th scope="col">${heading}</th>`;
const table=(head,rows)=>`<div class="community-table-wrap"><table><thead><tr>${head.map(column).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
const empty=text=>`<p class="community-empty" role="status">${text}</p>`;
const role=(value,lang)=>Object.hasOwn(positions,value)?positions[value][lang==='en'?1:0]:value;
const openNative=(origin,path,text)=>`<a class="button" href="${origin+path}" target="_blank" rel="noopener">${text} <span aria-hidden="true">↗</span></a>`;
const membershipReasons={
 membership:['No se pudo verificar la Guild, su Guild Master o sus cuentas.','The Guild, its Guild Master or its accounts could not be verified.'],
 guildLoaded:['El servidor tiene cargada esta Guild o una Guild relacionada (alianza o rivalidad). Cierra las sesiones de sus miembros y actualiza.','The server holds this Guild or a related Guild (alliance or rivalry) in memory. Sign out their members and refresh.'],
 master:['El Guild Master no se puede expulsar. Transfiere el cargo o disuelve la Guild.','The Guild Master cannot be kicked. Transfer the role or disband the Guild.'],
 online:['Hay miembros conectados. Desconéctalos y actualiza.','Members are online. Sign them out and refresh.'],
 restartNeeded:['El servidor mantiene cargada la alianza aunque sus miembros ya salieron. Hace falta reiniciar el servicio para descargarla; cerrar sesiones no basta.','The server keeps the alliance loaded although its members left. A service restart is needed to unload the alliance; signing members out is not enough.'],
 castleSiege:['La Guild o una Guild de su alianza es dueña del castillo o participa en Castle Siege. Corrige primero Castle Siege.','The Guild or a Guild of its alliance owns the castle or takes part in Castle Siege. Correct Castle Siege first.'],
 none:['No aplica.','Not applicable.'],
};
const membershipReason=(reason,lang)=>membershipReasons[reason]?.[lang==='en'?1:0]??reason;
const requestError=status=>status===401?'studio':status===403||status===428?'openmu':status===404?'missing':'unavailable';

function feedback(error,lang,original,path){
 const l=(es,en)=>t(lang,es,en);
 if(error==='studio')return `<div class="community-empty" role="status"><p>${l('Inicia sesión en Studio.','Sign in to Studio.')}</p><a class="button" href="/studio/">${l('Abrir acceso de Studio','Open Studio sign-in')}</a></div>`;
 if(error==='openmu')return `<div class="community-empty" role="status"><p>${l('Inicia sesión en OpenMU con tu cuenta Administrator.','Sign in to OpenMU with your Administrator account.')}</p>${openNative(original,'/login?returnUrl='+path,l('Abrir acceso de OpenMU','Open OpenMU sign-in'))}</div>`;
 return empty(error==='missing'
  ?l('La selección ya no está disponible. Actualiza la consulta.','This selection is no longer available. Refresh the view.')
  :l('No se pudieron consultar los datos de OpenMU.','The OpenMU data could not be loaded.'));
}

function guildTable(state,lang){
 const l=(es,en)=>t(lang,es,en);
 const {page,selectedId}=state;
 const first=page.items.length?page.offset+1:0;
 const last=page.items.length?page.offset+page.items.length:0;
 const rows=page.items.map(row=>`<tr class="${selectedId===row.id?'community-selected':''}"><th scope="row">${guildButton(row)}</th><td>${fmt(row.memberCount,lang)}</td><td>${fmt(row.score,lang)}</td><td>${cell(row.alliance,lang)}</td></tr>`);
 const summary=`${fmt(first,lang)}–${fmt(last,lang)} ${l('de','of')} ${fmt(page.total,lang)}`;
 return (rows.length?table(['Guild',l('Miembros','Members'),'Score',l('Afiliada a','Affiliated with')],rows)
  :empty(state.query?l('Ninguna Guild coincide con la búsqueda.','No Guilds match this search.'):l('Todavía no hay Guilds registradas.','No Guilds are registered yet.')))
  +`<footer class="community-pagination"><span role="status">${summary}</span><div>${button(l('Anterior','Previous'),'previous',page.offset?'':'disabled')}${button(l('Siguiente','Next'),'next',page.offset+GUILD_PAGE_SIZE<page.total&&page.offset+GUILD_PAGE_SIZE<=GUILD_MAX_OFFSET?'':'disabled')}</div></footer>`;
}

function guildButton(row,source='guild'){
 return `<button class="community-link" type="button" data-community-guild="${row.id}" data-community-focus="${source}-${row.id}">${esc(row.name)}</button>`;
}

function guildRoster(state,lang){
 const l=(es,en)=>t(lang,es,en);
 const members=visibleGuildMembers(state.detail.members,state.memberQuery,state.memberRole,lang);
 const master=guildMasterForTransfer(state.detail);
 const rows=members.map(row=>{
  const canCheck=row.name!==null&&rankDestinations(row.status).length>0;
  const edit=canCheck?`<button type="button" class="community-link" data-community-action="rank"
    data-community-member="${row.id}" data-community-focus="rank-${row.id}"
    aria-label="${esc(l('Cambiar cargo de ','Change role for ')+row.name)}">${l('Cambiar cargo','Change role')}</button>`:'';
  const transfer=canCheck&&master?`<button type="button" class="community-link" data-community-action="leadership"
    data-community-member="${row.id}" data-community-focus="leadership-${row.id}"
    aria-label="${esc(l('Transferir Guild Master a ','Transfer Guild Master to ')+row.name)}">${l('Transferir Guild Master','Transfer Guild Master')}</button>`:'';
  const facts=state.roster?.members.find(entry=>entry.characterId===row.id);
  const kick=facts&&facts.kick===null?`<button type="button" class="community-link" data-community-action="kick"
    data-community-member="${row.id}" data-community-focus="kick-${row.id}"
    aria-label="${esc(l('Expulsar a ','Kick ')+row.name)}">${l('Expulsar','Kick')}</button>`:'';
  const level=facts?fmt(facts.level,lang)+(facts.masterLevel?' + '+fmt(facts.masterLevel,lang):''):'—';
  const online=facts?(facts.online?l('Conectado','Online'):l('Desconectado','Offline')):'—';
  return `<tr><th scope="row">${row.name===null?l('Personaje no disponible','Character unavailable'):`<a class="community-link" href="/studio/activity/?${esc(new URLSearchParams({character:row.name}).toString())}" title="${esc(l('Ver la actividad de este personaje','See this character’s activity'))}">${esc(row.name)}</a>`}</th><td>${cell(facts?.className??null,lang)}</td><td>${level}</td><td>${online}</td><td>${esc(role(row.status,lang))}</td><td><div class="community-roster-actions">${edit}${transfer}${kick}</div></td></tr>`;
 });
 if(!state.detail.memberCount)return empty(l('Esta Guild no tiene miembros.','This Guild has no members.'));
 const status=l(
  `${fmt(rows.length,lang)} de ${fmt(state.detail.members.length,lang)} miembros consultados`,
  `${fmt(rows.length,lang)} of ${fmt(state.detail.members.length,lang)} members loaded`,
 );
 return `<p class="community-meta" role="status">${status}</p>`
  +(rows.length?table([l('Personaje','Character'),l('Clase','Class'),'Level',l('Conexión','Connection'),l('Cargo','Role'),l('Acción','Action')],rows)
   :empty(l('Ningún miembro coincide con los filtros.','No members match the filters.')));
}

function guildDetail(state,lang,original){
 const l=(es,en)=>t(lang,es,en);
 if(!state.selectedId)return `<div class="community-detail-placeholder">${empty(l('Elige una Guild para ver sus miembros y alianzas.','Select a Guild to see its members and alliances.'))}</div>`;
 if(state.detailLoading)return empty(l('Cargando ficha de Guild…','Loading Guild details…'));
 if(state.detailError)return feedback(state.detailError,lang,original,'guilds');
 const d=state.detail;
 if(!d)return '';
 const masters=d.members.filter(row=>row.status==='GuildMaster');
 const master=masters.length===1?masters[0].name:null;
 const memberFilters=d.members.length?`<div class="community-filters" role="group" aria-label="${l('Filtros de miembros','Member filters')}">
  <label>${l('Personaje','Character')}<input name="memberQuery" type="search" maxlength="40" value="${esc(state.memberQuery)}" data-community-focus="member-search"></label>
  <label>${l('Cargo','Role')}<select name="memberRole" data-community-focus="member-role">
   ${option('',l('Todos los cargos','All roles'),state.memberRole)}
   ${guildRoles.map(rank=>option(rank,role(rank,lang),state.memberRole)).join('')}
  </select></label></div>`:'';
 return `<section class="community-card" aria-labelledby="community-detail-title">
  <header class="community-card-heading"><h2 id="community-detail-title" tabindex="-1" data-community-focus="guild-heading">${esc(d.name)}</h2>${openNative(original,'/guild/'+d.id,l('Abrir en OpenMU','Open in OpenMU'))}</header>
  ${state.leadershipResult?.guildId===d.id?`<p class="community-leadership-result" role="status">${esc(l('Guild Master transferido a ','Guild Master transferred to ')+state.leadershipResult.successor.characterName)}.</p>`:''}
  <dl class="community-guild-values">
    <div><dt>Guild Master</dt><dd>${master===null?l('Sin verificar','Unverified'):esc(master)}</dd></div>
    <div><dt>${l('Miembros','Members')}</dt><dd>${fmt(d.memberCount,lang)}</dd></div>
    <div><dt>Score</dt><dd>${fmt(d.score,lang)}</dd></div>
    <div><dt>${l('Rivalidad','Rivalry')}</dt><dd>${cell(d.hostility,lang)}</dd></div>
  </dl>
  ${d.notice?`<p class="community-notice">${esc(d.notice)}</p>`:''}
  ${d.noticeEditor?`<div class="community-actions">${button(l('Editar aviso','Edit notice'),'notice')}</div>`:''}
  <div data-community-alliance>${guildAlliance(state,lang,original)}</div>
  <div data-community-membership>${guildMembershipActions(state,lang)}</div>
  <h3 class="community-subheading">${l('Miembros de la Guild','Guild members')}</h3>
  ${d.memberCount>d.members.length?`<p class="community-meta">${l('Los filtros se aplican a los primeros 100 miembros.','Filters apply to the first 100 members.')}</p>`:''}
  ${memberFilters}
  <div class="community-roster-results" data-community-roster-results>${guildRoster(state,lang)}</div>
 </section>`;
}

function guildMembershipActions(state,lang){
 const l=(es,en)=>t(lang,es,en);
 if(state.rosterLoading)return `<p class="community-meta" role="status">${l('Comprobando miembros conectados y relaciones…','Checking online members and relationships…')}</p>`;
 if(state.rosterError)return `<p class="community-meta" role="status">${l('No se pudieron comprobar clase, Level y conexión de los miembros.','Member class, Level and connection could not be checked.')}</p>`;
 const r=state.roster;
 if(!r)return '';
 const rivals=[...new Map([r.hostility,...r.hostileGuilds].filter(Boolean).map(row=>[row.id,row])).values()];
 const entries=[
  ['endHostility',l('Terminar rivalidad','End rivalry'),r.actions.endHostility],
  ['leaveAlliance',r.allianceMaster?.id===r.guildId?l('Disolver alianza','Disband alliance'):l('Salir de la alianza','Leave alliance'),r.actions.leaveAlliance],
  ['disband',l('Disolver Guild','Disband Guild'),r.actions.disband],
 ];
 const buttons=entries.filter(([, ,reason])=>reason===null).map(([action,label])=>button(label,action)).join('');
 const notes=[...new Set(entries.map(([, ,reason])=>reason).filter(reason=>reason!==null&&reason!=='none'))]
  .map(reason=>`<li>${esc(membershipReason(reason,lang))}</li>`).join('');
 return `<section class="community-alliance" aria-labelledby="community-membership-heading">
  <div class="community-alliance-summary"><div><h3 id="community-membership-heading">${l('Administración de la Guild','Guild administration')}</h3>
  <p>${l('Rivalidad','Rivalry')}: ${rivals.length?rivals.map(row=>esc(row.name)).join(', '):l('ninguna','none')}${r.castleSiegeLinked?' · Castle Siege':''}</p></div>
  ${buttons?`<div class="community-alliance-actions">${buttons}</div>`:''}</div>
  ${notes?`<ul class="community-meta">${notes}</ul>`:''}
 </section>`;
}

function guildAlliance(state,lang,original){
 const l=(es,en)=>t(lang,es,en);
 const a=state.alliance;
 let summary='', actions='', details='';
 if(state.allianceLoading){
  summary=l('Consultando alianza…','Checking alliance…');
 }else if(state.allianceError){
  const access=state.allianceError==='studio'?401:state.allianceError==='openmu'?428:0;
  if(access){
   summary=l('Comprueba el acceso para consultar la alianza.','Check your access to view the alliance.');
   details=studioSignInNotice(access,new URL(original).hostname,l);
  }else if(state.allianceError==='missing'){
   summary=l('La alianza cambió. Actualiza la lista de Guilds.','The alliance changed. Refresh the Guild directory.');
   actions=button(l('Actualizar Guilds','Refresh Guilds'),'refresh');
  }else{
   summary=l('No se pudo consultar la alianza.','The alliance could not be loaded.');
   actions=button(l('Reintentar','Retry'),'alliance-retry');
  }
 }else if(a?.master){
  summary=(a.master.id===state.selectedId?l('Guild líder','Lead Guild'):l('Guild integrante','Member Guild'))
   +` · ${a.master.name} · ${fmt(a.total,lang)} Guilds`;
  actions=button(state.allianceOpen?l('Ocultar Guilds','Hide Guilds'):l('Ver Guilds','View Guilds'),'alliance',
   'aria-expanded="'+state.allianceOpen+'" aria-controls="community-alliance-guilds"');
  if(state.allianceOpen){
   const rows=a.guilds.map(row=>{
    const selected=row.id===state.selectedId;
    const relationship=row.id===a.master.id?l('Líder','Lead'):l('Integrante','Member');
    return `<tr class="${selected?'community-selected':''}"><th scope="row">
     ${selected?`<span aria-current="true">${esc(row.name)}</span>`:guildButton(row,'ally')}</th>
     <td>${relationship}</td><td>${fmt(row.memberCount,lang)}</td><td>${fmt(row.score,lang)}</td></tr>`;
   });
   details=`<div class="community-alliance-details">${openNative(original,'/alliance/'+a.master.id,l('Abrir en OpenMU','Open in OpenMU'))}</div>`
    +(a.total>a.guilds.length?`<p class="community-meta">${l('Se muestran las primeras 100 Guilds.','Showing the first 100 Guilds.')}</p>`:'')
    +table(['Guild',l('Posición','Position'),l('Miembros','Members'),'Score'],rows);
  }
 }else{
  summary=l('Sin alianza','No alliance');
 }
 return `<section class="community-alliance" aria-labelledby="community-alliance-heading" aria-busy="${state.allianceLoading}">
  <div class="community-alliance-summary"><div><h3 id="community-alliance-heading" tabindex="-1" data-community-focus="alliance-heading">${l('Alianza','Alliance')}</h3><p role="status">${esc(summary)}</p></div>
   ${actions?`<div class="community-alliance-actions">${actions}</div>`:''}</div>
  <div id="community-alliance-guilds" ${details?'':'hidden'}>${details}</div>
 </section>`;
}

function rankings(state,lang,original){
 const l=(es,en)=>t(lang,es,en);
 const board=state.board;
 const games=state.availableTypes;
 const rows=(board?.entries??[]).map(row=>`<tr><td class="community-rank-number">${fmt(row.rank,lang)}</td><th scope="row">${esc(row.characterName)}</th>
  <td>${cell(row.className,lang)}</td><td class="community-rank-score">${fmt(BigInt(row.totalScore),lang)}</td><td class="community-rank-number">${fmt(row.bestScore,lang)}</td><td class="community-rank-number">${fmt(row.gameCount,lang)}</td></tr>`);
 const scope=board?.miniGameType?`<div class="community-ranking-scope" data-community-ranking-scope>
  <div><strong>${esc(gameNames[board.miniGameType])}</strong><span>${l(...rankingPeriods[board.period])}</span></div>
  <p>${l('Fuente: partidas guardadas en OpenMU','Source: games recorded in OpenMU')}</p>
 </div>`:'';
 const result=state.loading?empty(l('Cargando ranking…','Loading ranking…'))
  :state.error?feedback(state.error,lang,original,'leaderboards')
  :!games.length?empty(l('OpenMU aún no tiene minijuegos configurados para guardar estadísticas de ranking.','OpenMU has no minigames configured to record ranking statistics.'))
  :scope+(!rows.length?empty(l('OpenMU no tiene resultados guardados para este minijuego y período.','OpenMU has no saved results for this minigame and period.'))
   :table([l('Puesto','Rank'),l('Personaje','Character'),l('Clase','Class'),l('Score acumulado','Total score'),l('Mejor Score','Best score'),l('Partidas','Games')],rows));
 return `<section class="community-card community-rankings" aria-labelledby="community-rankings-title" aria-busy="${state.loading}">
   <header class="community-card-heading"><div><h2 id="community-rankings-title">${l('Rankings de minijuegos','Minigame rankings')}</h2><p>${l('Score acumulado de las partidas guardadas en todos los niveles del minijuego.','Total score across saved games at every level of the minigame.')}</p></div>
   ${openNative(original,'/leaderboards',l('Abrir en OpenMU','Open in OpenMU'))}</header>
   <div class="community-filters"><label>${l('Minijuego','Minigame')}<select name="game" data-community-focus="game" ${!games.length?'disabled':''}>
     ${!games.length?option('',l('Minijuego no disponible','Minigame unavailable'),''):games.map(game=>option(game,gameNames[game],state.game)).join('')}
   </select></label><label>${l('Período','Period')}<select name="period" data-community-focus="period">
     ${['all','7','30'].map(period=>option(period,l(...rankingPeriods[period]),state.period)).join('')}
   </select></label></div>
   ${result}
 </section>`;
}

function guilds(state,lang,original){
 const l=(es,en)=>t(lang,es,en);
 const result=state.loading?empty(l('Cargando Guilds…','Loading Guilds…'))
  :state.error?feedback(state.error,lang,original,'guilds')
  :state.page?guildTable(state,lang):'';
 return `<div class="community-grid"><section class="community-card" aria-labelledby="community-guilds-title">
  <header class="community-card-heading"><div><h2 id="community-guilds-title">${l('Directorio de Guilds','Guild directory')}</h2>
  <p>${l('Busca por nombre o elige una Guild para abrir su ficha.','Search by name or select a Guild to open its profile.')}</p></div>
  ${openNative(original,'/guilds',l('Abrir en OpenMU','Open in OpenMU'))}</header>
  <form class="community-filters" data-community-search role="search">
    <label>${l('Nombre de Guild','Guild name')}<input name="text" type="search" maxlength="40" value="${esc(state.draft)}" data-community-focus="guild-search"></label>
    <button class="button primary" type="submit" data-community-focus="search">${l('Buscar','Search')}</button>
  </form>${result}</section><div class="community-selection">${guildDetail(state,lang,original)}</div></div>`;
}

export function mountCommunity(root,fetcher=fetch){
 const doc=root.ownerDocument;
 const original=originalOrigin(doc.defaultView.location.hostname);
 const section=new URLSearchParams(doc.defaultView.location.search).get('view')==='rankings'?'rankings':'guilds';
 const state={section,offset:0,query:'',draft:'',page:null,board:null,game:null,availableTypes:[],period:'all',error:null,loading:false,
  selectedId:null,detail:null,detailLoading:false,detailError:null,memberQuery:'',memberRole:'',
  alliance:null,allianceOpen:false,allianceLoading:false,allianceError:null,leadershipResult:null,
  roster:null,rosterLoading:false,rosterError:null};
 const pending={primary:null,detail:null,alliance:null,roster:null};
 const lang=()=>studioLanguage(doc);
 root.innerHTML=`<div class="history-shell community-shell">${renderStudioSidebar({active:'community',hostname:doc.defaultView.location.hostname,language:lang()})}
  <main class="history-main"><div class="history-topbar"><span data-community-topbar></span></div><div class="history-content community-content" data-community-content></div></main></div>`;
 const content=root.querySelector('[data-community-content]');
 const topbar=root.querySelector('[data-community-topbar]');
 const disposeLanguage=bindStudioLanguage(doc);
 let disposed=false;
 function draw(){
  const language=lang(), l=(es,en)=>t(language,es,en), title=l('Guilds y Rankings','Guilds and Rankings');
  topbar.textContent='Studio / '+title;
  doc.title='Mi MU Studio · '+title;
  const focus=content.contains(doc.activeElement)?doc.activeElement.dataset.communityFocus:null;
  const signIn=studioSignInNotice(state.error==='studio'?401:state.error==='openmu'?428:0,doc.defaultView.location.hostname,l);
  content.innerHTML=`<header class="history-heading studio-cover"><h1>${title}</h1>${button(l('Actualizar','Refresh'),'refresh')}</header>
   <div class="community-switch" role="group" aria-label="${l('Vista de comunidad','Community view')}">
   ${button('Guilds','guilds','aria-pressed="'+(state.section==='guilds')+'"')}
   ${button('Rankings','rankings','aria-pressed="'+(state.section==='rankings')+'"')}</div>
   ${signIn||(state.section==='guilds'?guilds(state,language,original):rankings(state,language,original))}`;
  if(focus)[...content.querySelectorAll('[data-community-focus]')].find(node=>node.dataset.communityFocus===focus)?.focus({preventScroll:true});
 }
 function abort(slot){
  pending[slot]?.abort();
  pending[slot]=null;
 }
 async function request(slot,view,params,validate,success,failure,done,redraw=draw){
  abort(slot);
  const controller=new AbortController();
  pending[slot]=controller;
  const current=()=>!disposed&&pending[slot]===controller;
  try{
   const reply=await fetcher('/api/studio-community/'+view+'?'+new URLSearchParams(params),{cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
   if(!current())return;
   if(!reply.ok){failure(requestError(reply.status));return;}
   const value=await reply.json();
   if(current())success(validate(value));
  }catch{
   if(current())failure('unavailable');
  }finally{
   if(current()){pending[slot]=null;done();redraw();}
  }
 }
 function clearAlliance(){
  abort('alliance');
  Object.assign(state,{alliance:null,allianceOpen:false,allianceLoading:false,allianceError:null});
 }
 function clearDetail(){
  abort('detail');clearAlliance();abort('roster');
  Object.assign(state,{roster:null,rosterLoading:false,rosterError:null,selectedId:null,detail:null,detailLoading:false,detailError:null,memberQuery:'',memberRole:''});
 }
 function loadPrimary(){
  state.error=null;state.loading=true;state.page=null;state.board=null;
  const view=state.section;
  draw();
  const finish=()=>{state.loading=false;}, fail=error=>{state.error=error;};
  if(view==='guilds'){
   const offset=state.offset;
   return request('primary',view,{offset:String(offset),text:state.query},value=>checkGuildPage(value,offset),value=>{state.page=value;},fail,finish);
  }
  const {game,period}=state;
  return request('primary',view,game===null?{period}:{type:game,period},value=>checkRankings(value,game,period),value=>{
   state.board=value;state.game=value.miniGameType;state.availableTypes=value.availableTypes;
  },fail,finish);
 }
 function loadGuild(id,{focus=false,expandAlliance=false}={}){
  const previousFilters=state.selectedId===id?{memberQuery:state.memberQuery,memberRole:state.memberRole}:{};
  clearDetail();
  Object.assign(state,previousFilters,{selectedId:id,detailLoading:true,allianceOpen:expandAlliance});
  draw();
  return request('detail','guild',{id},value=>checkGuildDetail(value,id),value=>{state.detail=value;},error=>{state.detailError=error;},
   ()=>{state.detailLoading=false;},()=>{
    state.allianceLoading=Boolean(state.detail);
    const active=doc.activeElement;
    const focusStillOnSelection=active===doc.body||active?.dataset.communityGuild===id;
    draw();
    if(focus&&focusStillOnSelection)content.querySelector('#community-detail-title')?.focus();
    if(state.detail){void loadAlliance();void loadRoster();}
   });
 }
 function drawMembership(){
  const panel=content.querySelector('[data-community-membership]');
  if(panel)panel.innerHTML=guildMembershipActions(state,lang());
  drawRoster();
 }
 function loadRoster(){
  const id=state.selectedId;
  state.rosterLoading=true;state.rosterError=null;state.roster=null;drawMembership();
  return request('roster','roster',{id},value=>checkGuildRoster(value,id),value=>{state.roster=value;},error=>{state.rosterError=error;},
   ()=>{state.rosterLoading=false;},drawMembership);
 }
 function membershipSaved(result){
  if(state.selectedId!==result.guildId)return;
  if(result.kind==='Disband'){clearDetail();void loadPrimary();return;}
  void loadGuild(result.guildId,{expandAlliance:state.allianceOpen});
 }
 function drawAlliance(){
  const panel=content.querySelector('[data-community-alliance]');
  if(!panel)return;
  const restoreFocus=panel.contains(doc.activeElement);
  const focus=restoreFocus?doc.activeElement.dataset.communityFocus:null;
  panel.innerHTML=guildAlliance(state,lang(),original);
  if(restoreFocus){
   const previous=[...panel.querySelectorAll('[data-community-focus]')].find(node=>node.dataset.communityFocus===focus);
   (previous??panel.querySelector('#community-alliance-heading'))?.focus({preventScroll:true});
  }
 }
 function loadAlliance(){
  const id=state.selectedId;
  state.allianceLoading=true;state.allianceError=null;drawAlliance();
  return request('alliance','alliance',{id},value=>checkAlliance(value,id),value=>{state.alliance=value;},error=>{state.allianceError=error;},
   ()=>{state.allianceLoading=false;},drawAlliance);
 }
 function drawRoster(){
  const results=content.querySelector('[data-community-roster-results]');
  if(results&&state.detail)results.innerHTML=guildRoster(state,lang());
 }
 function click(event){
  const source=event.target.closest('[data-community-guild]');
  const picked=source?.dataset.communityGuild;
  if(picked){
   const available=[...(state.page?.items??[]),...(state.alliance?.guilds??[])];
   if(picked!==state.selectedId&&available.some(row=>row.id===picked))void loadGuild(picked,{
    focus:true,expandAlliance:Boolean(source.closest('[data-community-alliance]')),
   });
   return;
  }
  const control=event.target.closest('[data-community-action]');
  const recheck=event.target.closest('[data-studio-recheck]');
  const action=recheck?(recheck.closest('[data-community-alliance]')?'alliance-retry':'refresh'):control?.dataset.communityAction;
  if(action==='guilds'||action==='rankings'){
   if(state.section!==action){clearDetail();state.section=action;void loadPrimary();}
  }else if(action==='refresh'){
   if(state.section==='rankings'&&state.error==='missing'){state.game=null;state.availableTypes=[];}
   if(state.section==='guilds'&&state.selectedId)void loadGuild(state.selectedId,{expandAlliance:state.allianceOpen});
   void loadPrimary();
  }else if(action==='notice'&&state.detail?.noticeEditor){
   openGuildNoticeEditor({document:doc,guild:state.detail,t:(es,en)=>t(lang(),es,en),
    onSaved:result=>{if(state.selectedId===result.guildId)void loadGuild(result.guildId);}});
  }else if(action==='rank'&&state.detail){
   const member=state.detail.members.find(row=>row.id===control.dataset.communityMember);
   if(member?.name&&rankDestinations(member.status).length>0){
    openGuildRankEditor({document:doc,guild:state.detail,member,t:(es,en)=>t(lang(),es,en),
     onSaved:result=>{if(state.selectedId===result.guildId)void loadGuild(result.guildId);}});
   }
  }else if(action==='leadership'&&state.detail&&guildMasterForTransfer(state.detail)){
   const successor=state.detail.members.find(row=>row.id===control.dataset.communityMember);
   if(successor?.name&&rankDestinations(successor.status).length>0){
    openGuildLeadershipEditor({document:doc,guild:state.detail,successor,fetcher,t:(es,en)=>t(lang(),es,en),
     onSaved:result=>{
      if(state.selectedId===result.guildId){
       state.leadershipResult=result;
       void loadGuild(result.guildId,{focus:true,expandAlliance:state.allianceOpen});
      }
     }});
   }
  }else if(action==='kick'&&state.roster){
   const member=state.roster.members.find(row=>row.characterId===control.dataset.communityMember);
   if(member?.kick===null)openGuildMembershipEditor({document:doc,roster:state.roster,kind:'Kick',member,t:(es,en)=>t(lang(),es,en),onSaved:membershipSaved});
  }else if(['disband','leaveAlliance','endHostility'].includes(action)&&state.roster?.actions[action]===null){
   const kind={disband:'Disband',leaveAlliance:'LeaveAlliance',endHostility:'EndHostility'}[action];
   openGuildMembershipEditor({document:doc,roster:state.roster,kind,t:(es,en)=>t(lang(),es,en),onSaved:membershipSaved});
  }else if(action==='alliance'&&state.alliance?.master){
   state.allianceOpen=!state.allianceOpen;drawAlliance();
  }else if(action==='alliance-retry'&&state.detail&&!state.allianceLoading){
   void loadAlliance();
  }else if(state.section==='guilds'&&state.page){
   const next=action==='next'?state.offset+GUILD_PAGE_SIZE:action==='previous'?state.offset-GUILD_PAGE_SIZE:-1;
   if(next>=0&&next<state.page.total&&next<=GUILD_MAX_OFFSET){state.offset=next;void loadPrimary();}
  }
 }
 function captureSearch(event){
  if(event.target.name==='text'&&event.target.form?.matches('[data-community-search]'))state.draft=event.target.value;
  if(event.target.name==='memberQuery'&&state.detail){state.memberQuery=event.target.value;drawRoster();}
 }
 function search(event){
  if(!event.target.matches('[data-community-search]'))return;
  event.preventDefault();
  state.draft=event.target.elements.namedItem('text').value.slice(0,40);
  state.query=state.draft.trim();state.offset=0;clearDetail();void loadPrimary();
 }
 function filter(event){
  const {name,value}=event.target;
  if(state.section==='guilds'){
   if(name==='memberRole'&&state.detail&&(value===''||guildRoles.includes(value))){state.memberRole=value;drawRoster();}
   return;
  }
  if(name==='game'&&value!==state.game&&state.availableTypes.includes(value))state.game=value;
  else if(name==='period'&&value!==state.period&&['7','30','all'].includes(value))state.period=value;
  else return;
  void loadPrimary();
 }
 content.addEventListener('click',click);
 content.addEventListener('input',captureSearch);
 content.addEventListener('submit',search);
 content.addEventListener('change',filter);
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 const ready=loadPrimary();
 return {ready,dispose(){
  disposed=true;Object.keys(pending).forEach(abort);
  content.removeEventListener('click',click);content.removeEventListener('input',captureSearch);
  content.removeEventListener('submit',search);content.removeEventListener('change',filter);
  doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);disposeLanguage();
 }};
}
if(typeof document!=='undefined'&&document.getElementById('community-root'))mountCommunity(document.getElementById('community-root'));
