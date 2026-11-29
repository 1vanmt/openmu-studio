// OpenMU SeasonSix/Items/BoxOfLuck.cs: one definition, sixteen protocol levels.
export const BOX_NAMES = [
  'Box of Luck', 'Star of the Sacred Birth', 'Firecracker', 'Heart of Love',
  'Olive of Love', 'Silver Medal', 'Gold Medal', 'Box of Heaven',
  'Box of Kundun +1', 'Box of Kundun +2', 'Box of Kundun +3',
  'Box of Kundun +4', 'Box of Kundun +5', 'Heart of Dark Lord',
  'Lucky Blue Pouch', 'Lucky Red Pouch',
];

const neutral = value => typeof value === 'string' ? value.split('||')[0] : value?.valueInNeutralLanguage ?? '';
export const isVariantBox = item => (item.group === 14 && item.number === 11) || neutral(item.name) === 'Box of Luck';
export function variantName(item, level = item.level ?? 0) {
  return isVariantBox(item) && Number.isInteger(level) ? BOX_NAMES[level] ?? null : null;
}
export function itemCaption(item, level = item.level ?? 0) {
  return variantName(item, level) ?? `${neutral(item.name)} +${level}`;
}
export function catalogEntries(items) {
  return items.flatMap(item => isVariantBox(item)
    ? BOX_NAMES.slice(0, Math.min(15, item.maxLevel) + 1).map((name, level) => ({
      ...item, key: `${item.id}@${level}`, displayName: name, defaultLevel: level,
    }))
    : [{...item, key: item.id, displayName: item.name, defaultLevel: 0}]);
}

const aliases = {
  kundum: 'kundun',
  alma: 'soul', bendicion: 'bless', vida: 'life', poder: 'scroll', baston: 'staff',
  alas: 'wing', manzana: 'apple', pocion: 'potion', caja: 'box', medalla: 'medal',
  dorado: 'gold', dorada: 'gold', plateada: 'silver', plateado: 'silver',
};
const words = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean);
export function searchEntries(entries, query, group = '') {
  const tokens = words(query).map(word => aliases[word] ?? word);
  return entries.filter(item => {
    if (group !== '' && item.group !== Number(group)) return false;
    const name = words(item.displayName);
    return tokens.every(token => name.some(word => /^\d+$/.test(token) ? word === token : word.includes(token)));
  });
}
