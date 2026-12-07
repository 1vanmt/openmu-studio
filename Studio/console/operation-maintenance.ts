import {randomBytes} from 'node:crypto';
import type {JournalTransaction,OperationJournal} from './operation-journal';

type Access={principalId:string;configurationId:string;role:string;cookieKey:string};
type Review={id:string;session:string;ownerId:string;principalId:string;configurationId:string;cookieKey:string;fingerprint:string;expires:number};
const guid=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)&&!/^0{8}(?:-0{4}){3}-0{12}$/.test(value);
const fingerprint=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const exact=(value:any,keys:string[])=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
export type MaintenanceReviews=Map<string,Review>;
export function administratorKind(value:Access){
 if(!value||value.role!=='Administrator'||!guid(value.principalId)||!guid(value.configurationId)||!fingerprint(value.cookieKey))throw new Error('Inicia sesión como Administrator en el panel original de OpenMU.');
 return value.principalId.toLowerCase()==='00000000-0000-0000-0000-00000000b007'?'temporary':'persistent';
}
/** Only the original cookie-authorized Administrator may review or commit maintenance. No game writer is invoked. */
export async function handleJournalMaintenance(request:Request,{journal,reviews,session,ownerId,readAccess,json,closeExpiredPreviews,now=Date.now}:{journal:OperationJournal;reviews:MaintenanceReviews;session:string;ownerId:string;readAccess:()=>Promise<Access>;json:(body:any,status?:number)=>Response;closeExpiredPreviews?:(tx:JournalTransaction)=>Promise<void>;now?:()=>number}){
 const url=new URL(request.url),path=url.pathname;
 if(request.method==='GET'&&path==='/api/operations/maintenance'){
  if(url.search)throw new Error('Esta consulta no admite filtros.');
  let administrator:{kind:string;verified:boolean}={kind:'unavailable',verified:false};
  try{const access=await readAccess();administrator={kind:administratorKind(access),verified:true};}catch{}
  return journal.transaction(async tx=>{
   if(administrator.verified)await closeExpiredPreviews?.(tx);
   return json({schemaVersion:1,ownerId,status:tx.maintenance(ownerId),administrator});
  });
 }
 if(request.method==='GET'&&path==='/api/operations/history'){
  if([...url.searchParams.keys()].some(key=>!['offset','account','character'].includes(key))||['offset','account','character'].some(key=>url.searchParams.getAll(key).length>1))throw new Error('El historial admite sólo su página, una cuenta y un personaje.');
  const raw=url.searchParams.get('offset')??'0';if(!/^(?:0|[1-9][0-9]{0,4})$/.test(raw))throw new Error('Selecciona una página válida.');
  const account=url.searchParams.get('account')??undefined,character=url.searchParams.get('character')??undefined;
  if(account!==undefined&&!/^[A-Za-z0-9]{1,10}$/.test(account)||character!==undefined&&!/^[^\u0000-\u001f]{1,32}$/.test(character))throw new Error('Cuenta o personaje no válidos.');
  return journal.transaction(tx=>json({schemaVersion:1,ownerId,...tx.history(ownerId,Number(raw),account||character?25:20,{account,character})}));
 }
 if(request.method==='GET'&&path==='/api/operations/maintenance/result'){
  if(url.searchParams.size!==1||!fingerprint(url.searchParams.get('fingerprint')))throw new Error('Selecciona el archivo exacto que quieres comprobar.');
  return journal.transaction(tx=>json({schemaVersion:1,ownerId,sourceFingerprint:url.searchParams.get('fingerprint'),result:tx.archiveResult(ownerId,url.searchParams.get('fingerprint')!)}));
 }
 if(request.method!=='POST'||!['/api/operations/maintenance/preview','/api/operations/maintenance/archive','/api/operations/maintenance/cancel'].includes(path))return json({error:'Operación de mantenimiento no disponible.'},405);
 if(url.search)throw new Error('El mantenimiento no admite parámetros adicionales.');
 const body=await request.json();
 if(path.endsWith('/preview')){
  if(!exact(body,['fingerprint'])||!fingerprint(body.fingerprint))throw new Error('Actualiza el estado antes de revisar el archivo.');
  for(const [id,review]of reviews)if(review.expires<=now())reviews.delete(id);
  if(reviews.size>=20)throw new Error('Hay demasiadas revisiones abiertas. Cancela las anteriores o espera a que venzan.');
  const access=await readAccess();administratorKind(access);
  return journal.transaction(tx=>{
   const status=tx.maintenance(ownerId);if(status.fingerprint!==body.fingerprint||!status.canArchive)throw new Error('El registro cambió o todavía tiene operaciones sin resolver. Actualiza antes de revisar.');
   const id=randomBytes(24).toString('hex'),expires=now()+120_000;
   reviews.set(id,{id,session,ownerId,principalId:access.principalId,configurationId:access.configurationId,cookieKey:access.cookieKey,fingerprint:status.fingerprint,expires});
   return json({schemaVersion:1,ownerId,review:{id,fingerprint:status.fingerprint,records:status.activeRecords,bytes:status.activeBytes,expiresAt:new Date(expires).toISOString()}});
  });
 }
 if(!exact(body,['id'])||typeof body.id!=='string'||!/^[a-f0-9]{48}$/.test(body.id))throw new Error('Selecciona la revisión exacta.');
 const review=reviews.get(body.id);
 if(!review||review.session!==session||review.ownerId!==ownerId||review.expires<=now())throw new Error('La revisión venció o ya se consumió. Actualiza y revisa de nuevo.');
 reviews.delete(body.id);
 if(path.endsWith('/cancel'))return json({schemaVersion:1,ownerId,cancelled:true});
 const access=await readAccess();administratorKind(access);
 if(access.principalId!==review.principalId||access.configurationId!==review.configurationId||access.cookieKey!==review.cookieKey)throw new Error('El acceso de OpenMU cambió. Actualiza y prepara una revisión nueva.');
 return journal.transaction(async tx=>json({schemaVersion:1,ownerId,result:await tx.archive(ownerId,review.fingerprint),status:tx.maintenance(ownerId)}));
}
