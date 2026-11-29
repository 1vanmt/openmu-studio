const fold = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const searchable = values => fold(values.flat(Infinity).join(' '));
const requirementWords = requirements => requirements.flatMap(requirement => [requirement.attribute,requirement.minimum]);

/** The search is restricted to public, approved DTO fields, never raw source documents. */
export function selectAtlasProfiles(profiles, className, query, kind = 'all') {
  const words = fold(query.trim()).split(/\s+/).filter(Boolean);
  const matches = values => {const text = searchable(values);return words.every(word => text.includes(word));};
  return profiles.filter(profile => !className || profile.className === className).map(profile => {
    const baseWords = [profile.className];
    const equipment = kind === 'skills' ? [] : profile.equipment.filter(item => matches([baseWords,item.name,item.slot,item.weaponSkill ?? '',...requirementWords(item.requirements)]));
    const skills = kind === 'equipment' ? [] : profile.skills.filter(skill => matches([baseWords,skill.name,skill.learnItem,...requirementWords(skill.learnRequirements),...requirementWords(skill.useRequirements)]));
    const weaponSkills = kind === 'equipment' ? [] : [...new Set(profile.equipment.map(item => item.weaponSkill).filter(Boolean))].map(name => {
      const sources = profile.equipment.filter(item => item.weaponSkill === name);
      return {name, sources};
    }).filter(skill => matches([baseWords,skill.name,...skill.sources.flatMap(item => [item.name,...requirementWords(item.requirements)])]));
    return {...profile,equipment,skills,weaponSkills};
  }).filter(profile => profile.equipment.length || profile.skills.length || profile.weaponSkills.length);
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}
const number = value => value.toLocaleString('es-PE');
const requirementText = requirements => requirements.length ? requirements.map(requirement => `${requirement.attribute} ≥ ${number(requirement.minimum)}`).join(' · ') : 'Sin requisitos de Stats en el plan';
function detailList(entries) {
  const list = node('dl');
  for (const [name,value] of entries) list.append(node('dt','',name),node('dd','',value));
  return list;
}
function card(name,badge,entries,note,weapon = false) {
  const article = node('article','atlas-card'), top = node('div','card-top');
  top.append(node('h5','',name),node('span',`card-badge${weapon ? ' weapon' : ''}`,badge));
  article.append(top,detailList(entries));
  if (note) article.append(node('p','card-note',note));
  return article;
}
function chapter(title,count,intro,cards) {
  const section = node('section','chapter'), heading = node('div','chapter-heading'), grid = node('div','cards');
  heading.append(node('h4','',title),node('span','',`${count} ${count === 1 ? 'resultado' : 'resultados'}`));
  grid.append(...cards);
  section.append(heading,node('p','chapter-intro',intro),grid);
  return section;
}
function renderProfile(profile) {
  const article = node('article','profile'), header = node('header','profile-head'), heading = node('div');
  const monogram = profile.className.split(' ').map(word => word[0]).join('');
  const symbol = node('span','class-monogram',monogram); symbol.setAttribute('aria-hidden','true');
  heading.append(node('h3','',profile.className),node('p','','Clase base · Preset de prueba Normal +7'));
  header.append(symbol,heading,node('span','profile-level',`LEVEL ${profile.level}`));
  const body = node('div','profile-body'), stats = node('div','stats');
  stats.setAttribute('aria-label','Stats del preset');
  for (const stat of profile.stats) {
    const tile = node('div','stat');
    tile.append(node('span','',stat.attribute),node('strong','',number(stat.target)),node('small','',`Base ${number(stat.initial)} + ${number(stat.allocated)} Points`));
    stats.append(tile);
  }
  const budget = node('p','point-summary');
  budget.append(node('strong','',`${number(profile.pointBudget)} Points de Level`),document.createTextNode(` · ${profile.pointsPerLevel} por Level desde el 2 al 200 · ${number(profile.remainingPoints)} sin asignar. Stats calculadas en el plan, no rendimiento medido en combate.`));
  body.append(stats,budget);
  if (profile.skills.length) body.append(chapter('Skills aprendibles',profile.skills.length,'Cada Skill necesita su Scroll, Orb o Parchment. Aprenderla y usarla pueden exigir valores distintos.',profile.skills.map(skill => card(skill.name,'Aprendizaje',[
    ['Necesitas',skill.learnItem],['Aprender',requirementText(skill.learnRequirements)],['Usar',requirementText(skill.useRequirements)],
  ],'El plan enumera mínimos de Stats y Level; no detalla todos los costes de MP/AG ni condiciones de combate.'))));
  if (profile.weaponSkills.length) body.append(chapter('Skills del Equipment',profile.weaponSkills.length,'Se habilitan al equipar el Item con Skill. Dos armas iguales no se cuentan como dos Skills distintas.',profile.weaponSkills.map(skill => card(skill.name,'Equipment',[
    ['La concede',skill.sources.map(item => `${item.name}${item.level ? ' +' + item.level : ''} (${item.slot})`).join(' · ')],
    ['Para acceder','Equipar una de estas piezas con Skill'],
  ],'No se aprende con Scroll u Orb. Otros requisitos de uso, costes de MP/AG y condiciones de combate no están detallados en el plan.',true))));
  if (profile.equipment.length) body.append(chapter('Equipment del perfil',profile.equipment.length,'Los mínimos corresponden a estas piezas y su Item Level. Arrows conserva +0 como munición.',profile.equipment.map(item => card(`${item.name}${item.level ? ' +' + item.level : ''}`,item.weaponSkill ? 'Con Skill' : item.slot,[
    ['Equipment',item.slot],['Equipar',requirementText(item.requirements)],...(item.weaponSkill ? [['Concede',item.weaponSkill]] : []),
  ],item.weaponSkill ? 'La Skill procede de este Item con Skill equipado. No se aprende otra vez con un Scroll u Orb; otros requisitos y costes de uso no están detallados en el plan.' : '',Boolean(item.weaponSkill)))));
  article.append(header,body);
  return article;
}

