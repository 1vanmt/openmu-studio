
const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
 ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[character]);

function questKind(quest, t){
 if(quest.objectiveKind==='evolution'||quest.rewards.some(row=>row.type==='CharacterEvolutionFirstToSecond'||row.type==='CharacterEvolutionSecondToThird'))return t('Evolución','Evolution');
 if(quest.killsTotal&&quest.itemsTotal)return t('Caza e Items','Hunt and Items');
 if(quest.killsTotal)return t('Caza','Hunt');
 if(quest.itemsTotal)return 'Items';
 return '';
}

function rewardLine(row,t,number){
 switch(row.type){
  case 'Experience':return ['EXP',number(row.value)];
  case 'Money':return ['Zen',number(row.value)];
  case 'LevelUpPoints':return ['Level Up Points',number(row.value)];
  case 'Item':return ['Item',escape(row.item??'—')+(Number.isInteger(row.itemLevel)&&row.itemLevel>0?' +'+number(row.itemLevel):'')];
  case 'Skill':return ['Skill',escape(row.skill??'—')];
  case 'Attribute':return [escape(row.attribute??t('Atributo','Attribute')),number(row.value)];
  case 'CharacterEvolutionFirstToSecond':return [t('Evolución de clase','Class evolution'),'1 → 2'];
  case 'CharacterEvolutionSecondToThird':return [t('Evolución de clase','Class evolution'),'2 → 3'];
  case 'GensAttribution':return [t('Gens Points configurados','Configured Gens Points'),number(row.value)];
  case 'Undefined':return [t('Sin recompensa definida','No reward defined'),'—'];
  default:return [escape(row.type),number(row.value)];
 }
}

const line=(name,value)=>'<div><dt>'+name+'</dt><dd>'+value+'</dd></div>';

function objectiveRows(quest,t,number){
 const sections=[
  {title:t('Monsters que debes derrotar','Monsters to defeat'),total:quest.killsTotal,rows:quest.requiredKills,label:row=>escape(row.monster??t('Monster sin asignar','Unassigned Monster'))},
  {title:t('Items en Inventory','Items in Inventory'),total:quest.itemsTotal,rows:quest.requiredItems,label:row=>
   escape(row.name??t('Item sin asignar','Unassigned Item'))+(Number.isInteger(row.level)?' +'+number(row.level):'')}
 ];
 const active=quest.status==='active';
 const rows=sections.filter(section=>section.total>0).map(section=>{
  const entries=section.rows.map(row=>{
   const current=active&&Number.isInteger(row.current)?number(row.current)+' / ':'';
   return line(section.label(row),current+number(row.required));
  });
  return '<h4>'+section.title+'</h4><dl class="cp-quest-amounts">'+entries.join('')+'</dl>'+shown(section.rows.length,section.total,t,number);
 }).join('');
 const action=quest.requiresClientAction?'<dl class="cp-quest-amounts">'+line(t('Acción en el cliente','In-game client action'),active
  ?quest.clientActionPerformed?t('Registrada','Recorded'):t('Pendiente','Pending')
  :t('Requerida','Required'))+'</dl>':'';
 return rows+action||'<p class="cp-muted">'+t('No hay objetivos adicionales guardados.','No additional objectives are saved.')+'</p>';
}

function shown(length,total,t,number){
 return length<total?'<p class="cp-muted">'+t('Se muestran','Showing')+' '+number(length)+' / '+number(total)+'</p>':'';
}

function questCard(quest,t,number,cancel){
 const status=quest.status==='active'?t('Activa','Active'):quest.status==='lastFinished'?t('Última finalizada del grupo','Last finished in group'):t('Configurada','Configured');
 const kind=questKind(quest,t);
 const range=quest.maximumCharacterLevel>0?number(quest.minimumCharacterLevel)+'–'+number(quest.maximumCharacterLevel):number(quest.minimumCharacterLevel)+'+';
 const rewards=quest.rewards.map(row=>line(...rewardLine(row,t,number))).join('');
 return '<details class="cp-quest" data-quest-id="'+escape(quest.id)+'"><summary><strong>'+escape(quest.name)+'</strong>'+
  (kind?'<span class="cp-tag">'+kind+'</span>':'')+'<span class="cp-tag'+(quest.status==='active'?' cp-quest-active':'')+'">'+status+'</span></summary>'+
  '<div class="cp-quest-detail"><section class="cp-quest-conditions"><h4>'+t('Para iniciar','Starting requirements')+'</h4><dl class="cp-quest-amounts">'+
  line('Level',range)+line('Zen',number(quest.requiredStartMoney))+line(t('Clase','Class'),escape(quest.qualifiedClass??t('Todas','All')))+
  line(t('Grupo y etapa','Group and stage'),number(quest.group)+' / '+number(quest.number))+
  (quest.repeatable?line(t('Repetible','Repeatable'),t('Sí','Yes')):'')+'</dl></section>'+
  '<section class="cp-quest-objectives"><h4>'+t('Para completar','Completion objectives')+'</h4>'+objectiveRows(quest,t,number)+'</section>'+
  '<section class="cp-quest-rewards"><h4>'+t('Recompensas configuradas','Configured rewards')+'</h4>'+
  (rewards?'<dl class="cp-quest-amounts">'+rewards+'</dl>':quest.rewardsTotal?'':'<p class="cp-muted">'+t('Sin recompensas guardadas.','No saved rewards.')+'</p>')+
  shown(quest.rewards.length,quest.rewardsTotal,t,number)+'</section></div>'+cancel(quest)+'</details>';
}

