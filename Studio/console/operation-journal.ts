import {createHash, createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {open, readFile, mkdir, lstat, readdir, rename} from 'node:fs/promises';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyWorldPreview} from './public/studio/world-model.js';
import {validateKundunBatchRequest,verifyKundunBatchDetails} from './kundun-batch';

export const operationId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{48}$/.test(value);
export type OperationStatus = 'prepared' | 'dispatched' | 'applied' | 'uncertain' | 'resolved';
export type OperationReceipt = {
 schemaVersion: 1; id: string; ownerId: string; scope: 'items' | 'characterManagement' | 'world'; status: OperationStatus;
 request: Record<string, any>; review: Record<string, any>; identity?: Record<string, string>;
 configurationId?: string; principalId?: string; mapDefinitionId?: string; merchantId?: string; storageId?: string;
 proof?: Record<string, any>;
 createdAt: string; updatedAt: string; resolution?: Resolution; manual?: ManualResolution; guidance?: string;
};
export type Resolution = 'applied' | 'not_submitted' | 'receipt_confirmed_live' | 'manual';
/** An Administrator's recorded decision about a receipt that cannot be verified automatically. Its time is the receipt's updatedAt. */
export type ManualResolution = {outcome: 'applied' | 'not_applied'; from: 'dispatched' | 'uncertain' | 'applied'; principalId: string; note: string};
type Event = {kind: 'create'; receipt: OperationReceipt} | {kind: 'transition'; id: string; status: OperationStatus; updatedAt: string; resolution?: Resolution; manual?: ManualResolution};
type Line = {sequence: number; previous: string; event: Event; mac: string};
type Head = {schemaVersion: 1; sequence: number; digest: string; mac: string};
type SegmentedHead = {schemaVersion: 2; sequence: number; digest: string; generation: number; archiveDigest: string; mac: string};
type Archive = {schemaVersion: 1; generation: number; file: string; bytes: number; digest: string; startSequence: number; startDigest: string; endSequence: number; endDigest: string; records: number; ownerId: string; sourceFingerprint: string; previousArchive: string; archivedAt: string; mac: string};
const stable = (value: unknown): string => JSON.stringify(value, (_, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v);
const digest = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex');
const object = (value: unknown): value is Record<string, any> => !!value && typeof value === 'object' && !Array.isArray(value);
const guid = (value: unknown) => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value) && !/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const timestamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
/** A short, single-line note. Its byte bound keeps a manual resolution event within the reserve of its receipt. */
export const manualNote = (value: unknown): value is string => typeof value === 'string' && value === value.trim() && value.length >= 4 && value.length <= 200 && Buffer.byteLength(value) <= 400 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value);
export function validManual(value: unknown): value is ManualResolution {
 return object(value) && Object.keys(value).length === 4 && ['applied','not_applied'].includes(value.outcome) && ['dispatched','uncertain','applied'].includes(value.from) && guid(value.principalId) && manualNote(value.note);
}
export function rejectRecoverySecrets(value: unknown, depth = 0) {
 if (depth > 25) throw new Error('El registro de la operación excede el límite de lectura.');
 if (Array.isArray(value)) {if (value.length > 1000) throw new Error('La operación contiene demasiadas entradas.'); for (const child of value) rejectRecoverySecrets(child, depth + 1);}
 else if (object(value)) for (const [key, child] of Object.entries(value)) {
  if (/^(?:password|cookie|confirmationToken|authorization|apiKey|secret|session|sessionId|cookieKey|tool|args)$/i.test(key)) throw new Error('El registro contiene campos privados que no se pueden conservar.');
  rejectRecoverySecrets(child, depth + 1);
 }
}
export function validateReceipt(value: unknown): asserts value is OperationReceipt {
 if (!object(value) || value.schemaVersion !== 1 || !operationId(value.id) || typeof value.ownerId !== 'string' || !/^[a-f0-9]{64}$/.test(value.ownerId)
  || !['items','characterManagement','world'].includes(value.scope) || !['prepared','dispatched','applied','uncertain','resolved'].includes(value.status)
  || !object(value.request) || !object(value.review) || value.review.id !== value.id || value.review.scope !== value.scope || typeof value.review.title !== 'string' || !value.review.title.trim()
  || !timestamp(value.createdAt) || !timestamp(value.updatedAt)) throw new Error('El registro de la operación está incompleto. No repitas el cambio.');
 if (value.scope === 'world') {
  if (!guid(value.configurationId) || !guid(value.principalId) || value.configurationId !== value.review.configurationId) throw new Error('El registro no confirma la configuración y el administrador originales.');
  if (['worldSpawn','worldSpawnCreate','worldSpawnRemove','worldGateCreate','worldGateRemove','worldDropCreate','worldDropConditions','worldWarp'].includes(value.request.action) && (!guid(value.mapDefinitionId) || value.review.mapDefinitionId !== value.mapDefinitionId || value.request.mapDefinitionId !== value.mapDefinitionId)) throw new Error('El registro no confirma el mapa original.');
  if(value.request.action==='worldBoxRewards')verifyWorldPreview(value.review,value.request);
 } else if (!object(value.identity) || !['accountName','accountId','characterName','characterId'].every(k => typeof value.identity[k] === 'string' && value.identity[k]) || value.identity.characterName !== value.request.characterName || !guid(value.identity.accountId) || !guid(value.identity.characterId)) throw new Error('El registro no confirma la cuenta y el personaje originales.');
 if (value.request.action === 'itemRemove') {
  if (value.scope !== 'items' || !guid(value.principalId) || !guid(value.configurationId) || value.review.configurationId !== value.configurationId
   || !object(value.request.payload) || !guid(value.request.payload.itemId) || value.review.before?.itemRemove?.itemId !== value.request.payload.itemId
   || value.review.after?.itemRemove?.itemId !== value.request.payload.itemId || value.review.after?.itemRemove?.removed !== true) throw new Error('El registro no confirma el Item y el Administrator originales.');
 }
 if (value.request.action === 'itemBatch') {
  const {request,review,identity} = value;
  const before = value.proof?.batchItemsBefore;
  const isDigest = (entry: unknown) => typeof entry === 'string' && /^[a-f0-9]{64}$/.test(entry);
  if (value.scope !== 'items' || !guid(value.principalId) || !guid(value.configurationId) || review.configurationId !== value.configurationId
   || !guid(before?.inventoryId) || before.vaultId !== null && !guid(before.vaultId) || before.inventoryId === before.vaultId
   || review.before?.storageId !== (request.vault ? before.vaultId : before.inventoryId)
   || !Array.isArray(before?.ids) || before.ids.length > 512 || before.ids.some((entry: unknown)=>!guid(entry))
   || new Set(before.ids).size !== before.ids.length || !isDigest(before.itemsDigest) || !isDigest(before.linksDigest)) throw new Error('El registro no confirma el lote y el Administrator originales.');
  validateKundunBatchRequest(request);
  verifyKundunBatchDetails(review,request,identity);
 }
 if (value.request.action === 'characterMasterSkill' || value.request.action === 'characterQuestCancel' || value.request.action === 'characterEvolution') {
  const master=value.request.action==='characterMasterSkill',evolution=value.request.action==='characterEvolution',action=master?'masterSkill':evolution?'classEvolution':'questCancel';
  const target=master?value.request.payload?.skillId:evolution?value.request.payload?.classId:value.request.payload?.questId;
  if(value.scope!=='characterManagement'||!guid(value.principalId)||!guid(value.configurationId)||value.configurationId!==value.review.configurationId
   ||!guid(target)||value.review.action!==action||value.review.targetId!==target||value.review.before?.managementAction!==action
   ||value.review.after?.managementAction!==action||(!master&&!evolution&&!guid(value.request.payload?.questStateId)))throw new Error('El registro no confirma el progreso y el Administrator originales.');
 }
 if (value.resolution !== undefined && !['applied','not_submitted','receipt_confirmed_live','manual'].includes(value.resolution)) throw new Error('La resolución de la operación no es válida.');
 if (['applied','receipt_confirmed_live','manual'].includes(value.resolution) && value.status !== 'resolved' || value.resolution === 'not_submitted' && value.status !== 'prepared') throw new Error('La resolución no corresponde al estado guardado.');
 if ((value.resolution === 'manual') !== (value.manual !== undefined) || value.manual !== undefined && !validManual(value.manual)) throw new Error('La resolución manual de la operación no es válida.');
 rejectRecoverySecrets(value);
 if (Buffer.byteLength(JSON.stringify(value)) > 256 * 1024) throw new Error('La revisión es demasiado grande para conservarla de forma segura.');
}
export function blockingReceipt(receipt: OperationReceipt) {return ['dispatched','applied','uncertain'].includes(receipt.status);}
function reduce(records: Map<string, OperationReceipt>, event: Event, maximumRecords: number) {
 if (!object(event)) throw new Error('Invalid journal event.');
 if (event.kind === 'create') {
  validateReceipt(event.receipt);
  if(records.size>=maximumRecords)throw new Error('El registro está lleno. Conserva las operaciones pendientes y solicita mantenimiento.');
  if (event.receipt.status !== 'prepared' || event.receipt.resolution !== undefined || records.has(event.receipt.id)) throw new Error('Invalid operation creation.');
  records.set(event.receipt.id, structuredClone(event.receipt)); return;
 }
 if (event.kind !== 'transition' || !operationId(event.id) || !timestamp(event.updatedAt)) throw new Error('Invalid journal transition.');
 const before = records.get(event.id); if (!before) throw new Error('Unknown journal operation.');
 // Only an Administrator's manual resolution closes a receipt with no durable success: it never becomes automatic.
 const allowed = before.status === 'prepared' && before.resolution === undefined ? ['dispatched','prepared'] : before.status === 'dispatched' ? ['applied','uncertain','resolved'] : ['applied','uncertain'].includes(before.status) ? ['resolved'] : [];
 const resolutions = before.status === 'applied' ? ['applied','receipt_confirmed_live','manual'] : ['manual'];
 if (!allowed.includes(event.status) || event.status === 'prepared' && event.resolution !== 'not_submitted' || event.status === 'resolved' && !resolutions.includes(event.resolution??'') || !['prepared','resolved'].includes(event.status) && event.resolution !== undefined
  || (event.resolution === 'manual') !== (event.manual !== undefined) || event.manual !== undefined && (!validManual(event.manual) || event.manual.from !== before.status)) throw new Error('Illegal operation state transition.');
 const next = {...before, status: event.status, updatedAt: event.updatedAt, ...(event.resolution ? {resolution: event.resolution} : {}), ...(event.manual ? {manual: structuredClone(event.manual)} : {})};validateReceipt(next);records.set(event.id, next);
}
export type JournalTransaction = {
 get(id: string, ownerId: string): OperationReceipt | null;
 pending(ownerId: string): {items: OperationReceipt[]; blockedByOtherOwner: boolean};
 assertClear(exceptId?: string): void;
 preparedBefore(ownerId: string, cutoff: number): string[];
 create(receipt: OperationReceipt): Promise<void>;
 transition(id: string, status: OperationStatus, resolution?: Resolution, manual?: ManualResolution): Promise<OperationReceipt>;
 maintenance(ownerId: string): JournalMaintenance;
 archive(ownerId: string, expectedFingerprint: string): Promise<ArchiveResult>;
 history(ownerId:string,offset?:number,limit?:number,target?:{account?:string,character?:string}):JournalHistory;
 archiveResult(ownerId:string,sourceFingerprint:string):ArchiveResult|null;
};
export type OperationJournal = {transaction<T>(action: (tx: JournalTransaction) => Promise<T> | T): Promise<T>};
export type JournalOptions = {maximumBytes?: number; maximumRecords?: number; maximumArchiveBytes?: number; maximumArchives?: number; maximumHistoricalRecords?: number};
export type JournalMaintenance = {
 schemaVersion: 1; fingerprint: string; activeBytes: number; reservedBytes:number; maximumBytes: number; activeRecords: number; maximumRecords: number;
 archivedBytes: number; maximumArchiveBytes: number; archivedRecords: number; maximumHistoricalRecords: number; archiveCount: number; maximumArchives: number;
 terminalRecords: number; unresolvedRecords: number; blockingRecords: number; foreignActiveRecords: number; canArchive: boolean;
 reason: 'empty' | 'unresolved' | 'foreign_owner' | 'archive_limit' | 'ready'; warning: 'ok' | 'near_limit' | 'full';
};
export type ArchiveResult = {schemaVersion: 1; sourceFingerprint:string; archivedRecords: number; archivedBytes: number; archiveCount: number; fingerprint: string};
export type JournalHistory = {items:{id:string;scope:OperationReceipt['scope'];title:string;status:OperationStatus;resolution?:Resolution;manualOutcome?:ManualResolution['outcome'];createdAt:string;updatedAt:string;archived:boolean;accountName?:string;characterName?:string}[];offset:number;limit:number;total:number};
const terminalReceipt = (receipt: OperationReceipt) => receipt.status === 'resolved' && ['applied','receipt_confirmed_live','manual'].includes(receipt.resolution ?? '') || receipt.status === 'prepared' && receipt.resolution === 'not_submitted';
// An uncertain receipt keeps room for its manual resolution, so a full journal can still be unblocked.
const receiptReserve=(receipt:OperationReceipt)=>terminalReceipt(receipt)?0:receipt.status==='applied'||receipt.status==='uncertain'?1024:2048;
const stateFingerprint=(sequence:number,previous:string,generation:number,archiveDigest:string,bytes:number)=>digest(stable({sequence,digest:previous,generation,archiveDigest,bytes}));
type StoredArchiveResult={ownerId:string;result:ArchiveResult};
function archiveResultLookup(results:Map<string,StoredArchiveResult>,ownerId:string,source:string){if(!/^[a-f0-9]{64}$/.test(ownerId)||typeof source!=='string'||!/^[a-f0-9]{64}$/.test(source))throw new Error('La revisión de archivo no es válida.');const found=results.get(source);return found?.ownerId===ownerId?structuredClone(found.result):null;}
function limits(options: JournalOptions) {
 const value = {maximumBytes:options.maximumBytes??32*1024*1024,maximumRecords:options.maximumRecords??1000,maximumArchiveBytes:options.maximumArchiveBytes??256*1024*1024,maximumArchives:options.maximumArchives??32,maximumHistoricalRecords:options.maximumHistoricalRecords??33000};
 if(Object.values(value).some(n=>!Number.isSafeInteger(n)||n<=0)||value.maximumBytes>32*1024*1024||value.maximumRecords>1000||value.maximumArchiveBytes>256*1024*1024||value.maximumArchives>32||value.maximumHistoricalRecords>33000)throw new Error('Los límites del registro no son válidos.');
 return value;
}
function maintenance(ownerId:string,active:Map<string,OperationReceipt>,all:Map<string,OperationReceipt>,bytes:number,archivedBytes:number,archiveCount:number,fingerprint:string,quota:ReturnType<typeof limits>):JournalMaintenance {
 if(!/^[a-f0-9]{64}$/.test(ownerId))throw new Error('Identidad de administrador inválida.');
 const rows=[...active.values()],terminalRecords=rows.filter(terminalReceipt).length,unresolvedRecords=rows.length-terminalRecords,blockingRecords=rows.filter(blockingReceipt).length,foreignActiveRecords=rows.filter(row=>row.ownerId!==ownerId).length;
 const reason=!rows.length?'empty':unresolvedRecords?'unresolved':foreignActiveRecords?'foreign_owner':archiveCount>=quota.maximumArchives||archivedBytes+bytes>quota.maximumArchiveBytes?'archive_limit':'ready';
 const reservedBytes=rows.reduce((sum,row)=>sum+receiptReserve(row),0),usage=Math.max((bytes+reservedBytes)/quota.maximumBytes,rows.length/quota.maximumRecords,all.size/quota.maximumHistoricalRecords,archivedBytes/quota.maximumArchiveBytes,archiveCount/quota.maximumArchives);
 return {schemaVersion:1,fingerprint,activeBytes:bytes,reservedBytes,...quota,activeRecords:rows.length,archivedBytes,archivedRecords:all.size-active.size,archiveCount,terminalRecords,unresolvedRecords,blockingRecords,foreignActiveRecords,canArchive:reason==='ready',reason,warning:usage>=1?'full':usage>=0.75?'near_limit':'ok'};
}

