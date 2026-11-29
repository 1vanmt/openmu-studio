import {allItems,MAXIMUM_ROWS,snapshotReadStatus} from './model.js';

const uuid = value => typeof value === 'string' && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(value) && /[1-9a-f]/.test(value);
const integer = (value, maximum) => Number.isSafeInteger(value) && value >= 0 && value <= maximum;
const unique = values => new Set(values).size === values.length;
const escape = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function validMember(member) {
 return member && uuid(member.linkId) && uuid(member.definitionId) && typeof member.name === 'string'
  && [1, 2].includes(member.discriminator) && Array.isArray(member.equipmentSlots)
  && member.equipmentSlots.length <= 32 && member.equipmentSlots.every(slot => integer(slot, 31)) && unique(member.equipmentSlots);
}

function validGroup(group) {
 return group && uuid(group.id) && typeof group.name === 'string' && integer(group.setLevel, 255)
  && typeof group.complete === 'boolean' && Array.isArray(group.members)
  && integer(group.memberCount, Number.MAX_SAFE_INTEGER) && group.memberCount > 0
  && group.members.length <= Math.min(group.memberCount, MAXIMUM_ROWS) && group.members.every(validMember)
  && unique(group.members.map(member => member.linkId)) && unique(group.members.map(member => member.definitionId));
}

function catalogFor(data) {
 const catalog = data?.ancientSetCatalog;
 if (!catalog || !integer(catalog.total, Number.MAX_SAFE_INTEGER) || !Array.isArray(catalog.groups)
     || catalog.groups.length > Math.min(catalog.total, MAXIMUM_ROWS)) return null;
 const groups = catalog.groups.filter(validGroup);
 if (!unique(groups.map(group => group.id))) return null;
 return {total:catalog.total, groups, complete:groups.length === catalog.total};
}

const recognizedLink = link => link && uuid(link.setId) && uuid(link.linkId) && [1, 2].includes(link.discriminator);
const exactLink = (link, group, member) => link?.setId === group.id && link.linkId === member.linkId && link.discriminator === member.discriminator;

export function storedAncientGroups(data, item) {
 const links = item?.advancedOptions?.ancientSets;
 if (!Array.isArray(links)) return [];
 return (catalogFor(data)?.groups ?? []).filter(group => group.members.some(member => member.definitionId === item.definitionId
  && links.some(link => exactLink(link, group, member))));
}

function placement(entry, member, setLevel, rules) {
 const {item, storage} = entry;
 if (storage === 'vault') return 'vault';
 if (item.itemSlot >= rules.equipmentSlots) return item.itemSlot >= (rules.storeSegment?.start ?? Infinity) ? 'store' : 'inventory';
 if (!member.equipmentSlots.includes(item.itemSlot)) return 'wrongSlot';
 if (!integer(item.level, 255) || !Number.isFinite(item.durability)) return 'unknown';
 if (item.level < setLevel) return 'underLevel';
 if (item.durability <= 0) return 'broken';
 return 'equipped';
}

const placementOrder = ['equipped', 'underLevel', 'broken', 'wrongSlot', 'inventory', 'vault', 'store', 'unknown'];

export function ancientSetCoverage(data, selectedId) {
 const catalog = catalogFor(data);
 if (!catalog) return null;
 const group = catalog.groups.find(row => row.id === selectedId) ?? catalog.groups[0];
 if (!group) return {catalog, group:null, pieces:[]};

 const readReady = snapshotReadStatus(data).ready;
 const rules = data.storageRules;
 const items = readReady ? allItems(data) : [];
 const knownDefinitions = items.every(({item}) => uuid(item.definitionId));
 const pieces = group.members.map(member => {
  const matches = [];
  let known = readReady && knownDefinitions;
  for (const entry of items) {
   const {item} = entry;
   const links = item.advancedOptions?.ancientSets;
   const setLinks = Array.isArray(links) ? links.filter(link => link?.setId === group.id) : [];
   const conflictingLink = Array.isArray(links) && links.some(link => link?.linkId === member.linkId && (item.definitionId !== member.definitionId || !exactLink(link, group, member)));
   if (item.definitionId !== member.definitionId) {
    if (conflictingLink) known = false;
    continue;
   }
   if (conflictingLink || !Array.isArray(links) || links.some(link => !recognizedLink(link)) || setLinks.length > 1
       || (setLinks.length === 1 && !exactLink(setLinks[0], group, member))) {
    known = false;
    continue;
   }
   if (setLinks.length === 1) matches.push({status:placement(entry, member, group.setLevel, rules), level:item.level});
  }
  matches.sort((left, right) => placementOrder.indexOf(left.status) - placementOrder.indexOf(right.status));
  return {...member, status:matches[0]?.status ?? (known ? 'missing' : 'unknown'), matches, known:known && matches.every(match => match.status !== 'unknown')};
 });
 const complete = group.complete && pieces.length === group.memberCount && pieces.every(piece => piece.equipmentSlots.length > 0 && piece.known);
 return {catalog, group, pieces, complete};
}