function questGroups(items){
 const groups=new Map();
 for(const quest of items){
  const key=quest.npcDetails?.id??quest.npc??null;
  if(!groups.has(key))groups.set(key,{name:quest.npc,npc:quest.npcDetails,quests:[]});
  groups.get(key).quests.push(quest);
 }
 return [...groups.values()].sort((left,right)=>Number(right.quests.some(quest=>quest.status==='active'))-Number(left.quests.some(quest=>quest.status==='active')));
}

function npcGroup(group,t,number,cancel,index){
 const active=group.quests.some(quest=>quest.status==='active');
 const npc=group.npc;
 let location='';
 if(npc?.maps?.length){
  const names=[...new Set(npc.maps.map(row=>row.name||'#'+row.number))].map(escape);
  location='<p class="cp-muted">'+t('Mapa de aparición configurado','Configured spawn map')+' · '+names.join(' · ')+'</p>'+
   shown(npc.maps.length,npc.mapsTotal,t,number);
 }else if(npc){
  location='<p class="cp-muted">'+(npc.isActive?t('Sin mapa de aparición automática configurado.','No automatic spawn map is configured.'):t('NPC inactivo.','NPC inactive.'))+'</p>';
 }
 const ordered=[...group.quests].sort((left,right)=>Number(right.status==='active')-Number(left.status==='active'));
 return '<details class="cp-quest-npc"'+(active||index===0?' open':'')+'><summary><strong>'+
  escape(group.name??t('NPC sin asignar','Unassigned NPC'))+'</strong>'+(Number.isInteger(npc?.number)?'<span class="cp-tag">NPC #'+number(npc.number)+'</span>':'')+
  '<span class="cp-tag">'+number(group.quests.length)+(group.quests.length===1?' Quest':' Quests')+'</span></summary>'+location+
  '<div class="cp-quest-list">'+ordered.map(quest=>questCard(quest,t,number,cancel)).join('')+'</div></details>';
}

export function renderQuestPanel(data,{language='es',cancel=()=>'',evolve=()=>'',pagination=''}={}){
 const t=(es,en)=>language==='en'?en:es;
 const formatter=new Intl.NumberFormat(language==='en'?'en-US':'es-PE');
 const number=value=>Number.isFinite(value)?formatter.format(value):'—';
 const {snapshot,quests,evolution}=data;
 const groups=questGroups(quests.items);
 const legacyActive=evolution.nextClass&&evolution.nextClassActive===false?' · '+t('Inactiva','Inactive'):'';
 const last=t('Última finalizada del grupo','Last finished in group');
 const none=t('Ninguna registrada','None recorded');
 const saved=state=>'<section><h4>'+t('Grupo','Group')+' '+number(state.group)+'</h4><dl class="cp-quest-amounts">'+
  line(t('Quest activa','Active Quest'),escape(state.active?.name??none))+
  line(last,escape(state.lastFinished?.name??none))+'</dl></section>';
 return '<section class="cp-card cp-quests" aria-labelledby="cp-quests-heading"><header><h2 id="cp-quests-heading">'+t('Quests y evoluciones','Quests and evolutions')+'</h2><p class="cp-muted">'+
  t('Inicia y completa Quests con el NPC. Algunas Quests de caza activas se pueden cancelar desde la ficha.','Start and complete Quests with the NPC. Some active hunting Quests can be cancelled from this profile.')+'</p></header>'+
  '<div class="cp-evolution"><strong>'+escape(evolution.currentClass)+'</strong><span aria-hidden="true">→</span><strong>'+
  escape(evolution.nextClass??t('Sin siguiente clase configurada','No next class configured'))+legacyActive+'</strong></div>'+evolve()+
  '<h3>'+t('Progreso guardado','Saved progress')+'</h3>'+
  (snapshot.questStates.length?'<div class="cp-saved-quests">'+snapshot.questStates.map(saved).join('')+'</div>'+
   '<p class="cp-muted">'+t('OpenMU guarda la última Quest finalizada de cada grupo y conserva el progreso de la activa.','OpenMU stores the last finished Quest of each group and the progress of the active one.')+'</p>'
   :'<p class="cp-muted">'+t('No hay grupos de Quest guardados.','There are no saved Quest groups.')+'</p>')+
  '<h3>'+t('Catálogo por NPC','Catalog by NPC')+'</h3>'+
  (groups.length?groups.map((group,index)=>npcGroup(group,t,number,cancel,index)).join(''):'<p class="cp-muted">'+
   t('No hay Quests configuradas para esta clase en esta página.','There are no configured Quests for this class on this page.')+'</p>')+
  pagination+'</section>';
}

