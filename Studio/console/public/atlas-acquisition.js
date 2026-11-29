const fold = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const match = (values,query) => {const haystack = fold(values.flat(Infinity).join(' '));return fold(query).trim().split(/\s+/).filter(Boolean).every(word => haystack.includes(word));};
const locationsText = npc => npc.locations.length ? npc.locations.map(l => `${l.map} · X ${l.x1}${l.x2 !== l.x1 ? '–'+l.x2 : ''}, Y ${l.y1}${l.y2 !== l.y1 ? '–'+l.y2 : ''}${l.trigger === 'Wandering' ? ' · Wandering: alterna lugares' : l.trigger !== 'Automatic' ? ' · '+l.trigger : ''}${!l.mapActive ? ' · mapa inactivo' : ''}`).join(' / ') : 'Ubicación desconocida en este snapshot';
const number = value => value.toLocaleString('es-PE');
const range = (min,max) => min === max ? String(min) : `${min}–${max}`;
const itemLevel = item => `${item.name}${item.level ? ' +'+item.level : ' +0'}${item.hasSkill ? ' · con Skill' : ''}`;
const shopsFor = (data,item) => data.npcs.filter(n => n.stock?.some(s => s.itemId === item.id));
const recipesFor = (data,item) => data.recipes.filter(r => r.settings?.results.some(s => s.itemId === item.id));
const groupsFor = (data,item) => data.dropGroups.filter(g => g.itemIds.includes(item.id));

/** A crafting Reference is a requirement identifier, not an ingredient ordinal. */
export function recipeOutcome(result,settings) {
  if(!result.reference)return `${result.name} +${range(result.minimumLevel,result.maximumLevel)}`;
  const target=settings.requirements.find(q=>q.reference===result.reference);
  if(!target)return 'Item de entrada desconocido: la referencia no está resuelta en esta guía.';
  const name=target.names.length === 1 ? target.names[0] : 'Item de entrada que cumple el requisito';
  if(target.minimumLevel===target.maximumLevel)return `${name}: Level +${target.minimumLevel} → +${target.minimumLevel+result.addLevel}`;
  return `${name}: Level actual${result.addLevel ? ' + '+result.addLevel : ' conservado'} (entrada de Level +${range(target.minimumLevel,target.maximumLevel)})`;
}
export function recipeSelection(value) {
  return value==='All' ? 'Todos los resultados configurados.' : value==='Any' ? 'Se elige uno de los resultados al azar; la distribución no se calcula en esta guía.' : 'Selección de resultados desconocida.';
}

