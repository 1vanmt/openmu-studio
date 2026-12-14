import {BOX_NAMES} from './public/item-variants.js';
import {availableMoveSlots} from './public/equipment-editor.js';
import {isBatchJewel,snapshotReadStatus} from './public/studio/model.js';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const emptyId = '00000000-0000-0000-0000-000000000000';
const id = (value: unknown): value is string => typeof value === 'string' && uuid.test(value) && value !== emptyId;
const identityFields = ['accountName', 'accountId', 'characterName', 'characterId'] as const;

export type KundunBatchRequest = {
  action: 'itemBatch'; characterName: string; itemId: string; level: number; quantity: number; vault: boolean;
};
type Identity = Record<(typeof identityFields)[number], string>;

export function validateKundunBatchRequest(body: any): asserts body is KundunBatchRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)
    || Object.keys(body).sort().join('|') !== 'action|characterName|itemId|level|quantity|vault'
    || body.action !== 'itemBatch' || typeof body.characterName !== 'string' || !/^[A-Za-z0-9]{3,10}$/.test(body.characterName)
    || !id(body.itemId) || typeof body.vault !== 'boolean'
    || !Number.isInteger(body.quantity) || body.quantity < 2 || body.quantity > 30
    || !Number.isInteger(body.level) || body.level !== 0 && (body.level < 8 || body.level > 12)) {
    throw new Error('Elige una Box of Kundun +1 a +5 o un Jewel, una cantidad entera de 2 a 30 y el destino.');
  }
}

export function prepareKundunBatch(body: KundunBatchRequest, state: any, identity: Identity, configurationId: string, item: any) {
  validateKundunBatchRequest(body);
  if (!id(configurationId) || !id(identity?.accountId) || !id(identity?.characterId) || !identity.accountName
    || body.characterName !== identity.characterName || state?.online !== false || state?.accountOnline !== false) {
    throw new Error('Desconecta la cuenta, detén Offline Helper y consulta de nuevo el personaje antes de entregar el lote.');
  }
  const kind = item?.group === 14 && item.number === 11 && body.level >= 8 ? 'box' : isBatchJewel(item) && body.level === 0 ? 'jewel' : null;
  if (item?.id !== body.itemId || !kind || item.width !== 1 || item.height !== 1
    || !Number.isInteger(item.maxLevel) || body.level > item.maxLevel) {
    throw new Error('La variante seleccionada no está disponible para entrega por lote.');
  }
  const data = {...state, identity};
  const snapshot = snapshotReadStatus(data);
  if (!snapshot.ready) throw new Error(snapshot.message);
  if (body.vault && state.vault === null) {
    throw new Error('Abre el Vault Keeper dentro del juego para crear el Vault, sal y actualiza.');
  }
  const storageId = body.vault ? state.storageIdentity?.vaultId : state.storageIdentity?.inventoryId;
  if (!id(storageId)) throw new Error('OpenMU no identificó el almacenamiento de destino. Actualiza el personaje.');
  const destination = body.vault ? 'vault' : 'inventory';
  const freeSlots: number[] = availableMoveSlots(data, {width: 1, height: 1}, null, destination);
  if (freeSlots.length < body.quantity) {
    const label = body.vault ? 'Vault' : 'Inventory';
    throw new Error(`${label} tiene ${freeSlots.length} casillas libres. Para ${body.quantity} Items necesitas ${body.quantity}. Libera espacio o reduce la cantidad.`);
  }
  return {
    tool: 'studio_items_kundun_batch',
    args: {configurationId, ...identity, itemId: body.itemId, level: body.level, quantity: body.quantity, vault: body.vault},
    target: body.itemId,
    title: `Entregar ${body.quantity} × ${kind === 'box' ? BOX_NAMES[body.level] : item.name} a ${body.characterName}`,
    storageId,
    freeSlots,
  };
}

export function verifyKundunBatchDetails(review: any, request: KundunBatchRequest, identity: Record<string,string> | undefined) {
  validateKundunBatchRequest(request);
  const batch = review?.after?.itemBatch;
  if (!batch || !identity || ![review.before, review.after].every(side =>
    side?.id === identity.characterId && identityFields.every(key => side.identity?.[key] === identity[key]))
    || !id(review.before.storageId) || review.after.storageId !== review.before.storageId
    || typeof review.before.storageFingerprint !== 'string' || !/^[a-f0-9]{64}$/i.test(review.before.storageFingerprint)
    || review.after.storageFingerprint !== review.before.storageFingerprint
    || review.action !== 'itemBatch' || review.targetId !== request.itemId || review.restartRequired !== false
    || batch.itemId !== request.itemId || batch.level !== request.level || batch.quantity !== request.quantity || batch.vault !== request.vault
    || typeof batch.name !== 'string' || !batch.name.trim() || batch.name.length > 256
    || !Number.isInteger(batch.freeBefore) || batch.freeBefore < request.quantity || batch.freeBefore > 256
    || !Array.isArray(batch.slots) || batch.slots.length !== request.quantity || new Set(batch.slots).size !== request.quantity
    || batch.slots.some((slot: unknown) => typeof slot !== 'number' || !Number.isInteger(slot) || slot < (request.vault ? 0 : 12) || slot > 255)) {
    throw new Error('OpenMU no confirmó la variante, la cantidad y las casillas del lote para la cuenta elegida.');
  }
  return batch;
}

export function verifyKundunBatchPreview(result: any, request: KundunBatchRequest, prepared: ReturnType<typeof prepareKundunBatch>) {
  if (typeof result?.confirmationToken !== 'string' || !/^[a-f0-9]{64}$/i.test(result.confirmationToken)
    || !Number.isFinite(Date.parse(result.expiresAt)) || Date.parse(result.expiresAt) <= Date.now()
    || result.configurationId !== prepared.args.configurationId) {
    throw new Error('OpenMU no devolvió una revisión vigente para la configuración elegida.');
  }
  const batch = verifyKundunBatchDetails({...result.change, action: result.action, targetId: result.targetId,
    restartRequired: result.restartRequired}, request, prepared.args);
  const openSlots = new Set(prepared.freeSlots);
  if (result.change.before.storageId !== prepared.storageId || batch.freeBefore !== openSlots.size || batch.slots.some((slot: number) => !openSlots.has(slot))) {
    throw new Error('El espacio disponible cambió durante la consulta. Actualiza y revisa de nuevo el lote.');
  }
}