if (typeof document !== 'undefined') {
  const elements = Object.fromEntries(['class','search','kind','clear','count','date','results','retry','filters'].map(name => [name,document.getElementById('atlas-' + name)]));
  let data = null;
  function render() {
    if (!data) return;
    const profiles = selectAtlasProfiles(data.profiles,elements.class.value,elements.search.value,elements.kind.value);
    const skills = profiles.reduce((sum,profile) => sum + profile.skills.length,0), weaponSkills = profiles.reduce((sum,profile) => sum + profile.weaponSkills.length,0), equipment = profiles.reduce((sum,profile) => sum + profile.equipment.length,0);
    elements.count.textContent = `${profiles.length} ${profiles.length === 1 ? 'clase' : 'clases'} · Skills: ${skills} aprendibles + ${weaponSkills} de Equipment · ${equipment} piezas`;
    elements.results.replaceChildren(...profiles.map(renderProfile));
    if (!profiles.length) {
      const empty = node('div','empty');
      empty.append(node('h3','','No hay coincidencias'),node('p','','Prueba otro nombre, elige Todas las clases o limpia los filtros.'));
      elements.results.append(empty);
    }
  }
  async function load() {
    elements.retry.disabled = true;
    elements.results.setAttribute('aria-busy','true');
    try {
      const response = await fetch('/api/atlas',{credentials:'same-origin',cache:'no-store'});
      if (response.status === 401) {
        const empty = node('div','empty'), link = node('a','','Entrar al panel');link.href = '/';
        empty.append(node('h3','','Entra al panel para abrir el atlas'),node('p','','Al iniciar sesión, vuelve a esta guía.'),link);
        elements.results.replaceChildren(empty);
        elements.count.textContent = 'Hace falta iniciar sesión.';
        elements.date.textContent = 'Fecha del plan disponible al iniciar sesión.';
        data = null; return;
      }
      if (!response.ok) throw Error('unavailable');
      const result = await response.json();
      if (result.status !== 'available' || !Array.isArray(result.profiles) || result.profiles.length !== 7) throw Error('unavailable');
      data = result;
      const date = new Intl.DateTimeFormat('es-PE',{dateStyle:'long',timeStyle:'short',timeZone:'America/Lima'}).format(new Date(result.plannedAt));
      elements.date.textContent = `Plan guardado: ${date} (Lima). Consulta de referencia; no confirma la aplicación del preset.`;
      elements.retry.hidden = true;
      render();
    } catch {
      data = null;
      const empty = node('div','empty');
      empty.append(node('h3','','El atlas no está disponible'),node('p','','No hay un plan completo que se pueda mostrar. Vuelve a consultar en un momento.'));
      elements.results.replaceChildren(empty);
      elements.count.textContent = 'No se muestran datos supuestos.';
      elements.date.textContent = 'No se pudo comprobar la fecha del plan.';
      elements.retry.hidden = false;
    } finally {
      elements.results.setAttribute('aria-busy','false');
      elements.retry.disabled = false;
    }
  }
  elements.filters.addEventListener('submit',event => event.preventDefault());
  elements.class.addEventListener('change',render);
  elements.kind.addEventListener('change',render);
  elements.search.addEventListener('input',render);
  elements.clear.addEventListener('click',() => {elements.search.value = '';elements.kind.value = 'all';render();elements.search.focus();});
  elements.retry.addEventListener('click',load);
  load();
}