/** Search only the public projection. Unknown relations never become an assertion of absence. */
export function selectAcquisition(data,query = '',kind = 'all') {
  const items = !['all','items','skills'].includes(kind) ? [] : data.items.filter(item => (kind !== 'skills' || item.skill) && match([
    item.name,item.skill?.name ?? '',...shopsFor(data,item).flatMap(n => [n.name,...n.locations.map(l => l.map)]),
    ...recipesFor(data,item).map(r => r.name),...groupsFor(data,item).flatMap(g => [g.name,g.scopes]),
  ],query)).map(value => ({kind:'item',value}));
  const npcs = !['all','npcs'].includes(kind) ? [] : data.npcs.filter(n => match([n.name,...n.locations.map(l => l.map),...(n.stock ?? []).map(i => i.name),...n.recipeIds.map(id => data.recipes.find(r => r.id === id)?.name ?? '')],query)).map(value => ({kind:'npc',value}));
  const recipes = !['all','recipes'].includes(kind) ? [] : data.recipes.filter(r => match([r.name,...(r.settings?.requirements ?? []).flatMap(q => q.names),...(r.settings?.results ?? []).map(o => o.name),...data.npcs.filter(n => n.recipeIds.includes(r.id)).flatMap(n => [n.name,...n.locations.map(l => l.map)])],query)).map(value => ({kind:'recipe',value}));
  return [...items,...npcs,...recipes];
}
function node(tag,cls,text) {const n = document.createElement(tag);if(cls)n.className=cls;if(text !== undefined)n.textContent=text;return n;}
function line(card,label,text) {const p=node('p','acq-line');p.append(node('strong','',label+' '),document.createTextNode(text));card.append(p);}
function detail(card,title,paragraphs) {const d=node('details'),s=node('summary','',title);d.append(s,...paragraphs.map(p=>node('p','acq-line',p)));card.append(d);}
function card(title,badge) {const c=node('article','acq-card'),h=node('div','acq-card-head');h.append(node('h3','',title),node('span','acq-badge',badge));c.append(h);return c;}
function itemCard(item,data) {
  const c=card(item.name,item.skill ? 'Skill · '+item.skill.name : 'Item');
  if(item.skill)line(c,'Relación de Skill:',`${item.skill.name}. La definición asocia esta Skill al Item; requisitos de aprendizaje/equipo se consultan por separado.`);
  const shops=shopsFor(data,item);
  if(shops.length)detail(c,`${shops.length} Shop${shops.length === 1 ? '' : 's'} con este Item`,shops.map(n=>`${n.name}${!n.active ? ' (NPC inactivo)' : ''}: ${(n.stock ?? []).filter(s=>s.itemId===item.id).map(itemLevel).join(' · ')}. ${locationsText(n)}. Precio: pendiente de verificar.`));
  else line(c,'Shop:', 'Procedencia por Shop desconocida; no se encontró una relación demostrada en este snapshot.');
  const recipes=recipesFor(data,item);
  if(recipes.length)line(c,'Recipe configurada:',recipes.map(r=>r.name).join(' · ')+' (búscala en Recipes para ver ingredientes y coste).');
  line(c,'Drops de Monsters:',item.dropsFromMonsters ? `Elegible según la definición. DropLevel ${item.dropLevel}${item.maximumDropLevel === null ? '' : ', MaximumDropLevel '+item.maximumDropLevel}. Estos campos no identifican un Monster, mapa ni tasa final.` : 'La definición no habilita el Drop genérico de Monsters. Otras fuentes o reglas especiales pueden existir.');
  const groups=groupsFor(data,item);
  if(groups.length)detail(c,`${groups.length} grupo${groups.length === 1 ? '' : 's'} de Drops con relación explícita`,groups.map(g=>`${g.name}. Ámbito: ${g.scopes.length ? g.scopes.join(' · ') : 'desconocido'}. Chance del grupo: ${number(g.groupChance*100)} %; NO es la probabilidad final de este Item por kill. Monster Level: ${g.minimumMonsterLevel === null ? 'sin mínimo configurado' : 'mínimo '+g.minimumMonsterLevel}; ${g.maximumMonsterLevel === null ? 'sin máximo configurado' : 'máximo '+g.maximumMonsterLevel}. ${g.monsterRestriction ? 'Restricción: '+g.monsterRestriction+'. ' : ''}${g.itemLevel === null ? 'Item Level no fijado por el grupo.' : 'Item Level del grupo: +'+g.itemLevel+'.'}`));
  else line(c,'Monster/mapa/tasa final:', 'Desconocidos para este Item; la guía no calcula el generador genérico de Drops.');
  return c;
}
function npcCard(n,data) {
  const c=card(n.name,n.hasShop ? 'NPC Shop' : 'NPC Recipes');
  line(c,'Ubicación:',locationsText(n));
  if(!n.active)line(c,'Estado configurado:','NPC inactivo; no acredita disponibilidad actual.');
  if(n.hasShop) {
    if(n.stock?.length)detail(c,`Ver ${n.stock.length} entradas del Shop`,n.stock.map(itemLevel));
    else line(c,'Stock:', 'Sin Items resueltos en este snapshot; contenido desconocido.');
    if(n.unresolvedStock)line(c,'Entradas no resueltas:',String(n.unresolvedStock));
    line(c,'Precios:','Pendientes de cálculo y verificación.');
  }
  const recipes=n.recipeIds.map(id=>data.recipes.find(r=>r.id===id)?.name ?? 'Recipe desconocida');
  if(recipes.length)detail(c,`Ver ${recipes.length} Recipes configuradas`,recipes);
  return c;
}
function recipeCard(r,data) {
  const c=card(r.name,'Recipe'),npcs=data.npcs.filter(n=>n.recipeIds.includes(r.id));
  line(c,'NPC:',npcs.length ? npcs.map(n=>`${n.name}${!n.active ? ' (inactivo)' : ''} · ${locationsText(n)}`).join(' / ') : 'Desconocido');
  const s=r.settings;
  if(!s) {line(c,'Detalle:','Ingredientes, coste y probabilidad desconocidos: no hay SimpleCraftingSettings resueltos.');return c;}
  line(c,'Zen base:',number(s.money)+(s.moneyPerFinalSuccessPercentage ? ` + ${number(s.moneyPerFinalSuccessPercentage)} por punto porcentual final` : '')+'. El precio final puede depender de las entradas.');
  line(c,'Éxito base:',`${number(s.baseSuccessPercent)} %${s.maximumSuccessPercent ? ' · máximo configurado '+number(s.maximumSuccessPercent)+' %' : ''}. No garantiza éxito ni representa una prueba jugable.`);
  const mods=[['Luck',s.luckAddition],['Excellent',s.excellentAddition],['Ancient',s.ancientAddition],['Guardian',s.guardianAddition],['Socket',s.socketAddition]].filter(([,value])=>value).map(([name,value])=>`${name}: ${value > 0 ? '+' : ''}${value} puntos porcentuales`);
  if(mods.length || s.npcPriceDivisor || s.requirements.some(q=>q.addPercentage||q.npcPriceDivisor))line(c,'Ajustes configurados:',[...mods,...(s.npcPriceDivisor ? ['Divisor de precio NPC: '+number(s.npcPriceDivisor)] : []),'Puede variar por cantidad y valor de los ingredientes'].join(' · '));
  detail(c,`Ingredientes (${s.requirements.length} requisitos)`,s.requirements.map(q=>`${q.maximumAmount === 0 ? 'Desde '+q.minimumAmount+' (sin máximo configurado)' : range(q.minimumAmount,q.maximumAmount)} × ${q.names.length ? q.names.join(' o ') : 'Item definido por reglas'} · Item Level +${range(q.minimumLevel,q.maximumLevel)}${q.options.length ? ' · Options: '+q.options.join(', ') : ''}. Al fallar: ${q.failResult === 'Disappear' ? 'se consume' : q.failResult}; al acertar: ${q.successResult === 'Disappear' ? 'se consume' : q.successResult}.`));
  line(c,'Selección al acertar:',recipeSelection(s.resultSelection));
  line(c,'Resultado:',s.results.length ? s.results.map(o=>recipeOutcome(o,s)).join(' / ') : 'Desconocido');
  if(r.customHandler)line(c,'Reglas adicionales:','Esta Recipe usa un handler propio. Puede exigir condiciones de código adicionales (p. ej., Durability); este resumen de configuración no basta para garantizar una mezcla válida.');
  return c;
}
if(typeof document !== 'undefined') {
  const root=document.getElementById('atlas-acquisition');
  if(root) {
    const e=Object.fromEntries(['search','kind','count','results','date','more','retry'].map(k=>[k,document.getElementById('acq-'+k)]));
    let data=null,limit=24;
    function render() {
      if(!data)return;
      const results=selectAcquisition(data,e.search.value,e.kind.value);
      e.count.textContent=`${number(results.length)} resultados · mostrando ${number(Math.min(limit,results.length))}`;
      e.results.replaceChildren(...results.slice(0,limit).map(r=>r.kind==='item' ? itemCard(r.value,data) : r.kind==='npc' ? npcCard(r.value,data) : recipeCard(r.value,data)));
      if(!results.length)e.results.append(node('p','acq-empty','Sin coincidencias. Prueba con Fire Ball, Pasi, Brass o Dinorant. Si una procedencia no aparece, sigue siendo desconocida.'));
      e.more.hidden=results.length<=limit;
    }
    async function load() {
      e.results.setAttribute('aria-busy','true');e.retry.disabled=true;
      try {
        const response=await fetch('/api/atlas/acquisition',{credentials:'same-origin',cache:'no-store'});
        if(response.status===401) {data=null;e.results.replaceChildren(node('p','acq-empty','Entra al panel para consultar la guía de adquisición.'));e.date.textContent='Hace falta iniciar sesión en el panel.';e.count.textContent='Hace falta iniciar sesión.';e.more.hidden=true;return;}
        if(!response.ok)throw Error('unavailable');
        const value=await response.json();if(value.status!=='available')throw Error('unavailable');
        data=value;
        const date=new Intl.DateTimeFormat('es-PE',{dateStyle:'long',timeStyle:'short',timeZone:'America/Lima'}).format(new Date(data.observedAtUtc));
        e.date.textContent=`Configuración persistida consultada: ${date} (Lima). ${data.items.length} Items · ${data.npcs.length} NPC · ${data.recipes.length} Recipes. No confirma lo cargado en el canal ni pruebas de adquisición en juego.`;
        render();
      } catch {data=null;e.results.replaceChildren(node('p','acq-empty','La guía no está disponible. Vuelve a consultar; no se mostrarán procedencias supuestas.'));e.date.textContent='Fecha de configuración no disponible.';e.count.textContent='Sin datos comprobados.';e.more.hidden=true;}
      finally {e.results.setAttribute('aria-busy','false');e.retry.disabled=false;}
    }
    e.search.addEventListener('input',()=>{limit=24;render();});e.kind.addEventListener('change',()=>{limit=24;render();});
    e.more.addEventListener('click',()=>{limit+=24;render();});e.retry.addEventListener('click',load);load();
  }
}
