import {randomBytes} from 'node:crypto';
import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {studioAuditDetail} from './studio-accounts';

/**
 * Recovery for a Studio dispatch whose OpenMU audit attempt stayed Pending (OpenMU stopped mid-operation),
 * and for the local dispatch marker that keeps Studio's account writes blocked meanwhile.
 * Both follow review -> single-use token -> apply, with the OpenMU Administrator cookie.
 */
const guid=(value:unknown):value is string=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const hex64=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
const singleLine=(value:unknown):value is string=>typeof value==='string'&&value===value.trim()&&value.length>=4&&value.length<=200&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(value);
const terminalOutcomes=['Succeeded','Failed','Refused'];

export function closePendingCommand(body:any){
 const keys=['auditId','decision','note','operationId','apply','confirmationToken'];
 const error=new WorldAccessError('Revisa el registro de Auditoría, la decisión y la nota.',400);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!keys.includes(key)))throw error;
 const {auditId,decision,operationId,apply,confirmationToken=null}=body,note=typeof body.note==='string'?body.note.trim():null;
 if(!guid(auditId)||!guid(operationId)||auditId.toLowerCase()===operationId.toLowerCase()||!['applied','not_applied'].includes(decision)||!singleLine(note)
  ||typeof apply!=='boolean'||(apply?!hex64(confirmationToken):confirmationToken!==null))throw error;
 return {auditId:auditId.toLowerCase(),decision:decision as 'applied'|'not_applied',note,operationId:operationId.toLowerCase(),apply,confirmationToken:confirmationToken as string|null};
}

/** Reviews or records the Administrator's decision about one stale Pending OpenMU audit attempt. */
export async function studioClosePending(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=closePendingCommand(body),host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 const uncertain=()=>new WorldAccessError(command.apply?'OpenMU no confirmó el cierre. Consulta Auditoría antes de repetirlo.':'OpenMU no pudo preparar la revisión del cierre.',503);
 try{
  const upstream=await fetcher(openMuUrl(host)+'/api/studio-accounts/close-pending',{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'
  });
  if([301,302,303,307,308,401,403].includes(upstream.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
  if(upstream.status===400){let message='OpenMU rechazó el cierre.';try{const value:any=await upstream.json();if(/too recent/i.test(value?.error))message='El registro es demasiado reciente. Espera 10 minutos desde su inicio.';else if(/not Pending/i.test(value?.error))message='El registro ya no está Pending.';}catch{}throw new WorldAccessError(message,400);}
  if(upstream.status===409)throw new WorldAccessError('El registro cambió desde la revisión. Vuelve a revisarlo.',409);
  if(!upstream.ok)throw uncertain();
  const response:any=await upstream.json();
  const outcome=command.decision==='applied'?'Succeeded':'Failed';
  if(command.apply){
   if(response?.status!=='applied'||String(response.auditId).toLowerCase()!==command.auditId||response.outcome!==outcome||String(response.closureId).toLowerCase()!==command.operationId)throw uncertain();
   return {status:'applied',auditId:command.auditId,outcome,closureId:command.operationId};
  }
  const change=response?.change;
  if(String(change?.auditId).toLowerCase()!==command.auditId||change.decision!==command.decision||change.outcome!==outcome||change.note!==command.note
   ||typeof change.operation!=='string'||change.operation.length>160||typeof change.principalName!=='string'||change.principalName.length>256||!Number.isFinite(Date.parse(change.startedAt))
   ||!hex64(response.confirmationToken)||!(Date.parse(response.expiresAt)>Date.now()))throw uncertain();
  return {auditId:command.auditId,operation:change.operation,principalName:change.principalName,startedAt:change.startedAt,decision:command.decision,outcome,note:command.note,confirmationToken:response.confirmationToken,expiresAt:response.expiresAt};
 }catch(error){if(error instanceof WorldAccessError)throw error;throw uncertain();}
}

type MarkerReview={token:string;session:string;principalId:string;cookieKey:string;operationId:string;outcome:string;expires:number};
export type MarkerReviews=Map<string,MarkerReview>;
type Marker={current():Promise<string|null>;clear(expected:string):Promise<void>};
type MarkerAccess={principalId:string;cookieKey:string};
type LateCompletion={id:string;outcome:string;completedAt:string|null}|null;

/** Clears the dispatch marker only after OpenMU's audit history shows its exact attempt finished. */
export async function handleDispatchMarker(request:Request,{marker,reviews,session,json,readAccess,readDetail=(id:string)=>studioAuditDetail(request,new URLSearchParams({id})),now=Date.now}:{
 marker:Marker;reviews:MarkerReviews;session:string;json:(body:any,status?:number)=>Response;
 /** The OpenMU Administrator behind this request; the review token is bound to it and to its cookie, like manual resolution. */
 readAccess:()=>Promise<MarkerAccess>;
 readDetail?:(id:string)=>Promise<{entry:{id:string;outcome:string;operation:string;startedAt:string;completedAt:string|null;principalName:string};lateCompletion?:LateCompletion}>;now?:()=>number;
}){
 const path=new URL(request.url).pathname,body=await request.json() as any;
 for(const [key,review]of reviews)if(review.expires<=now())reviews.delete(key);
 if(path.endsWith('/preview')){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length)throw new WorldAccessError('La revisión del marcador no admite datos.',400);
  const operationId=await marker.current();
  if(!operationId)return json({pending:false});
  let entry=null,lateCompletion:LateCompletion=null;
  try{const detail=await readDetail(operationId);entry=detail.entry;lateCompletion=detail.lateCompletion??null;}catch(error){if(!(error instanceof WorldAccessError&&error.status===404))throw error;}
  if(!entry||!terminalOutcomes.includes(entry.outcome))return json({pending:true,operationId,entry,lateCompletion,clearable:false});
  if(reviews.size>=20)throw new WorldAccessError('Hay demasiadas revisiones abiertas. Espera a que venzan.',409);
  const access=await readAccess();
  const token=randomBytes(32).toString('hex'),expires=now()+120_000;
  reviews.set(token,{token,session,principalId:access.principalId,cookieKey:access.cookieKey,operationId,outcome:entry.outcome,expires});
  return json({pending:true,operationId,entry,lateCompletion,clearable:true,confirmationToken:token,expiresAt:new Date(expires).toISOString()});
 }
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!guid(body.operationId)||!hex64(body.confirmationToken))throw new WorldAccessError('Selecciona la revisión exacta del marcador.',400);
 const review=reviews.get(body.confirmationToken);
 if(review)reviews.delete(body.confirmationToken);
 if(!review||review.session!==session||review.expires<=now()||review.operationId!==body.operationId.toLowerCase())throw new WorldAccessError('La revisión venció o ya se consumió. Revisa el marcador de nuevo.',409);
 const access=await readAccess();
 if(access.principalId!==review.principalId||access.cookieKey!==review.cookieKey)throw new WorldAccessError('El acceso de OpenMU cambió. Revisa el marcador de nuevo.',409);
 if(await marker.current()!==review.operationId)throw new WorldAccessError('El marcador cambió desde la revisión.',409);
 const entry=(await readDetail(review.operationId)).entry;
 if(!terminalOutcomes.includes(entry.outcome)||entry.outcome!==review.outcome)throw new WorldAccessError('El registro de Auditoría cambió desde la revisión.',409);
 await marker.clear(review.operationId);
 return json({pending:false,cleared:true,operationId:review.operationId,outcome:entry.outcome});
}
