// Exports OpenMU's own backup (zip of JSON, with or without accounts) or database snapshot through Studio.
// Two steps: POST /api/backup-export/start checks the signed-in OpenMU Administrator and returns a one-use
// download link; GET /api/backup-export/download streams OpenMU's file with that Administrator's cookie.
// Nothing is buffered by Studio and no cookie, token or file content is written to the action log.
import {createHash,randomBytes} from 'node:crypto';
import {adminCookie,WorldAccessError} from './world-bridge';

export type BackupKind='accounts'|'no-accounts'|'snapshot';
export const backupKinds:readonly BackupKind[]=['accounts','no-accounts','snapshot'];
export const MAX_EXPORT_BYTES=2*1024**3;
const tokenPattern=/^[a-f0-9]{48}$/;
const loopback=['127.0.0.1','localhost'];
const noStore={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:noStore});
const fail=(error:string,status:number,errorEn?:string)=>json({error,...(errorEn?{errorEn}:{})},status);

export const upstreamPath=(kind:BackupKind)=>kind==='snapshot'?'/admin/backup/snapshot':'/admin/backup?includeAccounts='+(kind==='accounts'?'true':'false');

/** openmu-backup-YYYYMMDD-HHMMSS.zip (local time); the account-less and snapshot files say so in the name. */
export function exportFileName(kind:BackupKind,date:Date):string{
 const p=(n:number,w=2)=>String(n).padStart(w,'0');
 const stamp=`${date.getFullYear()}${p(date.getMonth()+1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`;
 const prefix=kind==='snapshot'?'openmu-snapshot-':kind==='no-accounts'?'openmu-backup-noaccounts-':'openmu-backup-';
 return prefix+stamp+'.zip';
}

/** Spanish/English message for what OpenMU answered (or null for success). */
export function upstreamProblem(status:number):{status:number;es:string;en:string}|null{
 if(status>=200&&status<300)return null;
 if([301,302,303,307,308,401].includes(status))return {status:428,es:'Inicia sesión como Administrator en OpenMU para exportar copias.',en:'Sign in to OpenMU as Administrator to export backups.'};
 if(status===403)return {status:403,es:'OpenMU rechazó la exportación: hace falta una cuenta Administrator con doble factor al día.',en:'OpenMU refused the export: an Administrator account with two-factor up to date is required.'};
 if(status===404)return {status:409,es:'Esta base de datos no admite snapshots.',en:'This database does not support snapshots.'};
 return {status:502,es:'OpenMU no pudo generar la copia (HTTP '+status+'). Revisa Log Files en OpenMU.',en:'OpenMU could not create the backup (HTTP '+status+'). Check Log Files in OpenMU.'};
}

type Review={session:string;cookieKey:string;kind:BackupKind;expires:number};
type Options={
 port:number;
 fetcher?:typeof fetch;
 /** Reads api/world-management/access with the request's admin cookie; throws WorldAccessError when unusable. */
 readAccess:(request:Request)=>Promise<{role?:string}>;
 log?:(entry:Record<string,unknown>)=>Promise<void>;
 now?:()=>number;
 maxBytes?:number;
 headerTimeoutMs?:number;
 tokenMs?:number;
};
type Context={session:string;user:string;preview?:boolean};