/** Same reducer as disk persistence, with no access to the user's state; used by isolated handler tests. */
export function createMemoryOperationJournal(options:JournalOptions={}): OperationJournal {
 let queue = Promise.resolve(),bytes=0,archivedBytes=0,archiveCount=0,revision=0;const quota=limits(options),records = new Map<string, OperationReceipt>(),active = new Map<string,OperationReceipt>(),results=new Map<string,StoredArchiveResult>();
 const fingerprint=()=>digest(stable({revision,archiveCount,bytes}));
 return {transaction(action) {const run = queue.then(async () => action(transaction(records, async event => {
  const next=new Map(records),local=new Map(active);reduce(next,event,quota.maximumHistoricalRecords);reduce(local,event,quota.maximumRecords);const size=Buffer.byteLength(JSON.stringify(event));if(bytes+size>quota.maximumBytes)throw new Error('El registro está lleno. Conserva las operaciones pendientes y solicita mantenimiento.');
  const reserve=[...local.values()].reduce((sum,row)=>sum+receiptReserve(row),0);if(bytes+size+reserve>quota.maximumBytes)throw new Error('El registro está lleno. Conserva las operaciones pendientes y solicita mantenimiento.');
  records.clear();for(const row of next)records.set(...row);active.clear();for(const row of local)active.set(...row);bytes+=size;revision++;
 },owner=>maintenance(owner,active,records,bytes,archivedBytes,archiveCount,fingerprint(),quota),async(owner,expected)=>{
  const status=maintenance(owner,active,records,bytes,archivedBytes,archiveCount,fingerprint(),quota);assertArchive(status,expected);const count=active.size,size=bytes;active.clear();bytes=0;archivedBytes+=size;archiveCount++;revision++;const result={schemaVersion:1 as const,sourceFingerprint:expected,archivedRecords:count,archivedBytes:size,archiveCount,fingerprint:fingerprint()};results.set(expected,{ownerId:owner,result});return structuredClone(result);
 },id=>!active.has(id),(owner,source)=>archiveResultLookup(results,owner,source))));queue = run.then(() => {}, () => {});return run;}};
}
function assertArchive(status:JournalMaintenance,expected:string){
 if(typeof expected!=='string'||!/^[a-f0-9]{64}$/.test(expected)||status.fingerprint!==expected)throw new Error('El registro cambió desde la revisión. Consulta y revisa de nuevo antes de archivar.');
 if(!status.canArchive)throw new Error('No se puede archivar este registro. Conserva las operaciones pendientes y revisa su estado.');
}
function transaction(records: Map<string, OperationReceipt>, append: (event: Event) => Promise<void>, status:(owner:string)=>JournalMaintenance, archive:(owner:string,fingerprint:string)=>Promise<ArchiveResult>,archived:(id:string)=>boolean,archiveResult:(owner:string,source:string)=>ArchiveResult|null): JournalTransaction {
 return {
  get(id, ownerId) {if (!operationId(id)) throw new Error('Identidad de operación inválida.');const value = records.get(id);return value?.ownerId === ownerId ? structuredClone(value) : null;},
  pending(ownerId) {const all = [...records.values()].filter(blockingReceipt);return {items: all.filter(r => r.ownerId === ownerId).map(r => structuredClone(r)), blockedByOtherOwner: all.some(r => r.ownerId !== ownerId)};},
  assertClear(exceptId) {if ([...records.values()].some(r => blockingReceipt(r) && r.id !== exceptId)) throw new Error('Hay una operación pendiente de comprobar. Abre Recuperar operación antes de preparar otro cambio.');},
  preparedBefore(ownerId,cutoff) {
   return [...records.values()].filter(row=>row.ownerId===ownerId&&row.status==='prepared'&&!row.resolution&&Date.parse(row.createdAt)<=cutoff).map(row=>row.id);
  },
  async create(receipt) {await append({kind:'create',receipt});},
  async transition(id,status,resolution,manual) {await append({kind:'transition',id,status,updatedAt:new Date().toISOString(),...(resolution ? {resolution} : {}),...(manual ? {manual} : {})});return structuredClone(records.get(id)!);},
  maintenance:status,
  archive,
  history(ownerId,offset=0,limit=20,target={}){
   if(!/^[a-f0-9]{64}$/.test(ownerId)||!Number.isSafeInteger(offset)||offset<0||offset>1_000_000||!Number.isSafeInteger(limit)||limit<1||limit>25)throw new Error('Elige una página válida del historial.');
   const same=(value:unknown,wanted?:string)=>!wanted||typeof value==='string'&&value.toLowerCase()===wanted.toLowerCase();
   const rows=[...records.values()].filter(row=>row.ownerId===ownerId&&(!target.account&&!target.character||row.identity&&same(row.identity.accountName,target.account)&&same(row.identity.characterName,target.character))).sort((a,b)=>Number(terminalReceipt(a))-Number(terminalReceipt(b))||b.updatedAt.localeCompare(a.updatedAt)||a.id.localeCompare(b.id));
   return {items:rows.slice(offset,offset+limit).map(row=>({id:row.id,scope:row.scope,title:row.review.title,status:row.status,...(row.resolution?{resolution:row.resolution}:{}),...(row.manual?{manualOutcome:row.manual.outcome}:{}),createdAt:row.createdAt,updatedAt:row.updatedAt,archived:archived(row.id),...(row.identity?{accountName:row.identity.accountName,characterName:row.identity.characterName}:{})})),offset,limit,total:rows.length};
  },
  archiveResult,
 };
}

