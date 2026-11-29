import {searchEntries} from '../item-variants.js';

const nativeGroups = [
  'Swords', 'Axes', 'Maces', 'Spears', 'Bows & Crossbows', 'Staffs', 'Shields', 'Helms',
  'Armor', 'Pants', 'Gloves', 'Boots', 'Wings & Orbs', 'Pets & Accessories', 'Consumables & Boxes', 'Scrolls',
];

// Protocol slots defined by OpenMU's Season Six initializers: Jewels, PackedJewels,
// BoxOfLuck, GensRewardItems, and Potions (and the inherited single Jewels).
const singleJewels = new Set(['12:15', '14:13', '14:14', '14:16', '14:22', '14:31', '14:41', '14:42']);
const jewelBundles = new Set(['12:30', '12:31', '12:136', '12:137', '12:138', '12:139', '12:140', '12:141']);
const boxes = new Set([
  '12:32', '12:33', '12:34', '14:11', '14:32', '14:33', '14:34', '14:45', '14:51', '14:52',
  '14:63', '14:84', '14:99', '14:141', '14:142', '14:143', '14:144',
]);
const potionKind = new Map([
  ['14:1', 'hp'], ['14:2', 'hp'], ['14:3', 'hp'],
  ['14:4', 'mp'], ['14:5', 'mp'], ['14:6', 'mp'],
  ['14:35', 'sd'], ['14:36', 'sd'], ['14:37', 'sd'],
  ['14:38', 'complex'], ['14:39', 'complex'], ['14:40', 'complex'],
  ['14:7', 'effect'], ['14:8', 'effect'],
]);
const families = [
  ['jewels', 'Jewels', [
    ['single', 'Jewels sueltas', 'Single Jewels'], ['bundles', 'Paquetes de Jewels', 'Jewel bundles'],
  ]],
  ['boxes', 'Boxes', [
    ['kundun', 'Box of Kundun'], ['other', 'Otras Boxes y regalos', 'Other Boxes and gifts'],
  ]],
  ['potions', 'Potions', [
    ['hp', 'HP Potions'], ['mp', 'MP Potions'], ['sd', 'SD Potions'],
    ['complex', 'Complex Potions'], ['effect', 'Potions de efecto y Antidote', 'Effect Potions and Antidote'],
  ]],
];

export function itemFamily(item, level = item.defaultLevel) {
  const key = `${item.group}:${item.number}`;
  if (singleJewels.has(key)) return 'jewels:single';
  if (jewelBundles.has(key)) return 'jewels:bundles';
  if (boxes.has(key)) return key === '14:11' && Number.isInteger(level) && level >= 8 && level <= 12 ? 'boxes:kundun' : 'boxes:other';
  const potion = potionKind.get(key);
  return potion ? 'potions:' + potion : null;
}

// World drop reads expose item IDs and displayed names. Only known stock ItemDefinition
// IDs encode Group and Number. Other IDs remain unclassified in that view.
export function stockItemFamily(item, level) {
  const guid = /^00000080-([\da-f]{4})-([\da-f]{4})-0000-000000000000$/i.exec(item.id);
  return guid ? itemFamily({group: parseInt(guid[1], 16), number: parseInt(guid[2], 16)}, level) : null;
}

export function filterCatalogEntries(entries, query, filter = '') {
  if (filter === '' || /^\d+$/.test(filter)) return searchEntries(entries, query, filter);
  return searchEntries(entries, query).filter(item => {
    const category = itemFamily(item);
    return category != null && (category === filter || category.split(':')[0] === filter);
  });
}

const escapeText = value => String(value).replace(/[&<>]/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[char]));

export function catalogFilterOptions(items, selected, language = 'es') {
  const english = language === 'en';
  const option = (value, label) => `<option value="${value}"${selected === value ? ' selected' : ''}>${escapeText(label)}</option>`;
  const quick = families.map(([key, label, kinds]) => `<optgroup label="${label}">`
    + option(key, english ? 'All ' + label : 'Todas las ' + label)
    + kinds.map(([kind, es, en = es]) => option(key + ':' + kind, english ? en : es)).join('')
    + '</optgroup>').join('');
  const otherGroups = [...new Set(items.map(item => item.group)
    .filter(group => Number.isInteger(group) && group >= nativeGroups.length))].sort((a, b) => a - b);
  const native = nativeGroups.map((name, group) => option(String(group), name))
    .concat(otherGroups.map(group => option(String(group), (english ? 'Group ' : 'Grupo ') + group))).join('');
  return option('', english ? 'All items' : 'Todos los Items') + quick
    + `<optgroup label="${english ? 'OpenMU groups' : 'Grupos de OpenMU'}">${native}</optgroup>`;
}