export function createBackupExporter(options:Options){
 const fetcher=options.fetcher??fetch,now=options.now??Date.now,maxBytes=options.maxBytes??MAX_EXPORT_BYTES;
 const headerTimeout=options.headerTimeoutMs??180_000,tokenMs=options.tokenMs??60_000;
 const reviews=new Map<string,Review>();
 const log=async(entry:Record<string,unknown>)=>{try{await options.log?.({scope:'backup',title:'Exportar copia',...entry});}catch{}};
 const keyOf=(request:Request)=>{try{return createHash('sha256').update(adminCookie(request.headers.get('cookie'))).digest('hex');}catch{return '';}};

 async function handle(request:Request,url:URL,ctx:Context):Promise<Response|null>{
  if(!url.pathname.startsWith('/api/backup-export/'))return null;
  if(!loopback.includes(url.hostname))return fail('Solo disponible desde este equipo.',403,'Only available from this computer.');
  if(ctx.preview)return fail('Esta versión de prueba no exporta copias.',403,'This preview does not export backups.');
  const path=url.pathname.slice('/api/backup-export/'.length);
  if(path==='start'&&request.method==='POST'){
   const body=await request.json().catch(()=>undefined) as any;
   if(!body||typeof body!=='object'||Object.keys(body).join()!=='kind'||!backupKinds.includes(body.kind))return fail('Elige el tipo de copia.',400,'Choose the backup type.');
   const key=keyOf(request);
   if(!key)return fail('Inicia sesión como Administrator en OpenMU para exportar copias.',428,'Sign in to OpenMU as Administrator to export backups.');
   try{
    const access=await options.readAccess(request);
    if(access?.role!=='Administrator')return fail('Solo un Administrator de OpenMU puede exportar copias.',403,'Only an OpenMU Administrator can export backups.');
   }catch(error){
    if(error instanceof WorldAccessError&&[401,403,428].includes(error.status))return fail('Inicia sesión como Administrator en OpenMU para exportar copias.',428,'Sign in to OpenMU as Administrator to export backups.');
    return fail('OpenMU no responde. Enciéndelo y vuelve a intentarlo.',503,'OpenMU is not responding. Start it and try again.');
   }
   for(const [token,review] of reviews)if(review.expires<=now()||review.session===ctx.session)reviews.delete(token);
   const token=randomBytes(24).toString('hex');
   reviews.set(token,{session:ctx.session,cookieKey:key,kind:body.kind,expires:now()+tokenMs});
   // The link itself is a capability: record who received it, without the token.
   await log({user:ctx.user,kind:body.kind,status:'link_issued',expiresInSeconds:Math.round(tokenMs/1000)});
   return json({url:'/api/backup-export/download?token='+token,expiresInSeconds:Math.round(tokenMs/1000)});
  }
  if(path==='download'&&request.method==='GET'){
   const token=url.searchParams.get('token')??'';
   const review=tokenPattern.test(token)?reviews.get(token):undefined;
   reviews.delete(token);
   if(!review||review.session!==ctx.session||review.cookieKey!==keyOf(request)||review.expires<=now())return fail('El enlace de descarga venció. Pulsa Exportar de nuevo.',409,'The download link expired. Press Export again.');
   const host=url.hostname;
   let cookie:string;try{cookie=adminCookie(request.headers.get('cookie'));}catch{return fail('Inicia sesión como Administrator en OpenMU para exportar copias.',428,'Sign in to OpenMU as Administrator to export backups.');}
   const startedAt=new Date(now());
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),headerTimeout);
   let upstream:Response;
   try{upstream=await fetcher(`http://${host}:${options.port}${upstreamPath(review.kind)}`,{headers:{Cookie:cookie},redirect:'manual',signal:controller.signal,cache:'no-store'});}
   catch{
    clearTimeout(timer);
    await log({user:ctx.user,kind:review.kind,status:'unavailable'});
    return fail('OpenMU no respondió a tiempo. Comprueba que está encendido.',503,'OpenMU did not answer in time. Check that it is running.');
   }
   clearTimeout(timer);
   const problem=upstreamProblem(upstream.status);
   if(problem){await upstream.body?.cancel().catch(()=>{});await log({user:ctx.user,kind:review.kind,status:'refused',httpStatus:upstream.status});return fail(problem.es,problem.status,problem.en);}
   const declared=Number(upstream.headers.get('content-length')??'');
   if(Number.isFinite(declared)&&declared>maxBytes){await upstream.body?.cancel().catch(()=>{});await log({user:ctx.user,kind:review.kind,status:'too_large'});return fail('La copia supera el límite de 2 GiB que Studio descarga. Usa la página Setup de OpenMU.',413,'The backup exceeds the 2 GiB Studio downloads. Use the OpenMU Setup page.');}
   if(!upstream.body){await log({user:ctx.user,kind:review.kind,status:'empty'});return fail('OpenMU devolvió una copia vacía.',502,'OpenMU returned an empty backup.');}
   let bytes=0;
   const counter=new TransformStream<Uint8Array,Uint8Array>({
    transform(chunk,out){bytes+=chunk.byteLength;if(bytes>maxBytes)throw new Error('too large');out.enqueue(chunk);},
    flush(){void log({user:ctx.user,kind:review.kind,status:'exported',bytes,startedAt:startedAt.toISOString()});},
   });
   upstream.body.pipeTo(counter.writable).catch(()=>{void log({user:ctx.user,kind:review.kind,status:'interrupted',bytes,startedAt:startedAt.toISOString()});});
   const name=exportFileName(review.kind,startedAt);
   return new Response(counter.readable,{status:200,headers:{...noStore,'Content-Type':'application/zip','Content-Disposition':`attachment; filename="${name}"`,
    ...(Number.isFinite(declared)&&declared>0?{'Content-Length':String(declared)}:{})}});
  }
  return fail('Ruta no disponible.',404,'Route not available.');
 }
 return {handle};
}