/** Append-only, authenticated local evidence. A durable high-water head detects complete tail removal. */
export function createOperationJournal(directory: string | URL, options: JournalOptions = {}): OperationJournal {
 const root = resolve(typeof directory==='string'?directory:fileURLToPath(directory)), logPath = join(root,'events.jsonl'), keyPath = join(root,'integrity.key'), headPath = join(root,'head.json');
 const quota=limits(options),{maximumBytes,maximumRecords}=quota;
 let queue = Promise.resolve(), poisoned = false;
 const unavailable=(cause?:unknown)=>new Error('El registro de operaciones necesita revisión. No repitas el cambio; conserva el estado actual.',{cause});
 async function plain(path: string) {
  let cursor = resolve(path);while (true) {try {const info = await lstat(cursor);if (info.isSymbolicLink()) throw new Error('No se admite un registro enlazado.');} catch(error:any) {if (error.code !== 'ENOENT') throw error;}const parent=dirname(cursor);if(parent===cursor)break;cursor=parent;}
 }
 async function writeNew(path: string, bytes: string | Uint8Array) {
  await plain(path);const handle=await open(path,'wx',0o600);try {await handle.writeFile(bytes);await handle.sync();} finally {await handle.close();}
 }
 const mac=(key:Buffer,value:unknown)=>createHmac('sha256',key).update(stable(value)).digest('hex');
 const sameMac=(a:string,b:string)=>/^[a-f0-9]{64}$/.test(a)&&/^[a-f0-9]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
 const zero='0'.repeat(64),generationName=(generation:number)=>generation.toString().padStart(8,'0');
 const activeName=(generation:number)=>generation===0?'events.jsonl':'events-'+generationName(generation)+'.jsonl';
 const archiveName=(generation:number)=>'archive-'+generationName(generation)+'.json';
 async function bounded(path:string,maximum:number){await plain(path);const info=await lstat(path);if(!info.isFile()||info.size>maximum)throw new Error('El registro contiene un archivo incompleto o demasiado grande.');return readFile(path);}
 async function load() {
  await plain(root);await mkdir(root,{recursive:true});await plain(root);
  const names=await readdir(root);const initialized=names.includes('integrity.key');
  if(!initialized) {
   if(names.length)throw new Error('El registro tiene archivos pero perdió su clave de integridad. Revisión manual necesaria.');
   const key=randomBytes(32);await writeNew(keyPath,key);await writeNew(logPath,'');const base={schemaVersion:1 as const,sequence:0,digest:'0'.repeat(64)};await writeNew(headPath,JSON.stringify({...base,mac:mac(key,base)}));
  }
  const key=await bounded(keyPath,32);if(key.length!==32)throw new Error('La clave local del registro está dañada.');
  const head:Head|SegmentedHead=JSON.parse((await bounded(headPath,4096)).toString('utf8'));
  const generation=head.schemaVersion===2?head.generation:0;
  const unsigned=head.schemaVersion===1?{schemaVersion:head.schemaVersion,sequence:head.sequence,digest:head.digest}:head.schemaVersion===2?{schemaVersion:head.schemaVersion,sequence:head.sequence,digest:head.digest,generation:head.generation,archiveDigest:head.archiveDigest}:null;
  if(!unsigned||!Number.isSafeInteger(head.sequence)||head.sequence<0||!sameMac(head.mac,mac(key,unsigned))||!Number.isSafeInteger(generation)||generation<0||generation>quota.maximumArchives||head.schemaVersion===2&&(generation<1||!sameMac(head.archiveDigest,head.archiveDigest)))throw new Error('El punto de control del registro no es válido.');
  const expectedNames=new Set(['integrity.key','events.jsonl','head.json']);for(let i=1;i<=generation;i++){expectedNames.add(archiveName(i));expectedNames.add(activeName(i));}
  // Recognized append checkpoints can remain after a failed head rename. Rotation artifacts must all be committed.
  const checkpoints=names.filter(name=>/^head-[a-f0-9]{24}\.tmp$/.test(name));if(checkpoints.length>64)throw new Error('Demasiados puntos de control incompletos.');
  for(const name of checkpoints){await bounded(join(root,name),4096);expectedNames.add(name);}
  if(names.some(name=>!expectedNames.has(name)))throw new Error('Hay una rotación incompleta o archivos no reconocidos. Conserva todo para revisión manual.');
  const records=new Map<string,OperationReceipt>(),results=new Map<string,StoredArchiveResult>();let previous=zero,sequence=0,archivedBytes=0,archiveDigest=zero,segmentStartSequence=0,segmentStartDigest=zero;
  let activeRecords=new Map<string,OperationReceipt>(),activeBytes=0,rawActive=Buffer.alloc(0);
  function replay(bytes:Buffer){
   const text=bytes.toString('utf8');if(text&&!text.endsWith('\n'))throw new Error('El registro terminó a mitad de una escritura. No repitas operaciones.');
   const local=new Map<string,OperationReceipt>(),lines=text?text.slice(0,-1).split('\n'):[];
   for(const raw of lines){const line:Line=JSON.parse(raw),unsigned={sequence:line.sequence,previous:line.previous,event:line.event};if(line.sequence!==sequence+1||line.previous!==previous||!sameMac(line.mac,mac(key,unsigned)))throw new Error('La integridad del registro no se pudo confirmar.');reduce(local,line.event,maximumRecords);reduce(records,line.event,quota.maximumHistoricalRecords);sequence=line.sequence;previous=digest(raw);}
   return local;
  }
  for(let i=1;i<=generation;i++){
   const rawManifest=await bounded(join(root,archiveName(i)),4096),manifest:Archive=JSON.parse(rawManifest.toString('utf8'));
   const unsigned={schemaVersion:manifest.schemaVersion,generation:manifest.generation,file:manifest.file,bytes:manifest.bytes,digest:manifest.digest,startSequence:manifest.startSequence,startDigest:manifest.startDigest,endSequence:manifest.endSequence,endDigest:manifest.endDigest,records:manifest.records,ownerId:manifest.ownerId,sourceFingerprint:manifest.sourceFingerprint,previousArchive:manifest.previousArchive,archivedAt:manifest.archivedAt};
   if(manifest.schemaVersion!==1||manifest.generation!==i||manifest.file!==activeName(i-1)||!Number.isSafeInteger(manifest.bytes)||manifest.bytes<0||manifest.bytes>maximumBytes||manifest.startSequence!==sequence||manifest.startDigest!==previous||manifest.previousArchive!==archiveDigest||!timestamp(manifest.archivedAt)||!sameMac(manifest.mac,mac(key,unsigned)))throw new Error('El archivo histórico no confirma su cadena de integridad.');
   archivedBytes+=manifest.bytes;if(archivedBytes>quota.maximumArchiveBytes)throw new Error('El historial alcanzó su límite de lectura. Conserva los archivos para mantenimiento.');
   const bytes=await bounded(join(root,manifest.file),maximumBytes);if(bytes.length!==manifest.bytes||digest(bytes)!==manifest.digest)throw new Error('Falta o cambió un archivo histórico.');
   const local=replay(bytes);if(local.size===0||local.size!==manifest.records||sequence!==manifest.endSequence||previous!==manifest.endDigest||manifest.sourceFingerprint!==stateFingerprint(sequence,previous,i-1,archiveDigest,manifest.bytes)||[...local.values()].some(row=>!terminalReceipt(row)||row.ownerId!==manifest.ownerId))throw new Error('El archivo histórico contiene operaciones no resueltas o una identidad distinta.');
   archiveDigest=digest(rawManifest);results.set(manifest.sourceFingerprint,{ownerId:manifest.ownerId,result:{schemaVersion:1,sourceFingerprint:manifest.sourceFingerprint,archivedRecords:local.size,archivedBytes:manifest.bytes,archiveCount:i,fingerprint:stateFingerprint(sequence,previous,i,archiveDigest,0)}});
  }
  if(head.schemaVersion===2&&head.archiveDigest!==archiveDigest)throw new Error('Falta el último archivo histórico confirmado.');
  segmentStartSequence=sequence;segmentStartDigest=previous;rawActive=await bounded(join(root,activeName(generation)),maximumBytes);activeBytes=rawActive.length;
  let headMatched=head.sequence===sequence&&head.digest===previous;
  // Match the durable head at its exact line, including authenticated extensions after a crash.
  const text=rawActive.toString('utf8'),lines=text?text.slice(0,-1).split('\n'):[];let cursorSequence=sequence,cursorDigest=previous;
  for(const raw of lines){cursorSequence++;cursorDigest=digest(raw);if(cursorSequence===head.sequence)headMatched=cursorDigest===head.digest;}
  activeRecords=replay(rawActive);
  if(!headMatched||head.sequence>sequence)throw new Error('Faltan escrituras confirmadas del registro. No repitas el cambio.');
  // An authenticated extension beyond the head can be a crash before its head rename.
  // It is replayed conservatively: a dispatched event remains dispatched, never prepared.
  return {records,activeRecords,key,sequence,previous,bytes:activeBytes,generation,archivedBytes,archiveDigest,segmentStartSequence,segmentStartDigest,rawActive,results};
 }
 return {transaction(action) {
  const run=queue.then(async()=>{
   if(poisoned)throw unavailable();
   let state: Awaited<ReturnType<typeof load>>;
   try {state=await load();} catch(error) {poisoned=true;throw unavailable(error);}
    const append=async(event:Event)=>{
     const probe=new Map([...state.records].map(([id,value])=>[id,structuredClone(value)])),local=new Map([...state.activeRecords].map(([id,value])=>[id,structuredClone(value)]));reduce(probe,event,quota.maximumHistoricalRecords);reduce(local,event,maximumRecords);
     const unsigned={sequence:state.sequence+1,previous:state.previous,event},line=JSON.stringify({...unsigned,mac:mac(state.key,unsigned)}),bytes=Buffer.byteLength(line+'\n');
     // Every open review retains bounded space to cancel, or to record dispatch and its result.
     // New reviews cannot consume a previous review's reservation and strand it at a full quota.
     const terminalReserve=[...local.values()].reduce((sum,row)=>sum+receiptReserve(row),0);
     if(state.bytes+bytes+terminalReserve>maximumBytes)throw new Error('El registro está lleno. Conserva las operaciones pendientes y solicita mantenimiento.');
     const next=state.generation?{schemaVersion:2 as const,sequence:unsigned.sequence,digest:digest(line),generation:state.generation,archiveDigest:state.archiveDigest}:{schemaVersion:1 as const,sequence:unsigned.sequence,digest:digest(line)},temporary=join(root,'head-'+randomBytes(12).toString('hex')+'.tmp');
     try {
      const path=join(root,activeName(state.generation));await plain(path);const handle=await open(path,'a');try {await handle.writeFile(line+'\n');await handle.sync();}finally{await handle.close();}
      await writeNew(temporary,JSON.stringify({...next,mac:mac(state.key,next)}));await plain(headPath);await rename(temporary,headPath);
     } catch(error) {poisoned=true;throw unavailable(error);}
     state.sequence=next.sequence;state.previous=next.digest;state.bytes+=bytes;state.rawActive=Buffer.concat([state.rawActive,Buffer.from(line+'\n')]);state.records.clear();for(const [id,value]of probe)state.records.set(id,value);state.activeRecords=local;
    };
   const fingerprint=()=>stateFingerprint(state.sequence,state.previous,state.generation,state.archiveDigest,state.bytes);
   const status=(owner:string)=>maintenance(owner,state.activeRecords,state.records,state.bytes,state.archivedBytes,state.generation,fingerprint(),quota);
   const archive=async(owner:string,expected:string):Promise<ArchiveResult>=>{
    const view=status(owner);assertArchive(view,expected);const count=state.activeRecords.size,bytes=state.bytes,generation=state.generation+1;
    const unsigned={schemaVersion:1 as const,generation,file:activeName(state.generation),bytes,digest:digest(state.rawActive),startSequence:state.segmentStartSequence,startDigest:state.segmentStartDigest,endSequence:state.sequence,endDigest:state.previous,records:count,ownerId:owner,sourceFingerprint:expected,previousArchive:state.archiveDigest,archivedAt:new Date().toISOString()};
    const manifest=JSON.stringify({...unsigned,mac:mac(state.key,unsigned)}),next={schemaVersion:2 as const,sequence:state.sequence,digest:state.previous,generation,archiveDigest:digest(manifest)},temporary=join(root,'head-'+randomBytes(12).toString('hex')+'.tmp');
    try{
     // Existing event files and the integrity key remain untouched. Head replacement is the sole commit point.
     await writeNew(join(root,archiveName(generation)),manifest);await writeNew(join(root,activeName(generation)),'');
     const original=await bounded(join(root,activeName(state.generation)),maximumBytes);if(original.length!==bytes||digest(original)!==unsigned.digest)throw new Error('El registro cambió durante el archivado.');
     await writeNew(temporary,JSON.stringify({...next,mac:mac(state.key,next)}));await plain(headPath);await rename(temporary,headPath);
    }catch(error){poisoned=true;throw unavailable(error);}
    state.generation=generation;state.archivedBytes+=bytes;state.archiveDigest=next.archiveDigest;state.segmentStartSequence=state.sequence;state.segmentStartDigest=state.previous;state.activeRecords=new Map();state.bytes=0;state.rawActive=Buffer.alloc(0);
    const result={schemaVersion:1 as const,sourceFingerprint:expected,archivedRecords:count,archivedBytes:bytes,archiveCount:generation,fingerprint:fingerprint()};state.results.set(expected,{ownerId:owner,result});return structuredClone(result);
   };
   return await action(transaction(state.records,append,status,archive,id=>!state.activeRecords.has(id),(owner,source)=>archiveResultLookup(state.results,owner,source)));
  });queue=run.then(()=>{},()=>{});return run;
 }};
}
