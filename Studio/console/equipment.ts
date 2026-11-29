/** Offline item adapter. OpenMU owns requirements, placement and the state-bound confirmation. */
const guid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const storages = ['inventory', 'vault'];
function integer(value: any, minimum: number, maximum: number, field: string) {
  if (!Number.isInteger(value) || value < minimum || value > maximum) throw new Error(`${field}: introduce un entero entre ${minimum} y ${maximum}.`);
  return value;
}
function inputFor(body: any, fields: string[]) {
  const input = body?.payload ?? body;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Revisa los campos del objeto.');
  const allowed = body?.payload ? fields : [...fields, 'action', 'characterName'];
  if (Object.keys(input).some(key => !allowed.includes(key)) || fields.some(key => !Object.hasOwn(input, key))) throw new Error('Revisa los campos del objeto; hay valores ausentes o no permitidos.');
  return input;
}
function sourceItem(state: any, input: any, source: string) {
  if (state?.online !== false) throw new Error('Para editar Equipment, Inventory o Vault, sal de la cuenta y actualiza el personaje.');
  if (!storages.includes(source)) throw new Error('Elige Inventory o Vault como origen.');
  if (typeof input.itemId !== 'string' || !guid.test(input.itemId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(input.itemId)) throw new Error('Selecciona un objeto guardado válido.');
  if (!Array.isArray(state.inventory) || !(Array.isArray(state.vault) || state.vault === null) || !state.storageRules) throw new Error('Actualiza OpenMU y el personaje para consultar Inventory y Vault completos.');
  if (source === 'vault' && !Array.isArray(state.vault)) throw new Error('Abre el Vault dentro del juego antes de usarlo en el panel.');
  const all = [...state.inventory, ...(state.vault ?? [])];
  if (all.filter(item => item.id?.toLowerCase() === input.itemId.toLowerCase()).length !== 1) throw new Error('La identidad del objeto cambió. Actualiza y selecciónalo de nuevo.');
  const item = state[source].find((item: any) => item.id?.toLowerCase() === input.itemId.toLowerCase());
  if (!item) throw new Error('El objeto ya no está en el origen elegido. Actualiza y selecciónalo de nuevo.');
  return item;
}
function prepared(body: any, key: string, payload: any, title: string) {
  if (typeof body.characterName !== 'string' || !/^[a-zA-Z0-9]{3,10}$/.test(body.characterName)) throw new Error('Elige un personaje válido.');
  return {tool: 'characters_update' as const, args: {characterName: body.characterName, patch: JSON.stringify({[key]: payload})}, title};
}
export function prepareEquipment(body: any, state: any) {
  const input = inputFor(body, ['itemId', 'storage', 'level', 'skill', 'luck', 'optionLevel', 'excellentOptions']);
  const item = sourceItem(state, input, input.storage), caps = item.editCapabilities;
  if (!caps?.supported || !Number.isInteger(caps.maximumLevel) || !Array.isArray(caps.optionLevels) || !Array.isArray(caps.excellent)) throw new Error('Este objeto no admite edición de Equipment.');
  const level = integer(input.level, 0, caps.maximumLevel, 'Level');
  if (typeof input.skill !== 'boolean' || typeof input.luck !== 'boolean') throw new Error('Skill y Luck deben ser Sí o No.');
  if (input.skill && !caps.skill || input.luck && !caps.luck) throw new Error('Skill o Luck no están disponibles para este objeto.');
  const optionLevel = integer(input.optionLevel, 0, 255, 'Option');
  if (!caps.optionLevels.includes(optionLevel)) throw new Error('Elige una Option configurada para este objeto.');
  const excellentOptions = integer(input.excellentOptions, 0, 255, 'Excellent');
  const allowedMask = caps.excellent.reduce((mask: number, entry: any) => mask | (Number.isInteger(entry.mask) && entry.mask > 0 && entry.mask <= 128 ? entry.mask : 0), 0);
  if ((excellentOptions & ~allowedMask) !== 0) throw new Error('Elige solamente Excellent Options configuradas para este objeto.');
  const equipment = {itemId: item.id, storage: input.storage, level, skill: input.skill, luck: input.luck, optionLevel, excellentOptions};
  return prepared(body, 'equipment', equipment, `Editar ${typeof item.name === 'string' ? item.name.split('||')[0] : 'Equipment'} de ${body.characterName}: +${level}`);
}
export function prepareInventoryMove(body: any, state: any) {
  const input = inputFor(body, ['itemId', 'from', 'to', 'slot']);
  const item = sourceItem(state, input, input.from), rules = state.storageRules;
  if (!storages.includes(input.to)) throw new Error('Elige Inventory o Vault como destino.');
  if (input.to === 'vault' && !Array.isArray(state.vault)) throw new Error('Abre el Vault dentro del juego antes de usarlo en el panel.');
  if (input.from === 'vault' || input.to === 'vault') {
    const caps = item.storageCapabilities;
    const missing = caps?.transferToVaultDisabledReason === 'missingDefinition' && caps?.transferToInventoryDisabledReason === 'missingDefinition';
    const valid = caps && ['isBoundToCharacter', 'isStorable', 'canTransferToVault', 'canTransferToInventory'].every(key => typeof caps[key] === 'boolean')
      && (missing ? !caps.canTransferToVault && !caps.canTransferToInventory : caps.canTransferToVault === (!caps.isBoundToCharacter && caps.isStorable) && caps.canTransferToInventory === !caps.isBoundToCharacter
        && caps.transferToVaultDisabledReason === (caps.isBoundToCharacter ? 'boundToCharacter' : !caps.isStorable ? 'notStorable' : null)
        && caps.transferToInventoryDisabledReason === (caps.isBoundToCharacter ? 'boundToCharacter' : null));
    if (!valid) throw new Error('Actualiza OpenMU y el personaje para consultar las reglas de almacenamiento de este objeto.');
    const reason = missing ? 'missingDefinition' : input.from !== input.to ? input.to === 'vault' ? caps.transferToVaultDisabledReason : caps.transferToInventoryDisabledReason : !caps.isStorable ? 'notStorable' : null;
    if (reason === 'missingDefinition') throw new Error('El servidor no encuentra la definición de este objeto. Actualiza y vuelve a revisar.');
    if (reason === 'boundToCharacter') throw new Error('Este objeto está ligado al personaje y no puede pasar entre Inventory y Vault.');
    if (reason === 'notStorable') throw new Error('Este objeto no se puede guardar ni mover dentro de Vault.');
  }
  const end = input.to === 'vault' ? rules.vaultEnd : rules.inventoryEnd;
  if (!Number.isInteger(end) || end <= 0 || end > 256) throw new Error('El servidor no ofrece las dimensiones de almacenamiento actuales.');
  const slot = integer(input.slot, 0, end - 1, 'Posición');
  if (input.from === input.to && slot === item.itemSlot) throw new Error('Elige una posición distinta a la actual.');
  if (input.to === 'inventory' && slot < rules.equipmentSlots && !item.editCapabilities?.equipmentSlots?.includes(slot)) throw new Error('Este objeto no corresponde a esa posición de Equipment.');
  // Geometry, occupied cells, class, hands and requirements are checked again by OpenMU.
  return prepared(body, 'inventoryMove', {itemId: item.id, from: input.from, to: input.to, slot}, `Mover ${typeof item.name === 'string' ? item.name.split('||')[0] : 'objeto'} de ${body.characterName} a ${input.to === 'vault' ? 'Vault' : slot < rules.equipmentSlots ? 'Equipment' : 'Inventory'}`);
}
/** Ancient uses a separate exclusive change; the standard Options payload stays unchanged. */
export function prepareAncient(body: any, state: any) {
  const input = inputFor(body, ['itemId', 'storage', 'setId', 'bonusLevel']);
  const item = sourceItem(state, input, input.storage), caps = item.editCapabilities;
  if (!item.advancedOptions || typeof caps?.ancientCanClear !== 'boolean' || !Array.isArray(caps.ancientSets)) throw new Error('Actualiza OpenMU y el personaje para consultar las opciones Ancient disponibles.');
  const bonusLevel = integer(input.bonusLevel, 0, 255, 'Ancient Bonus Level');
  let setId = null, setName = '';
  if (input.setId === null) {
    if (bonusLevel !== 0) throw new Error('Quitar Ancient requiere Bonus Level 0.');
    if (!caps.ancientCanClear) throw new Error('Este objeto no tiene Ancient para quitar.');
  } else {
    if (typeof input.setId !== 'string' || !guid.test(input.setId) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(input.setId)) throw new Error('Elige un set Ancient configurado para este objeto.');
    if (caps.ancient !== true || caps.ancientClassQualified !== true || caps.ancientDisabledReason !== null) throw new Error('No se puede añadir Ancient a este objeto con la clase o configuración actual. Puedes quitar el Ancient existente cuando esté permitido.');
    const choices = caps.ancientSets.filter((choice: any) => typeof choice.setId === 'string' && choice.setId.toLowerCase() === input.setId.toLowerCase());
    if (choices.length !== 1 || !Array.isArray(choices[0].bonusLevels) || !choices[0].bonusLevels.includes(bonusLevel)) throw new Error('Elige un set y Bonus Level ofrecidos por el servidor para este objeto.');
    setId = choices[0].setId;
    setName = typeof choices[0].name === 'string' ? choices[0].name.split('||')[0] : 'Ancient';
  }
  return prepared(body, 'equipmentAncient', {itemId: item.id, storage: input.storage, setId, bonusLevel}, `${setId === null ? 'Quitar Ancient de' : 'Ajustar Ancient ' + setName + ' en'} ${typeof item.name === 'string' ? item.name.split('||')[0] : 'Equipment'} de ${body.characterName}`);
}
