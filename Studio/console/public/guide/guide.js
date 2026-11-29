(() => {
  'use strict';

  const view = document.getElementById('view');
  const searchInput = document.getElementById('guide-search');
  const searchForm = document.getElementById('search-form');
  const searchSubmit = searchForm.querySelector('button[type="submit"]');
  const searchPlaceholder = searchInput.placeholder;
  const menu = document.getElementById('guide-navigation');
  const menuButton = document.getElementById('menu-toggle');
  const PAGE_SIZE = 18;
  const state = { data: null, index: null, timer: null, loading: false, request: 0, provider: 'api' };
  const list = value => Array.isArray(value) ? value : [];
  const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  const text = (value, fallback = '') => typeof value === 'string' || typeof value === 'number' ? String(value) : fallback;
  const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
  const e = value => text(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const norm = value => text(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();
  const fmt = value => number(value) === null ? 'No informado' : value.toLocaleString('es', { maximumFractionDigits: 6 });
  const shorten = (value, length = 170) => text(value).length > length ? `${text(value).slice(0, length - 1)}…` : text(value);
  const yesNo = value => value === true ? 'Sí' : value === false ? 'No' : 'No informado';
  const known = value => value !== null && value !== undefined && value !== '';
  const GROUPS = ['Swords', 'Axes', 'Maces', 'Spears', 'Bows y Crossbows', 'Staffs', 'Shields', 'Helms', 'Armors', 'Pants', 'Gloves', 'Boots', 'Wings y combinaciones', 'Accesorios y Pets', 'Consumibles y Quests', 'Scrolls'];
  // Names follow the existing local variant table, not extra catalog definitions.
  const BOX_NAMES = ['Box of Luck', 'Star of the Sacred Birth', 'Firecracker', 'Heart of Love', 'Olive of Love', 'Silver Medal', 'Gold Medal', 'Box of Heaven', 'Box of Kundun +1', 'Box of Kundun +2', 'Box of Kundun +3', 'Box of Kundun +4', 'Box of Kundun +5', 'Heart of Dark Lord', 'Lucky Blue Pouch', 'Lucky Red Pouch'];
  const isBox = item => item.group === 14 && item.number === 11;
  const isFenrir = item => item.group === 13 && item.number === 37;
  const variantAliases = item => isBox(item) ? BOX_NAMES : isFenrir(item) ? ['Red Fenrir', 'Black Fenrir', 'Blue Fenrir', 'Gold Fenrir', 'GoldFenrir', 'FenrirGold', 'Fenrir dorado'] : [];
  const CATEGORIES = {
    start: { title: 'Comenzar', eyebrow: 'Tu primer paso', intro: '' },
    classes: { title: 'Una clase. Muchas posibilidades.', eyebrow: 'Clases', intro: 'Conoce las familias configuradas, sus evoluciones y las referencias de Skills. Los requisitos de creación dependen de tu cuenta y de la clase.' },
    items: { title: 'Encuentra lo que necesitas.', eyebrow: 'Items y Skills', intro: 'Busca un objeto o un poder y sigue sus conexiones: Shop, NPC, Recipe y reglas de Drop guardadas. Un Item en el catálogo no garantiza su disponibilidad en el juego.' },
    npcs: { title: 'Cada camino tiene un encuentro.', eyebrow: 'NPC y mapas', intro: 'Ubica los NPC, consulta sus Shops y encuentra las coordenadas registradas. Aquí aparecen los mapas con NPC del catálogo, no todos los mapas del mundo.' },
    recipes: { title: 'La siguiente pieza de tu equipo.', eyebrow: 'Recipes', intro: 'Materiales, resultados y NPC de las combinaciones configuradas. Revisa los requisitos y la información de la máquina antes de confirmar una combinación en el juego.' },
    events: { title: 'Prepárate para el desafío.', eyebrow: 'Eventos', intro: 'Horarios UTC, tickets y rangos de Level guardados. Las definiciones activas no anuncian una entrada abierta ahora: las partidas y sus premios siguen pendientes de validar.' },
    quests: { title: 'El siguiente capítulo de tu clase.', eyebrow: 'Evoluciones', intro: 'Quests de primera evolución registradas: NPC, Level mínimo, Zen y materiales. La configuración y las pruebas realizadas se distinguen en cada ficha.' },
    faq: { title: 'Las respuestas, antes de partir.', eyebrow: 'Preguntas frecuentes', intro: 'Lo esencial sobre el mundo, la progresión y el estado actual del proyecto.' },
    status: { title: 'Un mundo en construcción.', eyebrow: 'Estado del proyecto', intro: 'Qué se comprobó, qué está configurado y qué sigue pendiente. Este estado procede de referencias guardadas con fecha.' },
    sources: { title: 'Conoce la procedencia.', eyebrow: 'Fuentes y fechas', intro: 'La guía reúne referencias con distinta fecha y alcance. Una ficha dinámica no significa que todos sus datos provengan del mundo en este instante.' }
  };
  const TYPE_META = {
    class: ['Clase', 'classes', '◇'], item: ['Item', 'items', '✧'], skill: ['Skill', 'items', '✦'],
    npc: ['NPC', 'npcs', '⌖'], map: ['Mapa', 'npcs', '▧'], recipe: ['Recipe', 'recipes', '◈'],
    event: ['Evento', 'events', '♜'], quest: ['Evolución', 'quests', '↑'], faq: ['Pregunta', 'faq', '?'],
    topic: ['Estado del proyecto', 'status', '◌'], drop: ['Regla de Drop', 'items', '⋄']
  };
  const icons = {
    class: '<path d="m15 2 10 6v12l-10 8-10-8V8L15 2Z"/><path d="M15 7v15M9 11l6 5 6-5"/>',
    item: '<path d="m15 2 11 12-11 14L4 14 15 2Z"/><path d="m4 14 11-6 11 6M15 8v20"/>',
    npc: '<circle cx="15" cy="14" r="9"/><path d="M15 1v7m0 12v9M2 14h7m12 0h7m-18 9 5-9 5 9"/>'
  };
  const icon = key => `<svg width="30" height="30" viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="1.1" aria-hidden="true">${icons[key] || icons.item}</svg>`;
  const link = (type, id) => `#/${type}/${encodeURIComponent(text(id))}`;
  const entityKey = (type, id) => `${type}:${text(id)}`;
  const groupName = group => GROUPS[group] || `Grupo ${text(group, 'sin informar')}`;

  function dateLabel(value) {
    const raw = text(value);
    if (!raw) return 'Fecha no disponible';
    const parsed = new Date(raw);
    if (!Number.isFinite(parsed.getTime())) return 'Fecha no disponible';
    const onlyDate = /^\d{4}-\d{2}-\d{2}$/.test(raw);
    const options = { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' };
    if (!onlyDate) Object.assign(options, { hour: '2-digit', minute: '2-digit', hour12: false });
    return `${new Intl.DateTimeFormat('es', options).format(parsed)}${onlyDate ? '' : ' UTC'}`;
  }

  function range(min, max, empty = 'No especificado') {
    if (!known(min) && !known(max)) return empty;
    if (!known(max)) return `Desde ${text(min)}`;
    if (!known(min)) return `Hasta ${text(max)}`;
    return min === max ? text(min) : `${text(min)} a ${text(max)}`;
  }

  function route() {
    const raw = location.hash.replace(/^#\/?/, '') || 'start';
    const divider = raw.indexOf('?');
    const path = (divider < 0 ? raw : raw.slice(0, divider)).replace(/\/$/, '') || 'start';
    let segments;
    try { segments = path.split('/').map(decodeURIComponent); } catch { segments = ['not-found']; }
    return { path, section: segments[0], id: segments.slice(1).join('/'), params: new URLSearchParams(divider < 0 ? '' : raw.slice(divider + 1)) };
  }

  function routeUrl(path, params = new URLSearchParams()) {
    const query = params.toString();
    return `#/${path}${query ? `?${query}` : ''}`;
  }

  function navigate(path, params, { replace = false, focusId = '', caret = null, keepPosition = false } = {}) {
    history[replace ? 'replaceState' : 'pushState'](null, '', routeUrl(path, params));
    render({ focusId, caret, keepPosition });
  }

  function addTo(map, key, value) {
    if (!known(key)) return;
    const id = text(key);
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(value);
  }

  function prepare(data) {
    const acquisition = object(data.acquisition);
    const index = { entities: [], byKey: new Map(), shops: new Map(), drops: new Map(), ingredients: new Map(), results: new Map(), recipeNpcs: new Map(), questsForItem: new Map() };
    const rows = value => list(value).filter(row => row && typeof row === 'object');
    index.items = rows(acquisition.items);
    index.npcs = rows(acquisition.npcs);
    index.recipes = rows(acquisition.recipes);
    index.dropGroups = rows(acquisition.dropGroups);
    index.classes = rows(data.classes);
    index.events = rows(data.events);
    index.quests = rows(data.quests);
    index.faqs = rows(data.faqs);
    index.topics = rows(data.topics);
    index.itemsById = new Map(index.items.map(item => [text(item.id), item]));
    index.itemsByName = new Map();
    for (const item of index.items) {
      addTo(index.itemsByName, norm(item.name), item);
      for (const alias of text(item.name).split(';')) if (norm(alias) !== norm(item.name)) addTo(index.itemsByName, norm(alias), item);
    }
    index.npcsById = new Map(index.npcs.map(npc => [text(npc.id), npc]));
    index.classesByNumber = new Map(index.classes.map(cls => [text(cls.number), cls]));
    const put = (type, id, title, description, row, extra = '') => {
      const entry = { type, id: text(id), title: text(title, 'Sin nombre'), description: text(description), data: row, category: TYPE_META[type][1] };
      entry.search = norm(`${entry.title} ${entry.description} ${extra}`);
      index.entities.push(entry);
      index.byKey.set(entityKey(type, id), entry);
      return entry;
    };
    for (const npc of index.npcs) {
      const stockById = new Map();
      for (const stock of rows(npc.stock)) addTo(stockById, stock.itemId, stock);
      for (const [id, variants] of stockById) addTo(index.shops, id, { npc, variants });
      for (const id of list(npc.recipeIds)) addTo(index.recipeNpcs, id, npc);
      put('npc', npc.id, npc.name, list(npc.locations).map(loc => text(object(loc).map)).filter(Boolean).join(' · ') || 'Ubicación no informada', npc, npc.hasShop ? 'Shop tienda' : '');
    }
    for (const drop of index.dropGroups) {
      for (const id of list(drop.itemIds)) addTo(index.drops, id, drop);
      put('drop', drop.id, drop.name, list(drop.scopes).map(scope => text(scope)).join(' · '), drop, text(drop.monsterRestriction));
    }
    for (const recipe of index.recipes) {
      for (const requirement of rows(object(recipe.settings).requirements)) {
        for (const id of list(requirement.itemIds)) addTo(index.ingredients, id, recipe);
      }
      for (const result of rows(object(recipe.settings).results)) addTo(index.results, result.itemId, recipe);
      const npcNames = (index.recipeNpcs.get(text(recipe.id)) || []).map(npc => text(npc.name)).join(', ');
      const ingredientNames = rows(object(recipe.settings).requirements).flatMap(req => list(req.names)).join(' ');
      put('recipe', recipe.id, recipe.name, npcNames ? `NPC: ${npcNames}` : 'NPC no asociado en esta referencia', recipe, ingredientNames);
    }
    index.quests.forEach((quest, i) => {
      for (const material of rows(quest.materials)) addTo(index.questsForItem, material.itemId, { quest, id: i });
      const cls = index.classesByNumber.get(text(quest.classNumber));
      put('quest', i, quest.name, `${text(cls?.name, 'Clase no informada')} · Level ${text(quest.minimumLevel, '?')} · ${text(quest.npc)}`, quest, rows(quest.materials).map(m => text(m.name)).join(' '));
    });
    for (const item of index.items) {
      const sources = [];
      if (index.shops.has(text(item.id))) sources.push('Shop');
      if (item.dropsFromMonsters === true || index.drops.has(text(item.id))) sources.push('Drop');
      if (index.results.has(text(item.id))) sources.push('Recipe');
      const variantNote = isBox(item) ? ' · Incluye variantes Box of Kundun +1 a +5' : isFenrir(item) ? ' · Variantes Red / Black / Blue / Gold por Options' : '';
      put('item', item.id, item.name, `${groupName(item.group)}${sources.length ? ` · ${sources.join(' / ')} configurado` : ' · Adquisición no asociada'}${variantNote}`, item, `${text(object(item.skill).name)} ${text(item.group)}-${text(item.number)} ${variantAliases(item).join(' ')}`);
    }
    const skills = new Map();
    const getSkill = name => {
      if (!text(name)) return null;
      const key = norm(name);
      if (!skills.has(key)) skills.set(key, { name: text(name), references: [], items: [] });
      return skills.get(key);
    };
    index.classes.forEach((cls, i) => {
      put('class', known(cls.number) ? cls.number : i, cls.name, cls.role, cls, `${text(cls.description)} ${text(cls.progression)}`);
      for (const reference of rows(cls.referenceSkills)) getSkill(reference.name)?.references.push({ cls, reference });
    });
    for (const item of index.items) getSkill(object(item.skill).name)?.items.push(item);
    for (const skill of skills.values()) put('skill', skill.name, skill.name, skill.references.length ? skill.references.map(ref => text(ref.cls.name)).join(' · ') : 'Skill asociado a Items de la configuración', skill, skill.references.map(ref => text(ref.reference.learnItem)).join(' '));
    index.skills = [...skills.values()];
    let mapRows = rows(data.maps);
    if (!mapRows.length) mapRows = [...new Set(index.npcs.flatMap(npc => rows(npc.locations).map(loc => text(loc.map))).filter(Boolean))].map(name => ({ name }));
    index.maps = mapRows;
    index.mapsByName = new Map();
    for (const map of mapRows) {
      index.mapsByName.set(norm(map.name), map);
      const npcs = index.npcs.filter(npc => rows(npc.locations).some(loc => norm(loc.map) === norm(map.name)));
      put('map', map.name, map.name, `${npcs.length} NPC con ubicaciones registradas`, map, npcs.map(npc => text(npc.name)).join(' '));
    }
    index.events.forEach((event, i) => put('event', text(event.type, String(i)), event.name, `${list(event.timesUtc).length} horarios UTC guardados · Partidas por validar`, event, rows(event.definitions).map(def => text(def.ticket)).join(' ')));
    index.faqs.forEach((faq, i) => put('faq', i, faq.question, faq.answer, faq, faq.category));
    index.topics.forEach((topic, i) => put('topic', text(topic.id, String(i)), topic.title, topic.description, topic, topic.status));
    return index;
  }

  function pageRows(rows, r, limit = PAGE_SIZE, key = 'page') {
    const pages = Math.max(1, Math.ceil(rows.length / limit));
    const requested = Number.parseInt(r.params.get(key) || '1', 10);
    const page = Math.min(pages, Math.max(1, Number.isFinite(requested) ? requested : 1));
    const start = (page - 1) * limit;
    return { rows: rows.slice(start, start + limit), page, pages, total: rows.length, start: start + 1, end: Math.min(start + limit, rows.length), key };
  }

  function pagination(page, r) {
    if (page.pages < 2) return '';
    const target = p => { const params = new URLSearchParams(r.params); params.set(page.key, p); return routeUrl(r.path, params); };
    return `<nav class="pagination" aria-label="Páginas de resultados">${page.page > 1 ? `<a href="${e(target(page.page - 1))}" rel="prev">← Anterior</a>` : '<span class="disabled" aria-disabled="true">← Anterior</span>'}<span class="page-position">Página ${page.page} de ${page.pages}</span>${page.page < page.pages ? `<a href="${e(target(page.page + 1))}" rel="next">Siguiente →</a>` : '<span class="disabled" aria-disabled="true">Siguiente →</span>'}</nav>`;
  }

  function resultCount(page, noun = 'referencias') {
    return `<p class="result-count">${page.total ? `${page.start} a ${page.end} de ${fmt(page.total)}` : '0'} ${e(noun)}</p>`;
  }

  function tag(value, tone = '') { return `<span class="tag ${tone}">${e(value)}</span>`; }
  function tags(values) { return `<div class="tag-row">${values.filter(Boolean).join('')}</div>`; }
  function notice(content) { return `<div class="notice">${content}</div>`; }
  function factList(pairs) { return `<dl class="facts">${pairs.map(([name, value]) => `<div><dt>${e(name)}</dt><dd>${value}</dd></div>`).join('')}</dl>`; }
  function infoPanel(title, content) { return `<section class="info-panel"><h2>${e(title)}</h2>${content}</section>`; }
  function block(title, content) { return `<section class="detail-block"><h2>${e(title)}</h2>${content}</section>`; }
  function inlineLink(type, id, label) { return `<a class="inline-link" href="${e(link(type, id))}">${e(label)}</a>`; }
  function linkList(entries, empty = 'Sin asociaciones en esta referencia.') {
    if (!entries.length) return `<p class="intro">${e(empty)}</p>`;
    return `<ul class="related-links">${entries.map(entry => `<li><a href="${e(link(entry.type, entry.id))}"><span>${e(entry.title)}${entry.detail ? `<small>${e(entry.detail)}</small>` : ''}</span><span class="link-arrow" aria-hidden="true">↗</span></a></li>`).join('')}</ul>`;
  }
  function unique(rows, id = row => text(row.id)) { return [...new Map(rows.map(row => [id(row), row])).values()]; }
  function recipeLinks(rows) { return linkList(unique(rows).map(recipe => ({ type: 'recipe', id: recipe.id, title: recipe.name, detail: recipe.customHandler ? 'Con lógica adicional configurada' : 'Materiales y resultados guardados' }))); }
  function itemLinks(rows) { return linkList(unique(rows).map(item => ({ type: 'item', id: item.id, title: item.name, detail: groupName(item.group) }))); }

  function source(kind) {
    const sources = list(state.data.sources);
    const needle = { catalog: 'adquisici', events: 'eventos', quests: 'evoluci', project: 'proyecto' }[kind] || 'proyecto';
    return sources.find(row => norm(object(row).name).includes(needle)) || {};
  }

  function provenance(kind = 'catalog', extra = '', observedAt = '') {
    const row = source(kind);
    const fallback = kind === 'catalog' ? object(state.data.acquisition).observedAtUtc : '';
    return `<aside class="provenance" aria-label="Procedencia de esta ficha"><p class="eyebrow">Referencia con fecha</p><p><strong>${e(text(row.name, 'Archivo de la guía'))}</strong> · ${e(dateLabel(observedAt || row.date || fallback))}</p><p>${e(text(row.limits, 'Referencia guardada; disponibilidad en juego no verificada.'))}${extra ? ` ${e(extra)}` : ''}</p><p><a href="#/sources">Consultar todas las fuentes y sus límites ↗</a></p></aside>`;
  }

  function heading(title, eyebrow, intro = '', breadcrumb = '') {
    return `<header class="page-heading">${breadcrumb}<p class="eyebrow">${e(eyebrow)}</p><h1 id="page-title" tabindex="-1">${e(title)}</h1>${intro ? `<p class="intro">${e(intro)}</p>` : ''}</header>`;
  }
  function categoryHeading(section) { const meta = CATEGORIES[section]; return heading(meta.title, meta.eyebrow, meta.intro); }
  function breadcrumbs(category, title) { return `<nav class="breadcrumbs" aria-label="Ruta de la ficha"><a href="#/start">Guía</a><span aria-hidden="true">/</span><a href="#/${e(category)}">${e(CATEGORIES[category]?.eyebrow || category)}</a><span aria-hidden="true">/</span><span>${e(shorten(title, 70))}</span></nav>`; }
  function detailHeading(entry, intro = '') { return heading(entry.title, TYPE_META[entry.type][0], intro, breadcrumbs(entry.category, entry.title)); }
  function empty(title = 'No encontramos esa referencia.', message = 'Prueba con otra parte del nombre o quita algún filtro.') {
    return `<div class="empty-state"><span class="eyebrow">Un camino por explorar</span><h2>${e(title)}</h2><p>${e(message)}</p><a class="text-link" href="#/items">Abrir Items y Skills <span aria-hidden="true">→</span></a></div>`;
  }

  function resultRow(entry) {
    const [label, , glyph] = TYPE_META[entry.type];
    return `<a class="result-row" href="${e(link(entry.type, entry.id))}"><span class="result-glyph" aria-hidden="true">${glyph}</span><span><span class="eyebrow">${e(label)}</span><h2>${e(entry.title)}</h2><p>${e(shorten(entry.description))}</p></span><span class="result-arrow" aria-hidden="true">↗</span></a>`;
  }

  function resultList(entries, r, noun = 'referencias') {
    const page = pageRows(entries, r);
    return resultCount(page, noun) + (page.total ? `<div class="results-list">${page.rows.map(resultRow).join('')}</div>${pagination(page, r)}` : empty());
  }

  function selectFilter(name, label, options, selected) {
    return `<div class="filter-control"><label for="filter-${e(name)}">${e(label)}</label><select id="filter-${e(name)}" data-filter="${e(name)}">${options.map(([value, title]) => `<option value="${e(value)}"${text(selected) === text(value) ? ' selected' : ''}>${e(title)}</option>`).join('')}</select></div>`;
  }

  function textFilter(name, label, placeholder, value) {
    return `<div class="filter-control search-filter"><label for="filter-${e(name)}">${e(label)}</label><input id="filter-${e(name)}" data-filter="${e(name)}" type="search" maxlength="120" placeholder="${e(placeholder)}" value="${e(value)}"></div>`;
  }

  function match(entry, query) {
    const normalized = norm(query);
    if (normalized.split(/\s+/).filter(Boolean).every(word => entry.search.includes(word))) return true;
    // A secondary title-only comparison tolerates omitted spaces without joining unrelated fields.
    return norm(entry.title).replace(/\s+/g, '').includes(normalized.replace(/\s+/g, ''));
  }

  function worldCard() {
    const overview = object(state.data.overview);
    const rates = object(overview.ratesSource);
    const rate = value => number(value) === null ? 'N/D' : `${fmt(value)}×`;
    const rateLabel = rates.kind === 'persisted-read' ? 'Rates globales consultados' : rates.status === 'unavailable' || rates.kind === 'unavailable' ? 'Rates no disponibles' : 'Rates de revisión guardada';
    return `<aside class="world-card" aria-label="Configuración del mundo"><div class="world-top"><div><p class="eyebrow">El mundo, en contexto</p><h2>${e(text(overview.season, 'MU'))}</h2></div><span class="world-seal">${icon('class')}</span></div><dl class="world-stats"><div><dt>EXP global</dt><dd>${e(rate(overview.experienceRate))}</dd></div><div><dt>Master EXP global</dt><dd>${e(rate(overview.masterExperienceRate))}</dd></div><div><dt>Level máximo</dt><dd>${e(known(overview.levelCap) ? overview.levelCap : 'N/D')}</dd></div><div><dt>Party</dt><dd>${e(known(overview.partySize) ? overview.partySize : 'N/D')} <small>jugadores</small></dd></div></dl><div class="world-foot"><p>${e(rateLabel)}<br>${e(dateLabel(rates.date))}</p><p>El multiplicador de canal no está incluido en los rates globales. <a href="#/sources">Ver alcance ↗</a></p></div></aside>`;
  }

  function statusItems(rows) {
    return `<div class="status-list">${rows.map(topic => `<article class="status-item"><header><h3>${e(topic.title)}</h3>${tag(topic.status, topic.status === 'comprobado' ? '' : topic.status === 'pendiente' || topic.status === 'desactivado' ? 'muted' : 'gold')}</header><p>${e(topic.description)}</p></article>`).join('')}</div>`;
  }

  function startPage() {
    return `<section class="hero"><div class="hero-copy"><p class="eyebrow">Archivo del viajero · ${e(text(object(state.data.overview).season, 'MU'))}</p><h1 id="page-title" tabindex="-1">Conoce el mundo.<br><em>Encuentra<br>tu camino.</em></h1><p class="hero-intro">Desde tu primera clase hasta la siguiente pieza de Equipment. Una guía para saber qué buscar, a quién visitar y qué necesitas antes de partir.</p><div class="button-row"><a class="button button-primary" href="#/items">Explorar Items y Skills <span aria-hidden="true">↗</span></a><a class="text-link" href="#/classes">Conocer las clases <span aria-hidden="true">→</span></a></div></div>${worldCard()}</section>
      <section class="section"><div class="section-heading"><div><p class="eyebrow">Empieza por lo que buscas</p><h2>Traza tu próxima ruta.</h2></div><a href="#/faq">¿Tienes una duda? ↗</a></div><div class="route-grid"><a class="route-card" href="#/classes"><span class="route-icon">${icon('class')}</span><span class="route-index">I</span><h3>Tu clase</h3><p>Familias, evoluciones y Skills de referencia para conocer tus opciones.</p><span class="route-action">Conocer las clases <span aria-hidden="true">↗</span></span></a><a class="route-card" href="#/items"><span class="route-icon">${icon('item')}</span><span class="route-index">II</span><h3>Tu siguiente Item</h3><p>Conecta cada objeto con Shops, Recipes y reglas de Drop guardadas.</p><span class="route-action">Abrir el catálogo <span aria-hidden="true">↗</span></span></a><a class="route-card" href="#/npcs"><span class="route-icon">${icon('npc')}</span><span class="route-index">III</span><h3>Tu destino</h3><p>Encuentra al NPC que necesitas y consulta sus coordenadas.</p><span class="route-action">Explorar NPC y mapas <span aria-hidden="true">↗</span></span></a></div></section>
      <section class="section begin-section"><div class="section-heading"><p class="eyebrow">Antes de salir de ciudad</p><h2>Todo comienza con un primer paso.</h2><p class="intro">Este proyecto está en etapa local. El acceso desde otras casas sigue pendiente.</p></div><ol class="steps"><li><div><h3>Prepara tu acceso al mundo</h3><p>Solicita una cuenta al administrador y usa el cliente web o MuMain de la PC del proyecto. Ambos conectan al mismo Server 0.</p></div></li><li><div><h3>Conoce los requisitos de tu personaje</h3><p>Consulta <a href="#/classes">Clases</a> y <a href="#/quests">Evoluciones</a>. Una familia configurada no implica que tu cuenta ya pueda crearla.</p></div></li><li><div><h3>Busca tu objeto antes de comprar o combinar</h3><p>Revisa el NPC, el Level y la variante. Un Scroll u Orb se usa dentro del juego: obtenerlo no aprende el Skill automáticamente.</p></div></li></ol></section>
      <section class="section"><div class="section-heading"><div><p class="eyebrow">Lo que sabemos hoy</p><h2>Un archivo con contexto.</h2></div><a href="#/status">Ver estado completo ↗</a></div>${statusItems(state.index.topics.slice(0, 4))}</section>${provenance('project')}`;
  }

  function classesPage() {
    const cards = state.index.entities.filter(entry => entry.type === 'class').map(entry => {
      const initials = entry.title.split(' ').map(word => word[0] || '').join('').slice(0, 2);
      return `<a class="catalog-card class-card" href="${e(link('class', entry.id))}"><span class="class-sigil" aria-hidden="true"><span>${e(initials)}</span></span><span class="eyebrow">Familia configurada</span><h2>${e(entry.title)}</h2><p>${e(entry.description)}</p><span class="card-foot"><span>Explorar clase y Skills</span><span aria-hidden="true">↗</span></span></a>`;
    });
    return categoryHeading('classes') + `<div class="catalog-grid">${cards.join('')}</div>` + provenance('project', 'Los Skills asociados proceden de requisitos guardados; no describen una build ni adquisición natural.');
  }

  function itemsPage(r) {
    const kind = r.params.get('kind') || 'all';
    const group = r.params.get('group') || 'all';
    const acquisition = r.params.get('source') || 'all';
    const query = r.params.get('q') || '';
    let entries = state.index.entities.filter(entry => entry.type === 'item' || entry.type === 'skill');
    if (kind !== 'all') entries = entries.filter(entry => entry.type === kind);
    if (group !== 'all') entries = entries.filter(entry => entry.type === 'item' && text(entry.data.group) === group);
    if (acquisition !== 'all') entries = entries.filter(entry => entry.type === 'item' && (acquisition === 'shop' ? state.index.shops.has(entry.id) : acquisition === 'recipe' ? state.index.results.has(entry.id) : acquisition === 'drop' && (entry.data.dropsFromMonsters === true || state.index.drops.has(entry.id))));
    entries = entries.filter(entry => match(entry, query));
    const groups = [...new Set(state.index.items.map(item => item.group))].sort((a, b) => a - b).map(group => [text(group), groupName(group)]);
    const filters = `<div class="toolbar">${textFilter('q', 'Dentro de Items y Skills', 'Nombre del Item o Skill', query)}${selectFilter('kind', 'Tipo', [['all', 'Items y Skills'], ['item', 'Sólo Items'], ['skill', 'Sólo Skills']], kind)}${selectFilter('group', 'Grupo de Item', [['all', 'Todos los grupos'], ...groups], group)}${selectFilter('source', 'Adquisición de Item', [['all', 'Todas las referencias'], ['shop', 'Shop configurado'], ['drop', 'Drop configurado'], ['recipe', 'Resultado de Recipe']], acquisition)}</div>`;
    const unavailable = object(state.data.acquisition).status !== 'available' ? notice('El catálogo de adquisición no está disponible completo en esta respuesta. Las asociaciones ausentes no se interpretan como imposibles.') : '';
    return categoryHeading('items') + unavailable + filters + resultList(entries, r, 'Items y Skills') + provenance();
  }

  function genericCatalog(section, type, r) {
    const query = r.params.get('q') || '';
    let entries = state.index.entities.filter(entry => entry.type === type && match(entry, query));
    if (section === 'npcs') {
      const kind = r.params.get('kind') || 'all';
      entries = state.index.entities.filter(entry => ['npc', 'map'].includes(entry.type) && (kind === 'all' || entry.type === kind) && match(entry, query));
    }
    const filter = `<div class="toolbar">${textFilter('q', 'Buscar en esta categoría', section === 'npcs' ? 'NPC o nombre de mapa' : 'Nombre o material', query)}${section === 'npcs' ? selectFilter('kind', 'Mostrar', [['all', 'NPC y mapas'], ['npc', 'Sólo NPC'], ['map', 'Sólo mapas']], r.params.get('kind') || 'all') : ''}</div>`;
    return categoryHeading(section) + filter + resultList(entries, r) + provenance(section === 'quests' ? 'quests' : 'catalog');
  }

  function searchPage(r) {
    const query = (r.params.get('q') || '').slice(0, 120);
    const category = r.params.get('category') || 'all';
    const intro = query ? `Referencias que contienen «${query}». Abre una ficha para ver requisitos, asociaciones y procedencia.` : 'Busca un Item, un Skill, un NPC, un mapa o una pregunta. Puedes escribir sólo una parte del nombre.';
    const filters = `<div class="toolbar">${selectFilter('category', 'Categoría de resultados', [['all', 'Toda la guía'], ...['classes', 'items', 'npcs', 'recipes', 'events', 'quests', 'faq', 'status'].map(key => [key, CATEGORIES[key].eyebrow])], category)}</div>`;
    if (!norm(query)) return heading('¿Qué estás buscando?', 'Búsqueda global', intro) + filters + empty('Empieza con un nombre.', 'Por ejemplo: Fire Ball, Jewel of Chaos, Lorencia o Helper.');
    const entries = state.index.entities.filter(entry => (category === 'all' || entry.category === category) && match(entry, query));
    const words = norm(query);
    const rank = entry => norm(entry.title) === words ? 0 : norm(entry.title).startsWith(words) ? 1 : norm(entry.title).includes(words) ? 2 : 3;
    entries.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'es'));
    return heading('Sigue la pista.', 'Búsqueda global', intro) + filters + resultList(entries, r) + provenance('project', 'Cada ficha conserva la fuente y fecha propias de su categoría.');
  }

  function requirementPills(requirements) {
    const rows = list(requirements).filter(row => row && typeof row === 'object');
    return rows.length ? `<span class="requirements">${rows.map(row => `<span>${e(row.attribute)} ≥ ${e(text(row.minimum, '?'))}</span>`).join('')}</span>` : '<span>Sin requisitos en esta referencia</span>';
  }

  function itemsNamed(name) { return state.index.itemsByName.get(norm(name)) || []; }
  function itemNameLinks(name) {
    const found = itemsNamed(name);
    return found.length ? found.map(item => inlineLink('item', item.id, item.name)).join(' / ') : `${e(text(name, 'No informado'))}<small>Sin Item asociado en este catálogo</small>`;
  }

  function classDetail(entry) {
    const cls = entry.data;
    const progression = text(cls.progression).split('→').map(name => name.trim()).filter(Boolean);
    const timeline = progression.length ? `<div class="timeline">${progression.map((name, i) => `${i ? '<span class="timeline-arrow" aria-hidden="true">→</span>' : ''}<div class="timeline-node"><span>${i === 0 ? 'Familia de origen' : `Evolución ${i}`}</span><strong>${e(name)}</strong></div>`).join('')}</div>` : '<p class="intro">Progresión no informada.</p>';
    const skills = list(cls.referenceSkills).filter(row => row && typeof row === 'object');
    const table = skills.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Skills de referencia de ${e(entry.title)}"><table><caption>Skills del plan de referencia guardado</caption><thead><tr><th scope="col">Skill y objeto asociado</th><th scope="col">Para aprender</th><th scope="col">Para usar</th></tr></thead><tbody>${skills.map(skill => `<tr><td>${inlineLink('skill', skill.name, skill.name)}<small>${itemNameLinks(skill.learnItem)}</small></td><td>${requirementPills(skill.learnRequirements)}</td><td>${requirementPills(skill.useRequirements)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="intro">No hay Skills de referencia para esta familia.</p>';
    const quests = state.index.entities.filter(row => row.type === 'quest' && text(row.data.classNumber) === text(cls.number));
    return detailHeading(entry, text(cls.description)) + block('Tu línea de evolución', timeline) + notice(e(text(cls.creationNote, 'Los requisitos de creación y evolución deben comprobarse en el juego.'))) + block('Explora sus Skills', table + notice(`<strong>Origen de la selección.</strong> ${e(text(cls.referenceNote, 'Skills del plan QA200 guardado. No es una recomendación de build ni demuestra adquisición natural.'))}`)) + block('Quests documentadas', linkList(quests.map(quest => ({ type: 'quest', id: quest.id, title: quest.title, detail: `Level mínimo ${text(quest.data.minimumLevel, '?')}` })), 'No hay Quests de evolución asociadas a esta familia en esta proyección. Esto no demuestra que no existan otras rutas.')) + provenance('project');
  }

  function locationLines(locations, mapFilter = '') {
    const rows = list(locations).filter(loc => loc && typeof loc === 'object' && (!mapFilter || norm(loc.map) === norm(mapFilter)));
    if (!rows.length) return '<p class="intro">Ubicación no informada en esta referencia.</p>';
    return rows.map(loc => {
      const map = state.index.mapsByName.get(norm(loc.map));
      const mapLabel = map ? inlineLink('map', map.name, loc.map) : e(text(loc.map, 'Mapa no informado'));
      const start = `${text(loc.x1, '?')}, ${text(loc.y1, '?')}`;
      const hasEnd = known(loc.x2) && known(loc.y2) && (loc.x1 !== loc.x2 || loc.y1 !== loc.y2);
      const end = hasEnd ? ` a ${text(loc.x2)}, ${text(loc.y2)}` : '';
      return `<div class="location-line"><span>${mapLabel}</span><span class="coordinates"><strong>X, Y</strong> ${e(start + end)}</span></div><div class="location-meta">${known(loc.quantity) ? `<span>Cantidad: ${e(loc.quantity)}</span>` : ''}${known(loc.trigger) ? `<span>Aparición: ${e(loc.trigger === 'Automatic' ? 'Automática' : loc.trigger)}</span>` : ''}${known(loc.mapActive) ? `<span>Mapa ${loc.mapActive ? 'activo' : 'inactivo'} en configuración</span>` : ''}</div>`;
    }).join('');
  }

  function shopCards(item) {
    const shops = state.index.shops.get(text(item.id)) || [];
    if (!shops.length) return '<p class="intro">No se encontró un Shop con este Item en la referencia guardada.</p>';
    return shops.map(({ npc, variants }) => `<article class="location-card"><h3>${inlineLink('npc', npc.id, npc.name)} ${npc.active === false ? tag('NPC inactivo', 'warning') : ''}</h3>${locationLines(npc.locations)}<p class="variant">Variantes guardadas: ${variants.map(variant => `Level +${e(text(variant.level, '?'))}${variant.hasSkill === true ? ' · con Skill' : variant.hasSkill === false ? ' · sin Skill' : ''}`).join(' / ')}</p></article>`).join('') + '<p class="intro">El precio no forma parte de esta guía. Consúltalo en el Shop del juego.</p>';
  }

  function dropScopeSummary(drop) {
    const scopes = list(drop.scopes).map(scope => text(scope)).filter(Boolean);
    if (!scopes.length) return 'Ámbitos no informados en esta referencia.';
    const maps = scopes.filter(scope => /^Mapa:\s*/i.test(scope)).map(scope => scope.replace(/^Mapa:\s*/i, ''));
    const other = scopes.filter(scope => !/^Mapa:\s*/i.test(scope));
    const preview = maps.length
      ? [...other.slice(0, 1), `${maps.length} ${maps.length === 1 ? 'mapa' : 'mapas'}: ${maps.slice(0, 3).join(', ')}${maps.length > 3 ? '…' : ''}`]
      : other.slice(0, 3);
    return shorten(`${scopes.length} ${scopes.length === 1 ? 'ámbito registrado' : 'ámbitos registrados'} · ${preview.join(' · ')}`, 160);
  }

  function dropLinks(item) {
    const rules = state.index.drops.get(text(item.id)) || [];
    if (!rules.length) return '<p class="intro">Sin grupos de Drop que nombren explícitamente este Item. Pueden existir reglas generales que no enumeren cada objeto.</p>';
    return `<ul class="drop-references">${rules.map(drop => `<li><div class="drop-reference-copy"><h3>${e(shorten(drop.name, 160))}</h3><p class="drop-reference-summary">${e(dropScopeSummary(drop))}</p></div><a href="${e(link('drop', drop.id))}" aria-label="Ver regla: ${e(shorten(drop.name, 100))}">Ver regla <span aria-hidden="true">↗</span></a></li>`).join('')}</ul>`;
  }

  function itemDetail(entry) {
    const item = entry.data;
    const outputs = state.index.results.get(entry.id) || [];
    const inputs = state.index.ingredients.get(entry.id) || [];
    const relatedQuests = state.index.questsForItem.get(entry.id) || [];
    const skill = object(item.skill);
    const skillRefs = state.index.skills.filter(row => row.references.some(ref => itemsNamed(ref.reference.learnItem).some(found => text(found.id) === entry.id)));
    const definition = factList([
      ['Grupo', e(groupName(item.group))], ['Identificación', e(`${text(item.group, '?')}-${text(item.number, '?')}`)],
      ['Drop de monstruos', e(item.dropsFromMonsters === true ? 'Habilitado en definición' : item.dropsFromMonsters === false ? 'No habilitado en definición' : 'No informado')],
      ['Drop Level del Item', e(known(item.dropLevel) ? item.dropLevel : 'No informado')], ['Drop Level máximo', e(known(item.maximumDropLevel) ? item.maximumDropLevel : 'No informado')],
      ...(skill.name ? [['Skill asociado', inlineLink('skill', skill.name, skill.name)]] : [])
    ]);
    const sameGroup = state.index.items.filter(other => other.group === item.group && text(other.id) !== entry.id).slice(0, 4);
    let variants = '';
    if (isBox(item)) variants = block('Un Item, distintas variantes', '<p>El nombre de definición es Box of Luck. Su Level identifica estas variantes; los Levels 8 a 12 corresponden a Box of Kundun +1 a +5.</p><div class="table-scroll"><table><caption>Tabla de variantes revisada, 01 nov 2026</caption><thead><tr><th scope="col">Level del Item</th><th scope="col">Nombre de la variante</th></tr></thead><tbody>' + BOX_NAMES.map((name, level) => `<tr><td>${level}</td><td>${e(name)}</td></tr>`).join('') + '</tbody></table></div>' + notice('Fuente: definición SeasonSix de Box of Luck y tabla de variantes del panel local. Son nombres de una misma definición, no 16 nuevos Items. La tabla no garantiza obtención ni premios.'));
    if (isFenrir(item)) variants = block('Red, Black, Blue y Gold', '<p>Estas variantes pertenecen a Horn of Fenrir y se distinguen por Options. El Level no selecciona el color.</p>' + tags(['Red', 'Black', 'Blue', 'Gold'].map(name => tag(`${name} Fenrir`, 'gold'))) + notice('Fuente: variantes verificadas del panel local, revisadas el 01 nov 2026. Los nombres se incluyen como alias de búsqueda; no prueban una Recipe, un Drop ni acceso a Gold Fenrir.'));
    return detailHeading(entry, 'Consulta sus fuentes de adquisición configuradas y las referencias que utilizan este Item.') + tags([tag(groupName(item.group), 'gold'), state.index.shops.has(entry.id) && tag('Shop configurado'), outputs.length && tag('Resultado de Recipe'), (item.dropsFromMonsters === true || state.index.drops.has(entry.id)) && tag('Drop configurado')]) + '<div class="section detail-grid"><div>' + variants + block('Dónde buscarlo', shopCards(item)) + block('Reglas de Drop asociadas', dropLinks(item) + notice('Las reglas registradas no garantizan un Drop. El Drop Level pertenece a la definición del Item; no identifica por sí solo un monstruo, mapa ni probabilidad final.')) + (outputs.length ? block('Recipes que lo producen', recipeLinks(outputs)) : '') + (inputs.length ? block('Se utiliza en estas Recipes', recipeLinks(inputs)) : '') + (relatedQuests.length ? block('Material de evolución', linkList(relatedQuests.map(row => ({ type: 'quest', id: row.id, title: row.quest.name, detail: `NPC: ${text(row.quest.npc)}` })))) : '') + (skillRefs.length ? block('Skills de referencia relacionados', linkList(skillRefs.map(row => ({ type: 'skill', id: row.name, title: row.name, detail: 'Objeto indicado para aprender en el plan de referencia' }))) + notice('Recibir el Item no aprende automáticamente un Skill. Verifica clase y requisitos y úsalo dentro del juego.')) : '') + '</div><aside class="detail-aside">' + infoPanel('La definición del Item', definition) + infoPanel('Del mismo grupo', itemLinks(sameGroup)) + '</aside></div>' + provenance('catalog', 'Las coincidencias de Recipes y Quests muestran IDs explícitos. Una regla genérica o lógica adicional puede no enumerar cada Item.');
  }

  function skillDetail(entry) {
    const skill = entry.data;
    const refs = skill.references;
    const learning = refs.length ? refs.map(({ cls, reference }) => `<section class="location-card"><h3>${inlineLink('class', cls.number, cls.name)}</h3>${factList([['Objeto de referencia', itemNameLinks(reference.learnItem)], ['Para aprender', requirementPills(reference.learnRequirements)], ['Para usar', requirementPills(reference.useRequirements)]])}</section>`).join('') : '<p class="intro">Este Skill aparece en la definición de Items, pero no tiene requisitos de aprendizaje en la selección QA guardada.</p>';
    const learnItems = unique(refs.flatMap(ref => itemsNamed(ref.reference.learnItem)));
    return detailHeading(entry, 'Sigue el objeto asociado para consultar Shops, NPC y reglas de adquisición.') + block('Clases y requisitos de referencia', learning) + notice('<strong>Referencia de Skills, no build.</strong> La selección por clase procede de un plan QA200 guardado. No es un listado exhaustivo de Skills, no demuestra adquisición natural y puede omitir condiciones del juego.') + (learnItems.length ? block('Dónde conseguir su Scroll u Orb', itemLinks(learnItems)) : '') + (skill.items.length ? block('Items con este Skill en su definición', itemLinks(skill.items)) : '') + provenance('project', 'Un Skill asociado a un arma no significa que ese arma sea un Scroll de aprendizaje. La ficha del Item conserva la fuente de adquisición.');
  }

  function npcDetail(entry, r) {
    const npc = entry.data;
    const query = r.params.get('stockq') || '';
    const stock = list(npc.stock).filter(row => row && typeof row === 'object' && norm(row.name).includes(norm(query)));
    const page = pageRows(stock, r, 16, 'stockpage');
    const stockTable = page.total ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Items del Shop"><table><caption>Stock guardado de ${e(npc.name)}</caption><thead><tr><th scope="col">Item</th><th scope="col">Level</th><th scope="col">Skill</th></tr></thead><tbody>${page.rows.map(row => `<tr><td>${state.index.itemsById.has(text(row.itemId)) ? inlineLink('item', row.itemId, row.name) : e(row.name)}</td><td>+${e(text(row.level, '?'))}</td><td>${e(yesNo(row.hasSkill))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="intro">Sin Items que mostrar para esta consulta.</p>';
    const recipes = state.index.recipes.filter(recipe => list(npc.recipeIds).some(id => text(id) === text(recipe.id)));
    return detailHeading(entry, npc.hasShop ? 'Shop, ubicaciones y servicios asociados en la configuración guardada.' : 'Ubicaciones y asociaciones documentadas para este NPC.') + tags([tag(npc.active === true ? 'Activo en configuración' : npc.active === false ? 'Inactivo en configuración' : 'Estado sin informar', npc.active === false ? 'warning' : 'gold'), tag(npc.hasShop === true ? 'Shop configurado' : 'Sin Shop en esta definición', 'muted')]) + `<div class="section detail-grid"><div>${block('Dónde encontrarlo', `<div class="location-card">${locationLines(npc.locations)}</div>`)}${npc.hasShop || list(npc.stock).length ? block('Su Shop', `<div class="toolbar">${textFilter('stockq', 'Buscar en este Shop', 'Nombre del Item', query)}</div>${resultCount(page, 'variantes')}${stockTable}${pagination(page, r)}<p class="intro">Precios y existencias actuales no están incluidos. Comprueba la variante en el juego.</p>${number(npc.unresolvedStock) > 0 ? notice(`${e(npc.unresolvedStock)} entradas de stock no pudieron asociarse al catálogo.`) : ''}`) : ''}</div><aside class="detail-aside">${infoPanel('Recipes asociadas', recipeLinks(recipes))}${infoPanel('Sobre su disponibilidad', '<p class="intro">«Activo» describe un campo guardado. Las ubicaciones, triggers y el mapa condicionan su aparición; esta ficha no observa al NPC en el mundo actual.</p>')}</aside></div>${provenance()}`;
  }

  function mapDetail(entry) {
    const npcs = state.index.npcs.filter(npc => list(npc.locations).some(loc => norm(object(loc).map) === norm(entry.title)));
    return detailHeading(entry, 'Coordenadas documentadas de los NPC de este mapa.') + notice(e(text(entry.data.source, 'Sólo incluye mapas presentes en las ubicaciones de NPC del catálogo; no es un atlas completo de terreno o monstruos.'))) + block(`${npcs.length} NPC con ubicaciones registradas`, npcs.map(npc => `<article class="location-card"><h3>${inlineLink('npc', npc.id, npc.name)} ${npc.hasShop ? tag('Shop') : ''}</h3>${locationLines(npc.locations, entry.title)}</article>`).join('') || '<p class="intro">Sin ubicaciones registradas.</p>') + provenance();
  }

  function materialNames(requirement) {
    const ids = list(requirement.itemIds);
    const names = list(requirement.names);
    if (ids.length) return ids.map((id, i) => {
      const item = state.index.itemsById.get(text(id));
      return item ? inlineLink('item', item.id, item.name) : e(text(names[i], 'Item no asociado'));
    }).join('<br>');
    return names.length ? names.map(name => e(name)).join('<br>') : 'Regla de tipo u Options; Items no enumerados';
  }

  function outcome(value) {
    return { Disappear: 'Se consume', Remain: 'Se conserva', Downgrade: 'Disminuye el Level' }[text(value)] || text(value, 'No informado');
  }

  function recipeDetail(entry) {
    const recipe = entry.data;
    const settings = object(recipe.settings);
    const requirements = list(settings.requirements).filter(row => row && typeof row === 'object');
    const results = list(settings.results).filter(row => row && typeof row === 'object');
    const materials = requirements.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Materiales de la Recipe"><table><caption>Requisitos guardados de la combinación</caption><thead><tr><th scope="col">Material o alternativas</th><th scope="col">Cantidad y Level</th><th scope="col">Al combinar</th></tr></thead><tbody>${requirements.map(req => `<tr><td>${materialNames(req)}${list(req.options).length ? `<small>Options: ${list(req.options).map(value => e(value)).join(', ')}</small>` : ''}</td><td>Cantidad: ${e(range(req.minimumAmount, req.maximumAmount))}<small>Level: ${e(range(req.minimumLevel, req.maximumLevel))}</small></td><td>Éxito: ${e(outcome(req.successResult))}<small>Fallo: ${e(outcome(req.failResult))}</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="intro">Los materiales no están enumerados en esta proyección.</p>';
    const resultRows = results.length ? linkList(results.map(row => ({ type: 'item', id: row.itemId, title: text(row.name, state.index.itemsById.get(text(row.itemId))?.name || 'Item de resultado'), detail: `Level de resultado: ${range(row.minimumLevel, row.maximumLevel)}${number(row.addLevel) ? ` · Aumento configurado: ${text(row.addLevel)}` : ''}` })).filter(row => state.index.itemsById.has(text(row.id)))) : '<p class="intro">Resultados no enumerados; pueden depender de la lógica de la Recipe.</p>';
    const npcRows = (state.index.recipeNpcs.get(entry.id) || []).map(npc => ({ type: 'npc', id: npc.id, title: npc.name, detail: list(npc.locations).map(loc => text(object(loc).map)).join(' · ') }));
    const conditions = factList([['Zen base guardado', e(known(settings.money) ? `${fmt(settings.money)} Zen` : 'No informado')], ['Porcentaje base', e(known(settings.baseSuccessPercent) ? `${text(settings.baseSuccessPercent)}%` : 'No informado')], ['Límite guardado', e(known(settings.maximumSuccessPercent) ? `${text(settings.maximumSuccessPercent)}%` : 'No informado')], ['Lógica adicional', e(yesNo(recipe.customHandler))]]);
    return detailHeading(entry, 'Una referencia para preparar los materiales. La pantalla del NPC y el servidor determinan la combinación efectiva.') + notice('Los porcentajes base y límites son valores de configuración, no una probabilidad final calculada. Un límite guardado de 0 no se interpreta aquí como 0% de éxito; Options, materiales y lógica adicional pueden intervenir.') + `<div class="detail-grid"><div>${block('Qué necesitas', materials)}${block('Resultados enumerados', resultRows)}</div><aside class="detail-aside">${infoPanel('Dónde combinar', linkList(npcRows, 'Sin NPC asociado a esta Recipe en la proyección.'))}${infoPanel('Condiciones guardadas', conditions)}</aside></div>${provenance('catalog', recipe.customHandler ? 'Esta Recipe declara lógica adicional; el listado no reproduce ese cálculo ni garantiza el resultado.' : 'Las combinaciones todavía no se han comprobado en una partida mediante esta guía.')}`;
  }

  function eventsPage() {
    const rows = state.index.entities.filter(entry => entry.type === 'event');
    return categoryHeading('events') + `<div class="catalog-grid event-grid">${rows.map((entry, i) => `<a class="catalog-card event-card" href="${e(link('event', entry.id))}"><span class="event-index" aria-hidden="true">0${i + 1}</span><span class="eyebrow">Horarios guardados · UTC</span><h2>${e(entry.title)}</h2><p>${list(entry.data.definitions).length} tramos configurados. Consulta tickets, Level y condiciones de entrada.</p><span class="card-times">${list(entry.data.timesUtc).slice(0, 3).map(time => e(text(time).slice(0, 5))).join(' · ')}${list(entry.data.timesUtc).length > 3 ? '…' : ''}</span><span class="card-foot"><span>Ver horarios y requisitos</span><span aria-hidden="true">↗</span></span></a>`).join('')}</div>` + provenance('events');
  }

  function eventDetail(entry) {
    const event = entry.data;
    const definitions = list(event.definitions).filter(row => row && typeof row === 'object');
    const times = list(event.timesUtc);
    const timetable = times.length ? `<div class="time-grid">${times.map(time => `<span class="time-slot">${e(text(time).slice(0, 5))}<small>UTC</small></span>`).join('')}</div>` : '<p class="intro">Sin horarios en esta referencia.</p>';
    const table = definitions.length ? `<div class="table-scroll" tabindex="0" role="region" aria-label="Tramos de entrada de ${e(entry.title)}"><table><caption>Requisitos por tramo guardado</caption><thead><tr><th scope="col">Tramo</th><th scope="col">Level</th><th scope="col">Clase Master</th><th scope="col">Ticket / Zen</th><th scope="col">Duración</th></tr></thead><tbody>${definitions.map(def => `<tr><td>${e(def.level)}<small>${def.active === true ? 'Activo en configuración' : def.active === false ? 'Inactivo en configuración' : 'Estado no informado'}</small></td><td>${e(range(def.minLevel, def.maxLevel))}<small>Rango especial: ${e(range(def.specialMinLevel, def.specialMaxLevel))}</small></td><td>${def.requiresMasterClass === true ? 'Requerida' : def.requiresMasterClass === false ? 'No requerida por esta regla' : 'No informado'}</td><td>${def.ticket ? itemNameLinks(def.ticket) : 'Ticket no informado'}${known(def.ticketLevel) ? `<small>Level del ticket: +${e(def.ticketLevel)}</small>` : ''}<small>Entrada: ${e(known(def.entranceFee) ? `${fmt(def.entranceFee)} Zen` : 'No informada')}</small></td><td>${e(text(def.duration, 'No informada'))}${def.entryDuration ? `<small>Entrada: ${e(def.entryDuration)}</small>` : ''}${known(def.maximumPlayers) ? `<small>Máximo: ${e(def.maximumPlayers)} jugadores</small>` : ''}${known(def.allowParty) ? `<small>Party: ${e(yesNo(def.allowParty))}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="intro">No se recibieron tramos de entrada.</p>';
    return detailHeading(entry, 'Prepara el ticket y verifica el tramo correspondiente a tu personaje.') + tags([tag('Horarios en UTC', 'gold'), tag(event.playTested === true ? 'Prueba declarada en la referencia' : 'Partidas por validar', 'warning')]) + `<div class="section">${block('Horarios registrados', timetable + `<p class="intro">Horario de referencia, no cuenta atrás ni anuncio de apertura. Lectura guardada: ${e(dateLabel(event.scheduleObservedAt || source('events').date))}.</p>`)}${block('Antes de entrar', table)}</div>` + notice('El rango especial se conserva tal como está configurado; esta proyección no identifica todas las clases a las que aplica. Confirma el acceso con el NPC del evento. Horarios y tramos pueden tener fechas de lectura diferentes.') + provenance('events', 'No se han validado aquí partidas completas ni premios.', event.observedAt);
  }

  function questDetail(entry) {
    const quest = entry.data;
    const cls = state.index.classesByNumber.get(text(quest.classNumber));
    const npc = state.index.npcs.find(row => norm(row.name) === norm(quest.npc));
    const locations = list(quest.npcLocations).map(row => ({ ...object(row), x1: object(row).x, y1: object(row).y }));
    const materials = list(quest.materials).filter(row => row && typeof row === 'object');
    const rewards = list(quest.rewards).filter(row => row && typeof row === 'object');
    const rewardNames = { LevelUpPoints: 'Level Up Points', CharacterClass: 'Clase de personaje', CharacterClassNumber: 'Número de clase', CharacterEvolutionFirstToSecond: 'Primera evolución', Strength: 'Strength', Agility: 'Agility', Energy: 'Energy', Vitality: 'Vitality' };
    const rewardValue = reward => reward.kind === 'CharacterEvolutionFirstToSecond' ? 'Cambio a la clase evolucionada' : text(reward.value, 'No informado');
    return detailHeading(entry, cls ? `Referencia de evolución para ${text(cls.name)}.` : 'Referencia de una Quest de evolución.') + notice(`<strong>Estado de comprobación.</strong> ${e(text(quest.evidence, 'Configuración guardada; flujo jugable por comprobar.'))}`) + `<div class="detail-grid"><div>${block('Habla con el NPC', `<article class="location-card"><h3>${npc ? inlineLink('npc', npc.id, npc.name) : e(quest.npc)}</h3>${locationLines(locations)}</article>`)}${block('Materiales requeridos', materials.length ? `<div class="table-scroll"><table><thead><tr><th scope="col">Material</th><th scope="col">Cantidad</th></tr></thead><tbody>${materials.map(material => `<tr><td>${state.index.itemsById.has(text(material.itemId)) ? inlineLink('item', material.itemId, material.name) : e(material.name)}<small>${e(material.source)}</small></td><td>${e(text(material.amount, '?'))}</td></tr>`).join('')}</tbody></table></div>` : '<p class="intro">Sin materiales enumerados.</p>')}${block('Recompensas configuradas', factList(rewards.map(reward => [rewardNames[text(reward.kind)] || text(reward.kind, 'Recompensa'), e(rewardValue(reward))])))}</div><aside class="detail-aside">${infoPanel('Antes de comenzar', factList([['Familia', cls ? inlineLink('class', cls.number, cls.name) : 'No informada'], ['Level mínimo', e(text(quest.minimumLevel, 'No informado'))], ['Zen de inicio', e(known(quest.startZen) ? `${fmt(quest.startZen)} Zen` : 'No informado')]]))}${infoPanel('Continúa explorando', linkList(state.index.entities.filter(row => row.type === 'quest' && row.id !== entry.id && text(row.data.classNumber) === text(quest.classNumber)).map(row => ({ type: 'quest', id: row.id, title: row.title })), 'No hay otra Quest de esta familia en la referencia.'))}</aside></div>${provenance('quests', 'Materiales que comparten un nombre o ID pueden representar variantes distintas según Level; compruébalo en el juego.', quest.observedAt)}`;
  }

  function dropDetail(entry) {
    const drop = entry.data;
    const items = list(drop.itemIds).map(id => state.index.itemsById.get(text(id))).filter(Boolean);
    const scopes = list(drop.scopes).map(scope => text(scope)).filter(Boolean);
    const scopeContent = `<p>${e(dropScopeSummary(drop))}</p>${scopes.length ? `<details class="scope-disclosure"><summary>Ver todos los ámbitos (${scopes.length})</summary><ul class="scope-list">${scopes.map(scope => `<li>${e(scope)}</li>`).join('')}</ul></details>` : ''}`;
    return detailHeading(entry, 'Regla guardada que puede intervenir en la selección de un Drop.') + notice('El valor del grupo no es la probabilidad final de cada Item. Esta ficha no calcula el resultado combinado con otras reglas, filtros o condiciones de Quest.') + `<div class="detail-grid"><div>${block('Items nombrados en la regla', itemLinks(items))}${block('Ámbitos registrados', scopeContent)}</div><aside class="detail-aside">${infoPanel('Condiciones de la regla', factList([['Monstruo restringido', e(text(drop.monsterRestriction, 'No se especifica'))], ['Level del monstruo', e(range(drop.minimumMonsterLevel, drop.maximumMonsterLevel))], ['Level del Item', e(text(drop.itemLevel, 'No especificado'))], ['Tipo de Item', e(text(drop.itemType, 'No informado'))], ['Valor de grupo guardado', e(known(drop.groupChance) ? fmt(drop.groupChance) : 'No informado')]]))}</aside></div>${provenance('catalog', 'El valor de grupo se muestra en su escala original, sin convertirlo en una tasa de obtención. Los requisitos internos de Quest no se proyectan completos.')}`;
  }

  function faqPage(r) {
    const category = r.params.get('category') || 'all';
    const categoryNames = { comenzar: 'Primeros pasos', skills: 'Skills', progresion: 'Progresión', items: 'Items', helper: 'Helper', eventos: 'Eventos', proyecto: 'El proyecto' };
    const categories = [...new Set(state.index.faqs.map(faq => text(faq.category)))].filter(Boolean);
    const entries = state.index.entities.filter(entry => entry.type === 'faq' && (category === 'all' || text(entry.data.category) === category));
    return categoryHeading('faq') + `<div class="toolbar">${selectFilter('category', 'Tema', [['all', 'Todos los temas'], ...categories.map(key => [key, categoryNames[key] || key])], category)}</div><div class="faq-list">${entries.map(entry => `<details><summary>${e(entry.title)}</summary><p>${e(entry.description)}</p><a class="text-link" href="${e(link('faq', entry.id))}">Abrir respuesta y referencias <span aria-hidden="true">↗</span></a></details>`).join('')}</div>` + provenance('project');
  }

  function faqDetail(entry) {
    const category = text(entry.data.category);
    const target = { skills: 'items', items: 'items', progresion: 'quests', eventos: 'events', proyecto: 'status', helper: 'status', comenzar: 'classes' }[category] || 'faq';
    return detailHeading(entry) + `<div class="detail-block"><p class="intro">${e(entry.data.answer)}</p></div><a class="button" href="#/${e(target)}">Explorar ${e(CATEGORIES[target].eyebrow.toLocaleLowerCase('es'))} <span aria-hidden="true">↗</span></a>` + provenance('project');
  }

  function sourcesPage() {
    const overview = object(state.data.overview);
    const rates = object(overview.ratesSource);
    const row = (name, date, description) => `<article class="source-row"><div><h2>${e(name)}</h2><time>${e(dateLabel(date))}</time></div><p>${e(description)}</p></article>`;
    const rateText = rates.kind === 'persisted-read' ? 'Lectura de configuración persistida al consultar la guía. Puede reutilizarse durante 30 segundos. No incluye el multiplicador de canal ni mide la EXP efectiva de combate.' : rates.kind === 'saved-review' ? 'Valores de una revisión guardada. No incluyen el multiplicador de canal y no prueban la EXP efectiva de combate.' : 'No se dispone de una lectura válida de rates en esta respuesta. Los valores ausentes no se interpretan como 0 ni como una configuración activa.';
    const snapshot = state.provider === 'snapshot';
    return categoryHeading('sources') + `<div class="button-row"><button type="button" class="button" data-action="reload">${snapshot ? 'Reabrir datos guardados' : 'Volver a consultar la guía'} <span aria-hidden="true">↻</span></button><span class="preview-label">Última preparación del catálogo: ${e(dateLabel(state.data.generatedAt))}</span></div>` + notice(snapshot ? 'Archivo de propuesta: todos los datos están guardados dentro del archivo y conservan las fechas de sus referencias. Reabrirlos no consulta el servidor ni actualiza la configuración.' : 'La consulta puede actualizar la lectura de rates globales. El catálogo, los NPC, las Recipes, los eventos y las Quests conservan las fechas de sus referencias guardadas.') + row('EXP y Master EXP globales', rates.date, rateText) + list(state.data.sources).filter(source => source && typeof source === 'object').map(source => row(text(source.name, 'Referencia'), source.date, text(source.limits, 'Alcance no informado.'))).join('') + row('Nombres y variantes de Items', '2026-11-01', 'Box of Luck: definición SeasonSix y tabla de variantes del panel local. Horn of Fenrir: colores por Options verificados en el panel. Los alias conservan el ID de definición y no garantizan adquisición.') + `<section class="section">${block('Cómo leer una ficha', factList([['Configurado', 'Existe una definición guardada; requiere condiciones de juego.'], ['Comprobado', 'Hay una prueba declarada, limitada al caso y fecha descritos.'], ['Pendiente', 'La guía no presenta esta función como jugable.'], ['Vista previa local', 'No es una publicación ni habilita acceso desde otras casas.']]))}</section>`;
  }

  function render(options = {}) {
    if (!state.data) return;
    const r = route();
    clearTimeout(state.timer);
    const section = r.id ? TYPE_META[r.section]?.[1] : r.section;
    document.querySelectorAll('#category-nav a').forEach(anchor => {
      if (anchor.dataset.section === section) anchor.setAttribute('aria-current', 'page');
      else anchor.removeAttribute('aria-current');
    });
    if (document.activeElement !== searchInput && !(options.preserveSearch && r.section !== 'search')) searchInput.value = r.section === 'search' ? r.params.get('q') || '' : '';
    let html;
    let title = CATEGORIES[r.section]?.eyebrow || 'Guía';
    if (r.id) {
      const entry = state.index.byKey.get(entityKey(r.section, r.id));
      if (!entry) html = heading('Esta ficha no está en el archivo.', 'Referencia no encontrada') + empty('No encontramos ese enlace.', 'Puede pertenecer a otra versión del catálogo. Busca el nombre en la guía actual.');
      else {
        title = entry.title;
        const details = { class: classDetail, item: itemDetail, skill: skillDetail, npc: npcDetail, map: mapDetail, recipe: recipeDetail, event: eventDetail, quest: questDetail, drop: dropDetail, faq: faqDetail };
        if (entry.type === 'topic') html = detailHeading(entry, entry.description) + tags([tag(entry.data.status, 'gold')]) + provenance('project');
        else html = details[entry.type](entry, r);
      }
    } else {
      switch (r.section) {
        case 'start': html = startPage(); break;
        case 'classes': html = classesPage(); break;
        case 'items': html = itemsPage(r); break;
        case 'npcs': html = genericCatalog('npcs', 'npc', r); break;
        case 'recipes': html = genericCatalog('recipes', 'recipe', r); break;
        case 'quests': html = genericCatalog('quests', 'quest', r); break;
        case 'events': html = eventsPage(); break;
        case 'faq': html = faqPage(r); break;
        case 'status': html = categoryHeading('status') + statusItems(state.index.topics) + provenance('project'); break;
        case 'sources': html = sourcesPage(); break;
        case 'search': html = searchPage(r); title = 'Búsqueda'; break;
        default: html = heading('Este camino aún no está trazado.', 'Página no encontrada') + empty('Vuelve al archivo.', 'Usa las categorías o busca una referencia por su nombre.');
      }
    }
    const missing = Object.values(object(state.data.availability)).some(value => value === 'unavailable');
    view.innerHTML = (missing ? notice('Parte del catálogo no está disponible en esta consulta. Las fichas ausentes no se sustituyeron por datos supuestos.') : '') + html;
    view.setAttribute('aria-busy', 'false');
    document.title = `${title} · ${text(object(state.data.overview).serverName, 'Mi MU')}`;
    document.getElementById('route-announcement').textContent = `${title}. ${view.querySelector('.result-count')?.textContent || 'Referencia cargada.'}`;
    if (options.focusId) {
      const target = document.getElementById(options.focusId);
      target?.focus({ preventScroll: true });
      if (typeof options.caret === 'number' && target?.setSelectionRange) {
        try { target.setSelectionRange(options.caret, options.caret); } catch { /* Search inputs may not expose selection in all engines. */ }
      }
    } else if (!options.keepPosition) {
      const titleElement = document.getElementById('page-title');
      titleElement?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }

  function updateSearchAvailability() {
    const ready = !state.loading && state.index !== null;
    searchInput.disabled = !ready;
    searchSubmit.disabled = !ready;
    searchInput.placeholder = ready ? searchPlaceholder : state.loading ? 'Preparando búsqueda…' : 'Búsqueda no disponible';
    searchForm.setAttribute('aria-busy', String(state.loading));
  }

  async function loadGuide() {
    if (state.loading) return;
    state.loading = true;
    clearTimeout(state.timer);
    updateSearchAvailability();
    const request = ++state.request;
    const abort = new AbortController();
    const timeout = setTimeout(() => abort.abort(), 12000);
    view.setAttribute('aria-busy', 'true');
    view.innerHTML = '<section class="loading-state"><p class="eyebrow">Abriendo el archivo</p><h1>Preparando tu guía…</h1><p>Reuniendo catálogo y referencias con sus fechas.</p></section>';
    try {
      state.provider = 'api';
      if (location.protocol === 'file:') throw new Error('guide-needs-local-server');
      const response = await fetch('/api/guide', { credentials: 'omit', cache: 'no-store', signal: abort.signal });
      if (!response.ok) throw new Error('guide-unavailable');
      const data = await response.json();
      if (object(data).mode !== 'public-guide-preview') throw new Error('unexpected-guide');
      if (request !== state.request) return;
      state.data = data;
      state.index = prepare(data);
      const overview = object(data.overview);
      document.getElementById('brand-name').textContent = text(overview.serverName, 'Mi MU');
      document.getElementById('edition-season').textContent = text(overview.season, 'MU');
      document.getElementById('preview-label').innerHTML = `<span aria-hidden="true"></span> ${state.provider === 'snapshot' ? 'Archivo de referencia · datos guardados' : 'Guía local en revisión'}`;
      document.querySelectorAll('[data-count]').forEach(node => { node.textContent = text(state.index[node.dataset.count]?.length, ''); });
      render({ keepPosition: true, preserveSearch: true });
    } catch {
      if (request !== state.request) return;
      state.data = null;
      state.index = null;
      view.innerHTML = `<section class="empty-state"><p class="eyebrow">El archivo no está disponible</p><h1>No pudimos abrir la guía.</h1><p>Comprueba que la vista previa local esté abierta desde su enlace. Los archivos por sí solos no consultan el catálogo.</p><button type="button" class="button button-primary" data-action="reload">Volver a intentar <span aria-hidden="true">↻</span></button></section>`;
      document.getElementById('route-announcement').textContent = 'La guía no está disponible. Puedes volver a intentar.';
    } finally {
      clearTimeout(timeout);
      state.loading = false;
      updateSearchAvailability();
      view.setAttribute('aria-busy', 'false');
    }
  }

  function closeMenu() { menu.classList.remove('is-open'); menuButton.setAttribute('aria-expanded', 'false'); }
  menuButton.addEventListener('click', () => {
    const opened = menu.classList.toggle('is-open');
    menuButton.setAttribute('aria-expanded', opened ? 'true' : 'false');
  });
  document.querySelector('.skip-link').addEventListener('click', event => {
    event.preventDefault();
    document.getElementById('main').focus();
    document.getElementById('main').scrollIntoView();
  });
  document.addEventListener('keydown', event => {
    const editing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || document.activeElement?.isContentEditable;
    if (event.key === '/' && !searchInput.disabled && !editing && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); searchInput.focus(); }
    if (event.key === 'Escape' && menu.classList.contains('is-open')) { closeMenu(); menuButton.focus(); }
  });
  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (anchor && !anchor.classList.contains('skip-link')) {
      const menuWasOpen = menu.classList.contains('is-open');
      clearTimeout(state.timer);
      closeMenu();
      if (menuWasOpen) document.getElementById('page-title')?.focus({ preventScroll: true });
    }
  });
  searchForm.addEventListener('submit', event => {
    event.preventDefault();
    clearTimeout(state.timer);
    if (state.loading || !state.index) return;
    navigate('search', new URLSearchParams({ q: searchInput.value.trim() }), { keepPosition: true });
  });
  searchInput.addEventListener('input', () => {
    clearTimeout(state.timer);
    if (state.loading || !state.index) return;
    const query = searchInput.value.trim();
    state.timer = setTimeout(() => navigate('search', new URLSearchParams({ q: query }), { replace: route().section === 'search', keepPosition: true }), 170);
  });
  view.addEventListener('click', event => {
    const action = event.target.closest('[data-action]');
    if (action?.dataset.action === 'reload') loadGuide();
  });
  function updateFilter(input) {
    if (!state.data) return;
    const r = route();
    const params = new URLSearchParams(r.params);
    if (input.value) params.set(input.dataset.filter, input.value);
    else params.delete(input.dataset.filter);
    params.delete('page');
    params.delete('stockpage');
    navigate(r.path, params, { replace: true, focusId: input.id, caret: input.selectionStart, keepPosition: true });
  }
  view.addEventListener('change', event => { if (event.target.matches('select[data-filter]')) updateFilter(event.target); });
  view.addEventListener('input', event => {
    if (!event.target.matches('input[data-filter]')) return;
    clearTimeout(state.timer);
    const input = event.target;
    state.timer = setTimeout(() => updateFilter(input), 170);
  });
  window.addEventListener('hashchange', () => { closeMenu(); render(); });
  loadGuide();
})();
