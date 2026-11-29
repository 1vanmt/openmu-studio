const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text = value => typeof value === 'string' ? value.split('||')[0] : value?.valueInNeutralLanguage ?? 'Objeto';
const gearSlots = ['Left hand', 'Right hand', 'Helm', 'Armor', 'Pants', 'Gloves', 'Boots', 'Wings', 'Pet / Helper', 'Pendant', 'Ring 1', 'Ring 2'];
const idOf = item => item?.id;
const charName = data => typeof data === 'string' ? data : data?.character?.name;
const optionsOf = item => item?.currentOptions;
const sourceItems = (data, storage) => Array.isArray(data?.[storage]) ? data[storage] : [];
const signature = item => JSON.stringify([item?.itemSlot, item?.currentOptions, item?.advancedOptions, item?.editCapabilities, item?.storageCapabilities]);
const stamp = (name, storage, id) => JSON.stringify([name, storage, id]);
const symbols = ['⚔', '⚒', '♠', '⚑', '➶', '⚚', '⛨', '♜', '♙', 'Ⅱ', '✋', '⌁', '⋈', '✧', '◆', '▤'];
const placeOf = snapshot => `${snapshot.storage === 'vault' ? 'Vault' : snapshot.slot < 12 ? 'Equipment' : 'Inventory'} · ${snapshot.storage !== 'vault' && snapshot.slot < 12 ? gearSlots[snapshot.slot] : `posición ${snapshot.slot}`}`;
const ancientSetNames = sets => sets.map(set => typeof set.name === 'string' && set.name ? text(set.name) : 'Set Ancient sin nombre disponible').join(' · ') || 'Sin Ancient';
const ancientBonusNames = bonuses => bonuses.map(bonus => `${typeof bonus.name === 'string' && bonus.name ? text(bonus.name) : 'Ancient Bonus sin nombre disponible'} · Level ${bonus.level}`).join(' · ') || 'Sin Ancient Bonus';
function ancientReason(caps) {
  if (caps?.ancientClassQualified === false) return 'La clase del personaje no puede usar este objeto. Puedes quitar el Ancient existente si está permitido.';
  const reason = caps?.ancientDisabledReason;
  if (typeof reason !== 'string' || !reason) return 'No hay un set Ancient disponible para este objeto y su Level actual.';
  if (/Harmony/i.test(reason)) return 'No se puede añadir Ancient mientras el objeto tenga Harmony. Harmony se conserva.';
  if (/Socket/i.test(reason)) return 'Este editor no combina Ancient con objetos Socket. Los Sockets se conservan.';
  return 'No hay un set Ancient y un Bonus válidos en la configuración actual para este objeto y su Level.';
}
function ancientDefaults(item) {
  const existing = item?.advancedOptions?.ancientSets ?? [], bonuses = item?.advancedOptions?.ancientBonusOptions ?? [];
  const choice = item?.editCapabilities?.ancientSets?.find(choice => existing.length === 1 && choice.setId === existing[0].setId);
  const bonusLevel = bonuses.length === 1 ? bonuses[0].level : bonuses.length === 0 ? 0 : null;
  return choice && choice.bonusLevels?.includes(bonusLevel) ? {setId:choice.setId,bonusLevel} : {setId:'',bonusLevel:null};
}
function ancientPreview(result) {
  const before = result.before?.equipmentAncient, after = result.after?.equipmentAncient;
  const nullableString = value => typeof value === 'string' || value === null;
  const valid = snapshot => snapshot && typeof snapshot.itemId === 'string' && snapshot.itemId.length > 0 && nullableString(snapshot.name) && ['inventory','vault'].includes(snapshot.storage) && Number.isInteger(snapshot.slot) && snapshot.slot >= 0 && snapshot.slot <= 255 && Number.isInteger(snapshot.level) && snapshot.level >= 0
    && Array.isArray(snapshot.ancientSets) && snapshot.ancientSets.every(set => set && nullableString(set.setId) && nullableString(set.name) && Number.isInteger(set.discriminator))
    && Array.isArray(snapshot.ancientBonusOptions) && snapshot.ancientBonusOptions.every(bonus => bonus && nullableString(bonus.optionId) && nullableString(bonus.name) && Number.isInteger(bonus.level) && Number.isInteger(bonus.index));
  const requirementsValid = after?.requirements === null || Array.isArray(after?.requirements) && after.requirements.every(row => row && typeof row.attribute === 'string' && row.actual !== undefined && row.required !== undefined);
  if (!valid(before) || !valid(after) || before.itemId !== after.itemId || before.storage !== after.storage || before.slot !== after.slot || before.level !== after.level || typeof after.policy !== 'string' || !after.policy.length || !requirementsValid) throw new Error('La vista previa Ancient está incompleta o cambió el objeto. Actualiza y vuelve a revisar.');
  const fields = {'Objeto':text(after.name), 'Ubicación':placeOf(after), 'Level':`+${after.level}`, 'Ancient set':`${ancientSetNames(before.ancientSets)} → ${ancientSetNames(after.ancientSets)}`, 'Ancient Bonus':`${ancientBonusNames(before.ancientBonusOptions)} → ${ancientBonusNames(after.ancientBonusOptions)}`};
  if (after.requirements?.length) fields['Requirements comprobados'] = after.requirements.map(r => `${r.attribute}: ${r.actual} / ${r.required}`).join(' · ');
  fields['Se conserva'] = 'Identidad del objeto, Durability, Options normales, otros sets, Harmony, Sockets, Stats, Skills y Resets. Solo cambia Ancient y su Bonus.';
  return fields;
}
function cells(item, slot, start, rowSize) {
  const width = item.width, height = item.height, offset = slot - start;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || offset < 0 || offset % rowSize + width > rowSize) return null;
  return Array.from({length: height}, (_, y) => Array.from({length: width}, (_, x) => slot + y * rowSize + x)).flat();
}
/** Directional rules are projected by OpenMU; old or inconsistent metadata grants no Vault access. */
export function storageMoveStatus(item, from, destination) {
  const to = destination === 'equipment' ? 'inventory' : destination;
  if (!['inventory','vault'].includes(from) || !['inventory','vault'].includes(to)) return {allowed:false,reason:'invalidStorage',message:'Elige un destino válido.'};
  if (from !== 'vault' && to !== 'vault') return {allowed:true,reason:null,message:null};
  const caps = item?.storageCapabilities;
  const missing = caps?.transferToVaultDisabledReason === 'missingDefinition' && caps?.transferToInventoryDisabledReason === 'missingDefinition';
  const valid = caps && ['isBoundToCharacter','isStorable','canTransferToVault','canTransferToInventory'].every(key => typeof caps[key] === 'boolean')
    && (missing ? !caps.canTransferToVault && !caps.canTransferToInventory : caps.canTransferToVault === (!caps.isBoundToCharacter && caps.isStorable) && caps.canTransferToInventory === !caps.isBoundToCharacter
      && caps.transferToVaultDisabledReason === (caps.isBoundToCharacter ? 'boundToCharacter' : !caps.isStorable ? 'notStorable' : null)
      && caps.transferToInventoryDisabledReason === (caps.isBoundToCharacter ? 'boundToCharacter' : null));
  if (!valid) return {allowed:false,reason:'metadataUnavailable',message:'Actualiza OpenMU y el personaje para consultar las reglas de almacenamiento de este objeto.'};
  const reason = missing ? 'missingDefinition' : from !== to ? to === 'vault' ? caps.transferToVaultDisabledReason : caps.transferToInventoryDisabledReason : !caps.isStorable ? 'notStorable' : null;
  const message = reason === 'missingDefinition' ? 'El servidor no encuentra la definición de este objeto. Actualiza y vuelve a revisar.'
    : reason === 'boundToCharacter' ? 'Este objeto está ligado al personaje y no puede pasar entre Inventory y Vault.'
    : reason === 'notStorable' ? 'Este objeto no se puede guardar ni mover dentro de Vault.' : null;
  return {allowed:reason === null,reason,message};
}
/** Advisory geometry for the grid. OpenMU rechecks storage, occupancy and gameplay requirements. Ends are exclusive. */
export function availableMoveSlots(data, item, from, destination) {
  const rules = data?.storageRules;
  if (!rules || !item || !Number.isInteger(rules.rowSize) || rules.rowSize < 1) return [];
  if (destination === 'vault' && !Array.isArray(data.vault)) return [];
  if (destination === 'equipment') {
    const occupied = new Set(sourceItems(data, 'inventory').filter(other => !(from === 'inventory' && idOf(other) === idOf(item))).map(other => other.itemSlot));
    return (item.editCapabilities?.equipmentSlots ?? []).filter(slot => Number.isInteger(slot) && slot >= 0 && slot < rules.equipmentSlots && !occupied.has(slot) && !(from === 'inventory' && slot === item.itemSlot));
  }
  const segments = destination === 'vault' ? rules.vaultSegments : rules.inventorySegments;
  if (!Array.isArray(segments)) return [];
  const occupied = new Set();
  for (const other of sourceItems(data, destination)) {
    if (destination === from && idOf(other) === idOf(item)) continue;
    const segment = segments.find(s => other.itemSlot >= s.start && other.itemSlot < s.end);
    if (!segment) continue;
    const footprint = cells(other, other.itemSlot, segment.start, rules.rowSize);
    // Unknown dimensions fail closed instead of suggesting an apparently free destination.
    if (!footprint || footprint.some(slot => slot >= segment.end)) return [];
    footprint.forEach(slot => occupied.add(slot));
  }
  return segments.flatMap(segment => {
    if (!Number.isInteger(segment.start) || !Number.isInteger(segment.end) || segment.end <= segment.start || segment.end - segment.start > 256) return [];
    const result = [];
    for (let slot = segment.start; slot < segment.end; slot++) {
      const footprint = cells(item, slot, segment.start, rules.rowSize);
      if (footprint && footprint.every(cell => cell < segment.end && !occupied.has(cell)) && !(destination === from && slot === item.itemSlot)) result.push(slot);
    }
    return result;
  });
}
/** Only the fresh MCP preview is authoritative; do not construct the review from the editor draft. */
export function renderEquipmentPreview(result, body) {
  if (body.action === 'equipmentAncient') return ancientPreview(result);
  const key = body.action === 'equipment' ? 'equipment' : body.action === 'inventoryMove' ? 'inventoryMove' : null;
  const before = key && result.before?.[key], after = key && result.after?.[key];
  const required = ['itemId', 'storage', 'slot', 'level', 'skill', 'luck', 'optionLevel', 'excellentOptions'];
  if (!before || !after || required.some(key => before[key] === undefined || after[key] === undefined) || before.itemId !== after.itemId || typeof after.name !== 'string' || typeof after.policy !== 'string') throw new Error('La vista previa de Equipment está incompleta. Actualiza y vuelve a revisar.');
  const arrow = (a, b) => `${a} → ${b}`;
  const yes = value => value ? 'Sí' : 'No';
  if (!Array.isArray(before.excellentNames) || !Array.isArray(after.excellentNames)) throw new Error('La vista previa no incluye los nombres de Excellent Options. Actualiza antes de confirmar.');
  const excellent = snapshot => snapshot.excellentNames.map(text).join(' · ') || 'Sin Excellent';
  const fields = {'Objeto': text(after.name), 'Destino': arrow(placeOf(before), placeOf(after)), 'Level': arrow('+' + before.level, '+' + after.level), 'Skill': arrow(yes(before.skill), yes(after.skill)), 'Luck': arrow(yes(before.luck), yes(after.luck)), 'Option': arrow(before.optionLevel, after.optionLevel), 'Excellent': arrow(excellent(before), excellent(after))};
  if (Array.isArray(after.requirements) && after.requirements.length) fields['Requirements comprobados'] = after.requirements.map(r => `${r.attribute}: ${r.actual} / ${r.required}`).join(' · ');
  fields['Se conserva'] = 'Durability, identidad del objeto, Ancient, Harmony, Sockets, Stats, Skills, Resets y los demás objetos.';
  return fields;
}
export function createEquipmentEditor({root, getCharacter, preview, onError = () => {}}) {
  let data = null, selected = null, destination = 'inventory', chosenSlot = null;
  const drafts = new Map(), ancientDrafts = new Map();
  root.classList.add('equipment-editor');
  const itemNow = () => selected && sourceItems(data, selected.storage).find(item => idOf(item) === selected.id);
  const draftKey = () => selected && stamp(charName(data), selected.storage, selected.id);
  function readDraft() {
    if (!selected || !itemNow()) return;
    readAncientDraft();
    const form = root.querySelector('[data-eq-form]');
    if (!form) return;
    const field = name => form.querySelector(`[name="${name}"]`);
    const values = {level: Number(field('level').value), skill: field('skill').checked, luck: field('luck').checked, optionLevel: Number(field('optionLevel').value), excellentOptions: [...form.querySelectorAll('[name="excellent"]:checked')].reduce((mask, input) => mask | Number(input.value), 0)};
    const key = draftKey();
    if (JSON.stringify(values) === JSON.stringify(optionsOf(itemNow()))) drafts.delete(key);
    else drafts.set(key, {sourceSignature: signature(itemNow()), values});
    root.querySelector('[data-draft-note]').hidden = !drafts.has(key);
  }
  function readAncientDraft() {
    const form = root.querySelector('[data-ancient-form]');
    if (!form || !selected || !itemNow()) return;
    const set = form.querySelector('[name="ancientSet"]'), bonus = form.querySelector('[name="ancientBonus"]');
    if (!set || !bonus) return;
    const values = {setId:set.value,bonusLevel:bonus.value === '' ? null : Number(bonus.value)}, key = draftKey();
    if (JSON.stringify(values) === JSON.stringify(ancientDefaults(itemNow()))) ancientDrafts.delete(key);
    else ancientDrafts.set(key, {sourceSignature:signature(itemNow()),values});
  }
  function render() {
    const item = itemNow(), name = charName(data), offline = data?.online === false;
    if (!name) {root.innerHTML = '<p class="small muted">Elige un personaje para consultar sus objetos guardados.</p>'; return;}
    const buckets = [['Equipment', 'inventory', true], ['Inventory', 'inventory', false], ['Vault', 'vault', false]];
    root.innerHTML = `<div class="eq-heading"><div><p class="eyebrow">OBJETOS GUARDADOS</p><h3>Editar Equipment y mover objetos</h3></div><span class="badge">${offline ? 'Desconectado' : 'Solo consulta'}</span></div><p class="eq-note">${offline ? 'Elige un objeto. Cada cambio requiere revisar y confirmar antes de guardar.' : 'Sal de la cuenta y actualiza el personaje para editar o mover objetos.'}</p><div class="eq-sources">${buckets.map(([label, storage, equipped]) => {
      const items = sourceItems(data, storage).filter(i => storage === 'vault' || (i.itemSlot < (data.storageRules?.equipmentSlots ?? 12)) === equipped);
      return `<details${storage === 'vault' || (selected?.storage === storage && (itemNow()?.itemSlot < (data.storageRules?.equipmentSlots ?? 12)) === equipped) ? ' open' : ''}><summary>${label} <span>${items.length}</span></summary><div class="eq-item-list">${items.map(i => `<button type="button" data-eq-item="${esc(idOf(i))}" data-storage="${storage}" class="eq-item${selected?.id === idOf(i) && selected?.storage === storage ? ' selected' : ''}" aria-pressed="${selected?.id === idOf(i) && selected?.storage === storage}"><span aria-hidden="true">${symbols[i.group] ?? '✧'}</span><span><strong>${esc(text(i.name))}</strong><small>+${i.currentOptions?.level ?? i.level ?? 0}${equipped ? ' · ' + esc(gearSlots[i.itemSlot] ?? 'Equipment') : ''}</small></span></button>`).join('') || '<p class="small muted">Sin objetos guardados.</p>'}</div></details>`;
    }).join('')}</div>${item ? editorMarkup(item, offline) : '<p class="eq-empty">Selecciona un objeto de Equipment, Inventory o Vault para ver sus opciones.</p>'}`;
    root.querySelectorAll('[data-eq-item]').forEach(button => button.onclick = () => select({id: button.dataset.eqItem}, button.dataset.storage));
    if (!item) return;
    const form = root.querySelector('[data-eq-form]');
    form?.addEventListener('input', readDraft);
    form?.addEventListener('change', readDraft);
    form?.addEventListener('submit', event => {event.preventDefault();readDraft();run(event.submitter, 'equipment');});
    root.querySelector('[data-discard-eq]')?.addEventListener('click', () => {drafts.delete(draftKey());render();});
    const ancientForm = root.querySelector('[data-ancient-form]');
    ancientForm?.addEventListener('submit', event => {event.preventDefault();readDraft();run(event.submitter, 'equipmentAncient');});
    ancientForm?.addEventListener('change', event => {
      readDraft();
      if (event.target.name === 'ancientSet') {
        const setId = event.target.value, choice = itemNow()?.editCapabilities?.ancientSets?.find(choice => choice.setId === setId);
        ancientDrafts.set(draftKey(), {sourceSignature:signature(itemNow()),values:{setId,bonusLevel:choice?.bonusLevels?.[0] ?? null}});
      }
      render();
    });
    root.querySelector('[data-clear-ancient]')?.addEventListener('click', event => {readDraft();run(event.currentTarget, 'equipmentAncient', {setId:null,bonusLevel:0});});
    root.querySelector('[data-discard-ancient]')?.addEventListener('click', () => {readDraft();ancientDrafts.delete(draftKey());render();});
    root.querySelector('[data-eq-destination]').onchange = event => {readDraft();destination = event.target.value;chosenSlot = null;render();};
    root.querySelectorAll('[data-move-slot]').forEach(button => button.onclick = () => {readDraft();chosenSlot = Number(button.dataset.moveSlot);render();});
    root.querySelector('[data-move-preview]').onclick = event => run(event.currentTarget, 'inventoryMove');
  }
  function ancientMarkup(item, offline) {
    const advanced = item.advancedOptions, caps = item.editCapabilities;
    const ready = advanced && Array.isArray(advanced.ancientSets) && Array.isArray(advanced.ancientBonusOptions) && typeof caps?.ancientCanClear === 'boolean' && Array.isArray(caps.ancientSets);
    const preserved = `<div class="eq-advanced-readonly"><p><strong>Harmony</strong> · Solo consulta. Se conserva: su edición requiere validar las Options y el Level del objeto.</p><p><strong>Sockets</strong> · Solo consulta. Se conservan: su edición requiere validar Seeds, Spheres, casillas y Bonus.</p></div>`;
    if (!ready) return `<section class="eq-ancient"><h3>Ancient</h3><p class="eq-note">Esta versión del servidor no ofrece los datos necesarios para editar Ancient. Actualiza OpenMU y vuelve a consultar el personaje.</p>${preserved}</section>`;
    const draft = ancientDrafts.get(draftKey()), values = draft?.values ?? ancientDefaults(item);
    const canAdd = caps.ancient === true && caps.ancientClassQualified === true && caps.ancientDisabledReason === null && caps.ancientSets.length > 0;
    const choices = caps.ancientSets, choice = choices.find(choice => choice.setId === values.setId), levels = choice?.bonusLevels ?? [];
    const validChoice = canAdd && !!choice && levels.includes(values.bonusLevel);
    const current = `<dl class="eq-ancient-current"><dt>Ancient actual</dt><dd>${esc(ancientSetNames(advanced.ancientSets))}</dd><dt>Ancient Bonus actual</dt><dd>${esc(ancientBonusNames(advanced.ancientBonusOptions))}</dd></dl>`;
    const form = canAdd ? `<form data-ancient-form><fieldset${offline ? '' : ' disabled'}><div class="eq-option-fields"><label>Ancient set<select name="ancientSet"><option value="">Elige un set Ancient</option>${choices.map(set => `<option value="${esc(set.setId)}"${values.setId === set.setId ? ' selected' : ''}>${esc(text(set.name))}</option>`).join('')}</select></label><label>Ancient Bonus<select name="ancientBonus"${choice ? '' : ' disabled'}>${choice ? levels.map(level => `<option value="${level}"${values.bonusLevel === level ? ' selected' : ''}>${level === 0 && !choice.bonusName ? 'Sin Bonus adicional' : 'Level ' + level}</option>`).join('') : '<option value="">Elige primero un set</option>'}</select></label></div>${choice?.bonusName ? `<p class="eq-note">Bonus: ${esc(text(choice.bonusName))}</p>` : ''}<button class="primary" type="submit"${validChoice ? '' : ' disabled'}>Revisar Ancient</button></fieldset>${draft ? '<p class="eq-draft">Tienes Ancient preparado sin guardar. <button type="button" data-discard-ancient class="text-button">Descartar</button></p>' : ''}</form>` : `<p class="eq-note">${esc(ancientReason(caps))}</p>`;
    return `<section class="eq-ancient"><h3>Ancient</h3>${current}${form}${caps.ancientCanClear ? `<p class="eq-note">Quitar Ancient elimina solo su pertenencia al set y su Ancient Bonus. Requiere revisar y confirmar.</p><button class="secondary" type="button" data-clear-ancient${offline ? '' : ' disabled'}>Revisar quitar Ancient</button>` : ''}<p class="eq-policy">Ancient se revisa por separado de las Options normales. Solo se ofrecen los sets y Bonus configurados para este objeto y su Level.</p>${preserved}</section>`;
  }
  function editorMarkup(item, offline) {
    const caps = item.editCapabilities, draft = drafts.get(draftKey()), values = draft?.values ?? optionsOf(item);
    const editable = !!caps?.supported && !!values && offline;
    const controls = values && caps?.supported ? `<form data-eq-form><fieldset${editable ? '' : ' disabled'}><div class="eq-option-fields"><label>Level <input name="level" type="number" min="0" max="${caps.maximumLevel}" step="1" required value="${esc(values.level)}"></label><label>Option <select name="optionLevel">${(caps.optionLevels ?? []).map(value => `<option value="${value}"${value === values.optionLevel ? ' selected' : ''}>${value === 0 ? 'Sin Option' : 'Option ' + value}</option>`).join('')}</select></label><label class="eq-checkbox"><input name="skill" type="checkbox"${values.skill ? ' checked' : ''}${caps.skill ? '' : ' disabled'}>Skill${caps.skill ? '' : ' · no disponible'}</label><label class="eq-checkbox"><input name="luck" type="checkbox"${values.luck ? ' checked' : ''}${caps.luck ? '' : ' disabled'}>Luck${caps.luck ? '' : ' · no disponible'}</label></div><fieldset class="eq-excellent"><legend>Excellent Options</legend>${(caps.excellent ?? []).map(option => `<label class="eq-checkbox"><input type="checkbox" name="excellent" value="${option.mask}"${values.excellentOptions & option.mask ? ' checked' : ''}>${esc(text(option.name))}</label>`).join('') || '<p class="small muted">Este objeto no ofrece Excellent Options.</p>'}</fieldset><button class="primary" type="submit">Revisar Options</button></fieldset><p class="eq-draft" data-draft-note${draft ? '' : ' hidden'}>Tienes Options preparadas sin guardar. <button type="button" data-discard-eq class="text-button">Descartar</button></p></form>` : '<p class="eq-note">Este objeto no admite edición de Options. Puedes revisar un movimiento permitido.</p>';
    const destinationStatus = value => value === 'vault' && !Array.isArray(data.vault) ? {allowed:false,message:'Abre el Vault dentro del juego antes de usarlo en el panel.'} : storageMoveStatus(item, selected.storage, value);
    const movement = destinationStatus(destination), transfer = destinationStatus(selected.storage === 'vault' ? 'inventory' : 'vault');
    const slots = movement.allowed ? availableMoveSlots(data, item, selected.storage, destination) : [];
    if (!slots.includes(chosenSlot)) chosenSlot = null;
    const segments = destination === 'equipment' ? [{start: 0, end: data.storageRules?.equipmentSlots ?? 12}] : data.storageRules?.[destination === 'vault' ? 'vaultSegments' : 'inventorySegments'] ?? [];
    return `<section class="eq-selected"><div class="eq-selected-heading"><span aria-hidden="true">${symbols[item.group] ?? '✧'}</span><div><h3>${esc(text(item.name))}</h3><p>${selected.storage === 'vault' ? 'Vault' : item.equipped ? 'Equipment' : 'Inventory'} · Durability ${esc(item.durability ?? '—')}</p></div></div>${controls}${ancientMarkup(item, offline)}<section class="eq-move"><h3>Mover este objeto</h3><p class="eq-note">Elige un destino y una casilla libre. OpenMU comprobará espacio, clase, Stats y uso de ambas manos.</p>${transfer.message ? `<p class="eq-note" data-storage-restriction>${esc(transfer.message)}</p>` : ''}<label>Destino <select data-eq-destination${offline && data.storageRules ? '' : ' disabled'}>${['inventory','equipment','vault'].map(value => {const status=destinationStatus(value);return `<option value="${value}"${destination === value ? ' selected' : ''}${status.allowed ? '' : ` disabled title="${esc(status.message)}"`}>${({inventory:'Inventory',equipment:'Equipment',vault:'Vault'})[value]}${status.allowed ? '' : ' · no disponible'}</option>`;}).join('')}</select></label><div class="eq-destination-grids">${segments.map((segment, index) => `<div class="eq-destination-segment"><p class="small muted">${destination === 'equipment' ? 'Equipment' : `${destination === 'vault' ? 'Vault' : 'Inventory'}${segments.length > 1 ? ' · sección ' + (index + 1) : ''}`}</p><div class="eq-slot-grid${destination === 'equipment' ? ' eq-gear-slots' : ''}">${Array.from({length: Math.max(0, Math.min(256, segment.end - segment.start))}, (_, i) => segment.start + i).map(slot => `<button type="button" data-move-slot="${slot}"${offline && slots.includes(slot) ? '' : ' disabled'} aria-label="${esc(destination === 'equipment' ? gearSlots[slot] : 'Fila ' + (Math.floor((slot - segment.start) / data.storageRules.rowSize) + 1) + ', columna ' + ((slot - segment.start) % data.storageRules.rowSize + 1))}" aria-pressed="${chosenSlot === slot}" class="eq-slot${chosenSlot === slot ? ' chosen' : ''}">${destination === 'equipment' ? esc(gearSlots[slot]) : chosenSlot === slot ? '✓' : slots.includes(slot) ? '·' : '×'}</button>`).join('')}</div></div>`).join('')}</div><p class="eq-note" role="status">${!movement.allowed ? esc(movement.message) : chosenSlot !== null ? 'Posición elegida. Revisa el movimiento antes de guardar.' : slots.length ? 'Las casillas claras permiten comenzar a colocar el objeto.' : 'No hay una posición libre compatible en este destino.'}</p><button class="secondary" type="button" data-move-preview${offline && chosenSlot !== null ? '' : ' disabled'}>Revisar movimiento</button></section></section>`;
  }
  async function run(button, action, ancientOverride) {
    if (button?.disabled) return;
    const current = getCharacter(), name = charName(data), item = itemNow(), origin = selected && {...selected};
    if (!item || !origin || charName(current) !== name || data.online !== false || (typeof current === 'object' && current?.online !== false)) {onError(new Error('La selección cambió o la cuenta está conectada. Actualiza antes de revisar.'));return;}
    const currentItem = typeof current === 'object' ? sourceItems(current, origin.storage).find(i => idOf(i) === origin.id) : item;
    if (!currentItem || signature(currentItem) !== signature(item)) {onError(new Error('El objeto cambió. Actualiza y selecciónalo de nuevo.'));return;}
    let payload;
    if (action === 'equipmentAncient') {
      const values = ancientOverride ?? ancientDrafts.get(draftKey())?.values ?? ancientDefaults(item), caps = item.editCapabilities;
      const clear = values.setId === null;
      const choice = caps?.ancientSets?.find(choice => choice.setId === values.setId);
      if (!item.advancedOptions || (clear ? caps?.ancientCanClear !== true || values.bonusLevel !== 0 : caps?.ancient !== true || caps?.ancientClassQualified !== true || caps?.ancientDisabledReason !== null || !choice?.bonusLevels?.includes(values.bonusLevel))) {onError(new Error('Las opciones Ancient cambiaron o no están disponibles. Actualiza y vuelve a revisar.'));return;}
      payload = {itemId:origin.id,storage:origin.storage,setId:values.setId,bonusLevel:values.bonusLevel};
    } else if (action === 'equipment') payload = {itemId: origin.id, storage: origin.storage, ...(drafts.get(draftKey())?.values ?? optionsOf(item))};
    else payload = {itemId: origin.id, from: origin.storage, to: destination === 'equipment' ? 'inventory' : destination, slot: chosenSlot};
    if (action === 'inventoryMove') {
      const movement = storageMoveStatus(item, origin.storage, destination);
      if (!movement.allowed) {onError(new Error(movement.message));return;}
      if (!availableMoveSlots(data, item, origin.storage, destination).includes(chosenSlot)) {onError(new Error('Elige una posición libre antes de revisar.'));return;}
    }
    button.disabled = true;
    try {await preview({action, characterName: name, payload});} catch (error) {onError(error);} finally {if (button.isConnected) button.disabled = false;}
  }
  function select(item, storage = 'inventory') {
    readDraft();
    if (!['inventory', 'vault'].includes(storage) || !sourceItems(data, storage).some(current => idOf(current) === idOf(item))) {selected = null;render();return;}
    selected = {id: idOf(item), storage}; chosenSlot = null; destination = storage;render();
  }
  function update(next) {
    readDraft();
    const oldName = charName(data); data = next;
    if (oldName !== charName(next)) {selected = null;chosenSlot = null;}
    for (const collection of [drafts, ancientDrafts]) for (const [key, draft] of collection) {
      const [name, storage, id] = JSON.parse(key);
      if (name !== charName(next)) continue;
      const item = sourceItems(next, storage).find(item => idOf(item) === id);
      if (!item || signature(item) !== draft.sourceSignature) collection.delete(key);
    }
    if (selected && !itemNow()) selected = null;
    render();
  }
  function clear() {readDraft();data = null;selected = null;chosenSlot = null;render();}
  render();
  return {update, select, clear};
}


