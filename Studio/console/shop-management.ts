/** Closed shop-specific transport; no browser-supplied tool, path or credentials. */
type Invoker = (operation: string, args: Record<string, unknown>) => Promise<any>;
const identifier = (value: unknown) => {
  if (typeof value !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value)) throw new Error('Actualiza la tienda y elige una identidad válida.');
  return value;
};
const fingerprint = (value: unknown) => {
  if (typeof value !== 'string' || !/^[a-f0-9]{64}$/i.test(value)) throw new Error('Actualiza la distribución guardada de la tienda.');
  return value;
};
function closed(value: any, allowed: string[]) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) throw new Error('La propuesta contiene campos no permitidos.');
}
function integer(value: unknown, min: number, max: number) {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) throw new Error(`Introduce un entero entre ${min} y ${max}.`);
  return value;
}
export function shopOptions(value: any) {
  closed(value, ['skill', 'luck', 'optionLevel', 'excellentOptions', 'fenrirVariant']);
  const result: Record<string, unknown> = {};
  for (const key of ['skill', 'luck']) if (Object.hasOwn(value, key)) {
    if (typeof value[key] !== 'boolean') throw new Error('Skill y Luck deben ser Sí o No.');
    result[key] = value[key];
  }
  for (const key of ['optionLevel', 'excellentOptions']) if (Object.hasOwn(value, key)) result[key] = integer(value[key], 0, 255);
  if (Object.hasOwn(value, 'fenrirVariant')) {
    if (value.fenrirVariant !== null && !['red', 'black', 'blue', 'gold'].includes(value.fenrirVariant)) throw new Error('Elige una variante de Fenrir válida.');
    result.fenrirVariant = value.fenrirVariant;
  }
  return result;
}
export function shopOperations(operations: any) {
  if (!Array.isArray(operations) || operations.length < 1 || operations.length > 20) throw new Error('Revisa entre 1 y 20 cambios por propuesta.');
  const additions = new Set<string>();
  return operations.map(operation => {
    const type = operation?.type;
    const fields = type === 'add' ? ['type', 'clientId', 'definitionId', 'itemSlot', 'level', 'quantity', 'options']
      : type === 'move' ? ['type', 'itemId', 'itemSlot'] : type === 'remove' ? ['type', 'itemId']
        : type === 'update' ? ['type', 'itemId', 'level', 'quantity', 'options'] : null;
    if (!fields) throw new Error('Operación de tienda no disponible.');
    closed(operation, fields);
    const result: Record<string, unknown> = {type};
    if (type === 'add') {
      result.clientId = identifier(operation.clientId);
      const key = String(result.clientId).toLowerCase();
      if (additions.has(key)) throw new Error('Hay una identidad de producto propuesto repetida.');
      additions.add(key);
      result.definitionId = identifier(operation.definitionId);
      result.itemSlot = integer(operation.itemSlot, 0, 119);
      result.level = integer(operation.level, 0, 15);
    } else result.itemId = identifier(operation.itemId);
    if (type === 'move') result.itemSlot = integer(operation.itemSlot, 0, 119);
    if (type === 'update' && !['level', 'quantity', 'options'].every(key => Object.hasOwn(operation, key))) throw new Error('Revisa Level, unidades y la decisión de conservar o editar Options.');
    if (type === 'update') result.level = integer(operation.level, 0, 15);
    if (Object.hasOwn(operation, 'quantity')) result.quantity = operation.quantity === null ? null : integer(operation.quantity, 1, 255);
    if (Object.hasOwn(operation, 'options')) {
      if (type === 'update' && operation.options === null) result.options = null;
      else {
        result.options = shopOptions(operation.options);
        if (!['skill', 'luck', 'optionLevel', 'excellentOptions', 'fenrirVariant'].every(key => Object.hasOwn(result.options as object, key))) throw new Error('Revisa el conjunto completo de Options del producto.');
      }
    }
    return result;
  });
}
export function prepareShop(body: any) {
  closed(body, ['action', 'configurationId', 'merchantId', 'storageId', 'expectedFingerprint', 'operations']);
  if (body.action !== 'worldShopAssortment') throw new Error('Acción de tienda no disponible.');
  const args = {configurationId: identifier(body.configurationId), merchantId: identifier(body.merchantId), storageId: identifier(body.storageId), expectedFingerprint: fingerprint(body.expectedFingerprint), operations: shopOperations(body.operations)};
  if (JSON.stringify(args.operations).length > 12000) throw new Error('Divide la propuesta en cambios más pequeños.');
  return {tool: 'shops_assortment_update', args, target: args.storageId, title: `Surtido de tienda · ${args.operations.length} cambios`, scope: 'world' as const};
}
const queryNumber = (query: URLSearchParams, key: string, fallback: number, max: number) => {
  const text = query.get(key) ?? String(fallback);
  if (!/^(0|[1-9][0-9]*)$/.test(text)) throw new Error('Consulta numérica de tienda no válida.');
  return integer(Number(text), key === 'limit' ? 1 : 0, max);
};
export function shopReadRequest(section: string, query: URLSearchParams) {
  const keys = section === 'shops/layout' ? ['configurationId', 'merchantId']
    : section === 'shops/catalog' ? ['configurationId', 'merchantId', 'storageId', 'layoutFingerprint', 'q', 'offset', 'limit']
      : section === 'shops/capabilities' ? ['configurationId', 'merchantId', 'storageId', 'layoutFingerprint', 'definitionId', 'level', 'optionsJson'] : null;
  if (!keys || [...query.keys()].some(key => !keys.includes(key) || query.getAll(key).length !== 1)) throw new Error('Consulta de tienda no disponible.');
  const args: Record<string, unknown> = {configurationId: identifier(query.get('configurationId')), merchantId: identifier(query.get('merchantId'))};
  if (section !== 'shops/layout') {
    args.storageId = identifier(query.get('storageId'));
    args.layoutFingerprint = fingerprint(query.get('layoutFingerprint'));
  }
  if (section === 'shops/catalog') {
    args.text = (query.get('q') ?? '').slice(0, 60);
    args.offset = queryNumber(query, 'offset', 0, 100000);
    args.limit = queryNumber(query, 'limit', 25, 100);
  }
  if (section === 'shops/capabilities') {
    args.definitionId = identifier(query.get('definitionId'));
    args.level = queryNumber(query, 'level', 0, 15);
    const options = query.get('optionsJson') ?? '{}';
    if (options.length > 2048) throw new Error('Consulta de Options demasiado grande.');
    try {args.optionsJson = JSON.stringify(shopOptions(JSON.parse(options)));} catch {throw new Error('Consulta de Options no válida.');}
  }
  return {tool: section === 'shops/layout' ? 'shops_layout' : section === 'shops/catalog' ? 'shops_catalog' : 'shops_capabilities', args};
}
export async function readShop(section: string, query: URLSearchParams, invoke: Invoker) {
  const request = shopReadRequest(section, query);
  return invoke(request.tool, request.args);
}
const stable = (value: unknown): string => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
/** Independently read configured factory output before accepting the proposed persisted Options. */
export async function shopPreviewCapabilities(body: any, before: any, invoke: Invoker) {
  const prepared = prepareShop(body);
  const proofs: Record<string, any> = {};
  for (const operation of prepared.args.operations) {
    if (!['add', 'update'].includes(String(operation.type)) || operation.options == null) continue;
    const key = String(operation.type === 'add' ? operation.clientId : operation.itemId);
    if (Object.hasOwn(proofs, key)) throw new Error('El mismo producto tiene dos propuestas de Options.');
    const definitionId = operation.type === 'add' ? operation.definitionId : before.items?.find((item: any) => item.id === operation.itemId)?.definitionId;
    identifier(definitionId);
    const result = await invoke('shops_capabilities', {configurationId: prepared.args.configurationId, merchantId: prepared.args.merchantId, storageId: prepared.args.storageId,
      layoutFingerprint: prepared.args.expectedFingerprint, definitionId, level: operation.level, optionsJson: JSON.stringify(operation.options)});
    if (!result || ['configurationId', 'merchantId', 'storageId'].some(field => result[field] !== prepared.args[field as keyof typeof prepared.args])
      || result.layoutFingerprint !== prepared.args.expectedFingerprint || result.definitionId !== definitionId || result.level !== operation.level || !/^[a-f0-9]{64}$/i.test(result.catalogFingerprint ?? '')
      || result.selectedValid !== true || result.selectedHasSkill !== (operation.options as any).skill || result.capabilities?.canUpdate !== true
      || stable(result.selectedOptions) !== stable(operation.options)) throw new Error('Las capacidades no corresponden al producto y Options propuestos. Actualiza la tienda.');
    if (result.selectedOptionLinks != null && result.capabilities?.selectedOptionLinks != null && stable(result.selectedOptionLinks) !== stable(result.capabilities.selectedOptionLinks)) throw new Error('Las proyecciones de Options son contradictorias.');
    const links = result.selectedOptionLinks ?? result.capabilities?.selectedOptionLinks;
    if (!Array.isArray(links) || links.length > 100 || new Set(links.map((link: any) => link.optionId)).size !== links.length
      || links.some((link: any) => !link || Object.keys(link).sort().join(',') !== 'index,level,optionId' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(link.optionId)
        || !Number.isInteger(link.level) || link.level < 0 || link.level > 255 || !Number.isInteger(link.index) || link.index < 0 || link.index > 255)) throw new Error('Falta la proyección comprobada de Options persistidas.');
    proofs[key] = result;
  }
  return proofs;
}
/** Durable history contains ownership and fingerprints, never confirmation tokens or snapshots. */
export function shopHistoryBinding(body: any, result: any) {
  const prepared = prepareShop(body);
  const after = fingerprint(result?.layoutReview?.after?.fingerprint);
  if (result.change?.beforeFingerprint !== prepared.args.expectedFingerprint || result.change?.afterFingerprint !== after || after === prepared.args.expectedFingerprint) throw new Error('La revisión y sus huellas no describen el mismo cambio de tienda.');
  return {action: 'worldShopAssortment', configurationId: prepared.args.configurationId, merchantId: prepared.args.merchantId, storageId: prepared.args.storageId,
    beforeFingerprint: prepared.args.expectedFingerprint, afterFingerprint: after};
}
export function verifyShopApplied(result: any, binding: ReturnType<typeof shopHistoryBinding>) {
  if (result?.status !== 'applied' || result.action !== binding.action || result.targetId !== binding.storageId
    || ['configurationId', 'merchantId', 'storageId'].some(key => result[key] !== binding[key as keyof typeof binding])
    || result.change?.beforeFingerprint !== binding.beforeFingerprint || result.change?.afterFingerprint !== binding.afterFingerprint
    || result.restartRequired !== true || result.loadedValuesVerified !== false) throw new Error('El resultado no confirma esta tienda y su cambio exacto. Comprueba la distribución guardada y el Historial antes de repetir.');
}
