import {randomBytes} from 'node:crypto';
import {blockingReceipt,manualNote,operationId,type ManualResolution,type OperationJournal,type OperationReceipt} from './operation-journal';
import {administratorKind} from './operation-maintenance';

/**
 * Manual resolution of a receipt that cannot be verified automatically (dispatched, uncertain, or applied but
 * no longer matching the saved state). Review -> single-use token -> apply, Administrator only. The journal
 * records the decision append-only; nothing is sent to the game.
 */
type Access={principalId:string;configurationId:string;role:string;cookieKey:string};
type Review={token:string;id:string;session:string;ownerId:string;status:OperationReceipt['status'];updatedAt:string;principalId:string;configurationId:string;cookieKey:string;expires:number};
export type ManualReviews=Map<string,Review>;
/** pendingAudit: OpenMU audit attempts still Pending around the receipt's time, or null when Audit could not be read. */
export type ManualContext={saved:unknown;savedCheck:'matches'|'not_confirmed'|'not_applicable';audit:unknown[]|null;pendingAudit:number|null};
const exact=(value:any,keys:string[])=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const token=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const lifetimeMs=120_000;
/** Same threshold as OpenMU's closure of a Pending audit attempt: every Studio write finishes or times out far sooner. */
export const manualMinimumAgeMs=10*60_000;
/** Refuses a decision while the original write could still be running, so a later repeat cannot apply it twice. */
function assertSettled(receipt:OperationReceipt,context:ManualContext,now:number){
 if(now-Date.parse(receipt.updatedAt)<manualMinimumAgeMs)throw new Error('La operación es demasiado reciente. Espera 10 minutos desde su último cambio antes de resolverla a mano.');
 if(context.pendingAudit===null)throw new Error('No se pudo leer la Auditoría de OpenMU. Inicia sesión como Administrator y vuelve a revisarla.');
 if(context.pendingAudit>0)throw new Error('OpenMU tiene un registro de Auditoría Pending de esa hora: la operación original podría seguir en curso. Espera a que termine o ciérralo en el Marcador de envío.');
}
const secretKey=/password|token|cookie|secret|session|apikey|authorization/i;

/** A bounded, secret-free copy of a saved-state read for the review dialog. */
export function boundedSaved(value:unknown,depth=0):unknown{
 if(depth>6)return '…';
 if(Array.isArray(value))return value.slice(0,50).map(entry=>boundedSaved(entry,depth+1));
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).filter(([key])=>!secretKey.test(key)).slice(0,80).map(([key,entry])=>[key,boundedSaved(entry,depth+1)]));
 if(typeof value==='string')return value.slice(0,500);
 return typeof value==='number'||typeof value==='boolean'||value===null?value:null;
}