export function ancientSetOverviewMarkup(data, selectedId, language) {
 const t = (spanish, english) => language === 'en' ? english : spanish;
 const result = ancientSetCoverage(data, selectedId);
 const heading = `<header class="ancient-set-heading"><div><h2 id="ancient-overview-heading" tabindex="-1">Ancient Sets</h2><p class="muted">${t('Piezas guardadas en Equipment, Inventory, Vault y Personal Store.','Saved pieces in Equipment, Inventory, Vault and Personal Store.')}</p></div><button id="ancient-overview-close" type="button" class="button ghost" data-action="close-ancient-overview">${t('Cerrar','Close')}</button></header>`;
 let body;
 if (!result) {
  body = `<p class="availability warning">${t('El catálogo Ancient no está disponible en esta lectura.', 'The Ancient catalog is unavailable in this snapshot.')}</p>`;
 } else {
  const {catalog, group, pieces, complete} = result;
  const partialCatalog = catalog.complete ? '' : `<p class="availability warning">${t('Catálogo parcial','Partial catalog')} · ${catalog.groups.length} / ${catalog.total} sets</p>`;
  if (!group) {
   body = partialCatalog || `<p class="muted">${t('Esta configuración no contiene Ancient Sets.','This configuration has no Ancient Sets.')}</p>`;
  } else {
   const labels = {
    equipped:t('Equipado','Equipped'), inventory:'Inventory', vault:'Vault', store:'Personal Store',
    underLevel:t('Level insuficiente en Equipment','Below Level in Equipment'), broken:t('Sin durabilidad en Equipment','Broken in Equipment'),
    wrongSlot:t('Casilla de Equipment no válida','Invalid Equipment slot'), missing:t('Falta','Missing'), unknown:t('Sin verificar','Unverified'),
   };
   const owned = pieces.filter(piece => piece.matches.length).length;
   const equipped = pieces.filter(piece => piece.status === 'equipped').length;
   const missing = pieces.filter(piece => piece.status === 'missing').length;
   const missingLabel = t(missing === 1 ? 'faltante confirmada' : 'faltantes confirmadas', 'confirmed missing');
   body = `${partialCatalog}<label class="ancient-set-picker">${t('Elige un set Ancient','Choose an Ancient set')}
     <select id="ancient-overview-set" data-field="ancient-overview-set">${catalog.groups.map(row => `<option value="${escape(row.id)}" ${row.id === group.id ? 'selected' : ''}>${escape(row.name || row.id)}</option>`).join('')}</select></label>
     ${complete ? '' : `<p class="availability warning">${t('Cobertura parcial. Revisa la configuración y la lectura guardada.','Partial coverage. Check the configuration and saved snapshot.')}</p>`}
     <p class="ancient-set-counts"><strong>${equipped} / ${group.memberCount}</strong> ${t('piezas equipadas','pieces equipped')} <span>· ${owned} ${t('en posesión','owned')} · ${missing} ${missingLabel}</span></p>
     <p class="small muted">${t('Level mínimo de Equipment','Minimum Equipment Level')} +${group.setLevel} · ${t('Conteo por pieza del set. Los Bonuses activos se calculan dentro del juego.','Counts distinct set pieces. The game calculates active Bonuses.')}</p>
     <ul class="ancient-set-pieces">${pieces.map(piece => `<li><strong>${escape(piece.name || piece.definitionId)}</strong><span class="ancient-set-state" data-piece-state="${piece.status}">${labels[piece.status]}</span>
      ${piece.matches.length ? `<span class="ancient-set-location">${piece.matches.map(match => `${labels[match.status]}${integer(match.level, 255) ? ' +'+match.level : ''}`).join(' · ')}</span>` : ''}
      ${!piece.known && piece.status !== 'unknown' ? `<span class="ancient-set-location">${t('Otras copias sin verificar','Other copies unverified')}</span>` : ''}</li>`).join('')}</ul>`;
  }
 }
 return `<section class="ancient-set-overview" id="ancient-set-overview" aria-labelledby="ancient-overview-heading">${heading}${body}</section>`;
}
