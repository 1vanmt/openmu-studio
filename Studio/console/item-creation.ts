import {variantName} from './public/item-variants.js';

const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const extensionFields = ['skill', 'luck', 'optionLevel', 'excellentOptions', 'ancientSetId', 'ancientBonusLevel'];
function integer(value: any, maximum: number, label: string) {
  if (!Number.isInteger(value) || value < 0 || value > maximum) throw new Error(`${label}: introduce un entero entre 0 y ${maximum}.`);
  return value;
}
function boolean(value: any, label: string) {
  if (typeof value !== 'boolean') throw new Error(`${label} debe ser Sí o No.`);
  return value;
}
function identifier(value: any, label: string) {
  if (typeof value !== 'string' || !guid.test(value) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value)) throw new Error(`${label}: selecciona una definición válida.`);
  return value;
}
export function creationOptions(body: any) {
  const skill = boolean(body.skill === undefined ? false : body.skill, 'Skill'), luck = boolean(body.luck === undefined ? false : body.luck, 'Luck');
  const optionLevel = integer(body.optionLevel === undefined ? 0 : body.optionLevel, 255, 'Option'), excellentOptions = integer(body.excellentOptions === undefined ? 0 : body.excellentOptions, 255, 'Excellent');
  const ancientSetId = body.ancientSetId === undefined || body.ancientSetId === null ? null : identifier(body.ancientSetId, 'Ancient');
  const ancientBonusLevel = integer(body.ancientBonusLevel === undefined ? 0 : body.ancientBonusLevel, 255, 'Ancient Bonus Level');
  if (ancientSetId === null && ancientBonusLevel !== 0) throw new Error('Sin Ancient, Bonus Level debe ser 0.');
  return {skill, luck, optionLevel, excellentOptions, ancientSetId, ancientBonusLevel};
}
/** Parse a closed, read-only request. No coercion of booleans or numeric strings from the body. */
export function itemCapabilityRequest(query: URLSearchParams) {
  const allowed = ['name', 'itemId', 'level', 'skill', 'luck', 'optionLevel', 'excellentOptions'];
  for (const key of query.keys()) if (!allowed.includes(key) || query.getAll(key).length !== 1) throw new Error('Consulta de capacidades no válida.');
  const characterName = query.get('name');
  if (typeof characterName !== 'string' || !/^[a-zA-Z0-9]{3,10}$/.test(characterName)) throw new Error('Elige un personaje válido.');
  const number = (key: string) => { const value = query.get(key) ?? '0'; if (!/^(0|[1-9][0-9]*)$/.test(value)) throw new Error(`${key}: introduce un entero.`); return integer(Number(value), 255, key); };
  const flag = (key: string) => { const value = query.get(key) ?? 'false'; if (value !== 'true' && value !== 'false') throw new Error(`${key} debe ser Sí o No.`); return value === 'true'; };
  return {characterName, itemId: identifier(query.get('itemId'), 'Item'), level: number('level'), skill: flag('skill'), luck: flag('luck'), optionLevel: number('optionLevel'), excellentOptions: number('excellentOptions')};
}
/** Only configured selections are forwarded; OpenMU validates them again under the reservation. */
export function prepareItemCreation(body: any, state: any, item: any, response?: any) {
  const allowed = ['action', 'characterName', 'itemId', 'level', 'vault', 'fenrirVariant', ...extensionFields];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !allowed.includes(key))) throw new Error('Revisa los campos de creación del Item.');
  const name = body.characterName;
  if (typeof name !== 'string' || !/^[a-zA-Z0-9]{3,10}$/.test(name)) throw new Error('Elige un personaje válido.');
  identifier(body.itemId, 'Item');
  if (!item || item.id !== body.itemId) throw new Error('Selecciona un objeto del catálogo.');
  const level = integer(body.level === undefined ? 0 : body.level, item.maxLevel, 'Level'), vault = boolean(body.vault === undefined ? false : body.vault, 'Vault');
  const options = creationOptions(body), extended = extensionFields.some(key => Object.hasOwn(body, key));
  const live = state?.canUseLive === true;
  if (state?.online !== false && !live) throw new Error('Sal de la cuenta y actualiza el personaje antes de crear Items.');
  if (live && (vault || extended)) throw new Error('Para crear un Item con Options o enviarlo al Vault, primero sal de la cuenta.');
  if (vault && state.vault === null) throw new Error('Abre el Vault dentro del juego antes de usarlo en el panel.');
  const isFenrir = item.group === 13 && item.number === 37;
  const fenrirVariant = body.fenrirVariant ?? (isFenrir ? 'red' : undefined);
  if (fenrirVariant !== undefined && (!isFenrir || !['red', 'black', 'blue', 'gold'].includes(fenrirVariant))) throw new Error('Elige una variante válida de Fenrir: Red, Black, Blue o Gold.');
  if (extended) {
    const caps = response?.editCapabilities, echo = response?.options, identity = response?.identity;
    if (!caps || response.itemId !== item.id || response.level !== level || identity?.characterName !== name || identity?.characterId !== state?.character?.id
        || !echo || echo.level !== level || ['skill', 'luck', 'optionLevel', 'excellentOptions'].some(key => echo[key] !== (options as any)[key])) throw new Error('Actualiza las capacidades del Item para el personaje y Options elegidos.');
    if (level > caps.maximumLevel || options.skill && caps.skill !== true || options.luck && caps.luck !== true
        || !Array.isArray(caps.optionLevels) || !caps.optionLevels.includes(options.optionLevel) || !Array.isArray(caps.excellent)) throw new Error('Elige solamente Options configuradas para este Item.');
    const mask = caps.excellent.reduce((value: number, option: any) => value | (Number.isInteger(option.mask) && option.mask > 0 && option.mask <= 128 ? option.mask : 0), 0);
    if ((options.excellentOptions & ~mask) !== 0 || options.excellentOptions && caps.skill && !options.skill) throw new Error('Excellent requiere Options configuradas y Skill cuando corresponde.');
    if (options.ancientSetId !== null) {
      const choices = caps.ancientSets?.filter((choice: any) => choice.setId?.toLowerCase() === options.ancientSetId?.toLowerCase());
      if (caps.ancient !== true || caps.ancientClassQualified !== true || caps.ancientDisabledReason !== null || choices?.length !== 1 || !choices[0].bonusLevels?.includes(options.ancientBonusLevel)) throw new Error('Elige un set Ancient y Bonus Level disponibles para este Item, Level y personaje.');
    }
  }
  const tool = live ? 'players_give_item' : 'characters_add_item';
  const args = live ? {characterName: name, item: {group: item.group, number: item.number, level, ...(fenrirVariant ? {fenrirVariant, skill: true} : {})}}
    : {characterName: name, itemId: item.id, level, vault, ...(fenrirVariant ? {fenrirVariant} : {}), ...(extended ? options : {})};
  const boxName = variantName(item, level);
  const title = `Entregar ${boxName ?? item.name}${fenrirVariant ? ' (' + ({red: 'Red', black: 'Black', blue: 'Blue', gold: 'Gold'} as any)[fenrirVariant] + ')' : ''}${!boxName && level ? ' +' + level : ''} a ${name}${vault ? ' en su Vault' : ''}`;
  return {tool, args, title};
}