export async function handleManualResolution(request:Request,{journal,reviews,session,ownerId,readAccess,readContext,json,readOnly=false,now=Date.now}:{
 journal:OperationJournal;reviews:ManualReviews;session:string;ownerId:string;readAccess:()=>Promise<Access>;
 readContext:(receipt:OperationReceipt)=>Promise<ManualContext>;json:(body:any,status?:number)=>Response;readOnly?:boolean;now?:()=>number;
}){
 const url=new URL(request.url),path=url.pathname;
 if(request.method!=='POST'||!['/api/operations/manual/preview','/api/operations/manual/apply','/api/operations/manual/cancel'].includes(path))return json({error:'Resolución manual no disponible.'},405);
 if(url.search)throw new Error('La resolución manual no admite parámetros adicionales.');
 if(readOnly)return json({error:'Esta versión de prueba permite consultar. Los cambios se hacen en el panel principal.'},403);
 const body=await request.json() as any;
 for(const [key,review]of reviews)if(review.expires<=now())reviews.delete(key);
 if(path.endsWith('/preview')){
  if(!exact(body,['id'])||!operationId(body.id))throw new Error('Selecciona la operación exacta.');
  if(reviews.size>=20)throw new Error('Hay demasiadas revisiones abiertas. Cancela las anteriores o espera a que venzan.');
  const access=await readAccess();administratorKind(access);
  const receipt=await journal.transaction(tx=>tx.get(body.id,ownerId));
  if(!receipt)return json({error:'No se encontró un registro verificable para esta operación.'},404);
  if(!blockingReceipt(receipt))throw new Error('Esta operación no está bloqueando Studio. No necesita resolución manual.');
  const context=await readContext(receipt);
  assertSettled(receipt,context,now());
  return journal.transaction(tx=>{
   // The token is bound to the exact state reviewed: any transition in between invalidates it.
   const current=tx.get(body.id,ownerId);
   if(!current||current.status!==receipt.status||current.updatedAt!==receipt.updatedAt)throw new Error('La operación cambió durante la revisión. Vuelve a revisarla.');
   const value=randomBytes(32).toString('hex'),expires=now()+lifetimeMs;
   reviews.set(value,{token:value,id:current.id,session,ownerId,status:current.status,updatedAt:current.updatedAt,principalId:access.principalId,configurationId:access.configurationId,cookieKey:access.cookieKey,expires});
   return json({schemaVersion:1,ownerId,review:{token:value,id:current.id,status:current.status,updatedAt:current.updatedAt,title:current.review.title,scope:current.scope,
    identity:current.identity??null,intended:{request:current.request,before:current.review.before??null,after:current.review.after??null},
    saved:context.saved,savedCheck:context.savedCheck,audit:context.audit,expiresAt:new Date(expires).toISOString()}});
  });
 }
 if(path.endsWith('/cancel')){
  if(!exact(body,['token'])||!token(body.token))throw new Error('Selecciona la revisión exacta.');
  const review=reviews.get(body.token);if(review?.session===session)reviews.delete(body.token);
  return json({schemaVersion:1,ownerId,cancelled:true});
 }
 if(!exact(body,['token','id','outcome','note'])||!token(body.token)||!operationId(body.id)||!['applied','not_applied'].includes(body.outcome)||typeof body.note!=='string')throw new Error('Completa la decisión y la nota de la revisión.');
 const note=body.note.trim();if(!manualNote(note))throw new Error('Escribe una nota de 4 a 200 caracteres, en una sola línea.');
 const review=reviews.get(body.token);
 // Single use: the token is consumed before any check, so a failed attempt needs a new review.
 if(review)reviews.delete(body.token);
 if(!review||review.session!==session||review.ownerId!==ownerId||review.id!==body.id||review.expires<=now())throw new Error('La revisión venció o ya se consumió. Revisa la operación de nuevo.');
 const access=await readAccess();administratorKind(access);
 if(access.principalId!==review.principalId||access.configurationId!==review.configurationId||access.cookieKey!==review.cookieKey)throw new Error('El acceso de OpenMU cambió. Revisa la operación de nuevo.');
 const reviewed=await journal.transaction(tx=>tx.get(body.id,ownerId));
 if(!reviewed)throw new Error('La operación cambió desde la revisión. Revisa de nuevo antes de resolverla.');
 // Check again at apply time: an OpenMU attempt may have started or stayed Pending since the review.
 assertSettled(reviewed,await readContext(reviewed),now());
 return journal.transaction(async tx=>{
  const current=tx.get(body.id,ownerId);
  if(!current||current.status!==review.status||current.updatedAt!==review.updatedAt||!blockingReceipt(current))throw new Error('La operación cambió desde la revisión. Revisa de nuevo antes de resolverla.');
  const manual:ManualResolution={outcome:body.outcome,from:current.status as ManualResolution['from'],principalId:access.principalId.toLowerCase(),note};
  const resolved=await tx.transition(current.id,'resolved','manual',manual);
  return json({schemaVersion:1,ownerId,operation:{id:resolved.id,status:resolved.status,resolution:resolved.resolution,manual:resolved.manual,updatedAt:resolved.updatedAt}});
 });
}
