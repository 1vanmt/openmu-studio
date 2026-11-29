import {randomBytes} from 'node:crypto';
import {lstat,mkdir,open,readFile,readdir,unlink} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {restoreBackupIntegrity} from './maintenance';
import {administratorKind} from './operation-maintenance';
import {WorldAccessError} from './world-bridge';

type Access={principalId:string;configurationId:string;role:string;cookieKey:string};
type Backup={name:string;sha256:string;tableCount:number;sizeBytes:number};
type Claim={schemaVersion:1;id:string;ownerId:string;principalId:string;configurationId:string;startedAt:string;backup:Backup};
type Receipt=Claim&{outcome:'verified'|'failed'|'cleanup_required';finishedAt:string;restoredTables:number|null;cleanupComplete:boolean};
type Review={claim:Claim;session:string;cookieKey:string;expires:number};
const hex=(value:unknown,size:number)=>typeof value==='string'&&value.length===size&&/^[0-9a-f]+$/.test(value);
const guid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
const time=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const exact=(value:any,key:string)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===1&&Object.hasOwn(value,key);
const validBackup=(value:any):value is Backup=>value&&typeof value.name==='string'&&/^openmu-\d{8}-\d{6}\.dump$/.test(value.name)
 &&hex(value.sha256,64)&&Number.isSafeInteger(value.tableCount)&&value.tableCount>0&&Number.isSafeInteger(value.sizeBytes)&&value.sizeBytes>0;
const validClaim=(value:any):value is Claim=>value?.schemaVersion===1&&hex(value.id,48)&&hex(value.ownerId,64)
 &&guid(value.principalId)&&guid(value.configurationId)&&time(value.startedAt)&&validBackup(value.backup);
const matches=(claim:Claim,ownerId:string,access:Access)=>claim.ownerId===ownerId&&claim.principalId===access.principalId&&claim.configurationId===access.configurationId;
const sameBackup=(a:Backup,b:Backup)=>a.name===b.name&&a.sha256===b.sha256&&a.tableCount===b.tableCount&&a.sizeBytes===b.sizeBytes;
const projectBackup=(value:Backup)=>({name:value.name,sha256:value.sha256,tableCount:value.tableCount,sizeBytes:value.sizeBytes});
const projectReceipt=(value:Receipt)=>({id:value.id,startedAt:value.startedAt,finishedAt:value.finishedAt,backup:projectBackup(value.backup),
 outcome:value.outcome,restoredTables:value.restoredTables,cleanupComplete:value.cleanupComplete});
const invalid=(message:string,status=400)=>new WorldAccessError(message,status);

async function readJson(path:URL){
 try{
  if(!(await lstat(path)).isFile())throw new Error('The recovery record is not an ordinary file.');
  return JSON.parse(await readFile(path,'utf8'));
 }catch(error:any){
  if(error?.code==='ENOENT')return null;
  throw error;
 }
}

export function createRecoveryService({powerShell,root=new URL('../',import.meta.url),launch,now=Date.now}:{
 powerShell?:string;root?:URL;launch?:(id:string)=>void;now?:()=>number;
}={}){
 const directory=new URL('state/recovery-drills/',root),current=new URL('current.json',directory),reviews=new Map<string,Review>();
 const start=launch??((id:string)=>{
  if(typeof powerShell!=='string'||!powerShell)throw new Error('PowerShell is unavailable.');
  const script=fileURLToPath(new URL('./studio-recovery-drill.ps1',import.meta.url));
  Bun.spawn([powerShell,'-NoProfile','-NonInteractive','-File',script,'-RunId',id],{cwd:fileURLToPath(root),stdin:'ignore',stdout:'ignore',stderr:'ignore',windowsHide:true});
 });

 async function approvedBackup():Promise<Backup|null>{
  const report=await readJson(new URL('state/restore-verification.json',root));
  if(report?.comparison!=='all_saved_rows'||!time(report.checkedAt))return null;
  const integrity=await restoreBackupIntegrity(new URL('state/backups/',root),report);
  const backup={name:integrity?.backupName,sha256:integrity?.sha256,tableCount:report.tableCount,sizeBytes:integrity?.sizeBytes};
  return validBackup(backup)&&report.backupSha256.toLowerCase()===backup.sha256?backup:null;
 }

 async function activeClaim(){
  const claim=await readJson(current);
  if(claim!==null&&!validClaim(claim))throw invalid('Studio no pudo leer el estado del ensayo.',503);
  return claim as Claim|null;
 }

 async function receipts(ownerId:string,access:Access){
  const entries=await readdir(directory,{withFileTypes:true}).catch(error=>{if(error.code==='ENOENT')return [];throw error;});
  const results:Receipt[]=[];
  for(const entry of entries){
   if(!entry.isFile()||!/^[0-9a-f]{48}\.json$/.test(entry.name))continue;
   const saved=await readJson(new URL(entry.name,directory));
   if(validClaim(saved)&&entry.name===saved.id+'.json'&&matches(saved,ownerId,access)){
    const result=saved as Receipt;
    if(time(result.finishedAt)&&Date.parse(result.finishedAt)>=Date.parse(result.startedAt)
       &&((result.outcome==='verified'&&result.cleanupComplete===true&&result.restoredTables===result.backup.tableCount)
       ||(result.outcome==='failed'&&result.cleanupComplete===true&&result.restoredTables===null)
       ||(result.outcome==='cleanup_required'&&result.cleanupComplete===false&&result.restoredTables===null)))results.push(result);
   }
  }
  return results.sort((a,b)=>b.finishedAt.localeCompare(a.finishedAt)).slice(0,5).map(projectReceipt);
 }

 async function claimRun(claim:Claim){
  await mkdir(directory,{recursive:true});
  if(!(await lstat(directory)).isDirectory())throw invalid('El registro de ensayos no está disponible.',503);
  const file=await open(current,'wx').catch(error=>{
   if(error.code==='EEXIST')throw invalid('Ya hay un ensayo de recuperación pendiente.',409);
   throw error;
  });
  try{await file.writeFile(JSON.stringify(claim),'utf8');await file.sync();}
  finally{await file.close();}
  try{start(claim.id);}
  catch{
   // A synchronous launch error means the child was never created.
   await unlink(current);
   throw invalid('No se pudo iniciar el ensayo de recuperación.',503);
  }
 }

 return async function handle(request:Request,{session,ownerId,readAccess,readOnly,json}:{
  session:string;ownerId:string;readAccess:()=>Promise<Access>;readOnly:boolean;json:(body:any,status?:number)=>Response;
 }){
  const url=new URL(request.url),base='/api/operations/recovery';
  if(url.search)throw invalid('El ensayo de recuperación no admite parámetros adicionales.');
  if(!(request.method==='GET'&&url.pathname===base)
     &&!(request.method==='POST'&&['/preview','/cancel','/apply'].some(suffix=>url.pathname===base+suffix))){
   return json({error:'Operación de recuperación no disponible.'},405);
  }
  const access=await readAccess();
  administratorKind(access);
  if(request.method==='GET'){
   const [backup,claim]=await Promise.all([approvedBackup(),activeClaim()]);
   // The worker publishes its receipt before releasing the lease.
   const history=await receipts(ownerId,access);
   const active=claim&&matches(claim,ownerId,access)?{
    id:claim.id,startedAt:claim.startedAt,backup:projectBackup(claim.backup),
    outcome:history.some(run=>run.id===claim.id&&run.outcome==='cleanup_required')?'cleanup_required':now()-Date.parse(claim.startedAt)>=180_000?'check_status':'running',
   }:null;
   return json({backup,active,blocked:claim!==null,canReview:!readOnly&&backup!==null&&claim===null,history});
  }
  if(readOnly)throw invalid('La vista de prueba permite consultar los ensayos.',403);
  const body=await request.json();
  if(url.pathname===base+'/preview'){
   if(!exact(body,'sha256')||!hex(body.sha256,64))throw invalid('Selecciona la copia verificada.');
   const [backup,active]=await Promise.all([approvedBackup(),activeClaim()]);
   if(active)throw invalid('Ya hay un ensayo de recuperación pendiente.',409);
   if(!backup||backup.sha256!==body.sha256)throw invalid('La copia verificada cambió. Actualiza para revisarla otra vez.',409);
   for(const [id,review] of reviews)if(review.expires<=now())reviews.delete(id);
   if(reviews.size>=20)throw invalid('Espera a que caduque una de las revisiones abiertas.',409);
   const id=randomBytes(24).toString('hex'),expires=now()+120_000;
   const claim:Claim={schemaVersion:1,id,ownerId,principalId:access.principalId,configurationId:access.configurationId,startedAt:new Date(now()).toISOString(),backup};
   reviews.set(id,{claim,expires,session,cookieKey:access.cookieKey});
   return json({id,backup,expiresAt:new Date(expires).toISOString()});
  }
  if(!exact(body,'id')||!hex(body.id,48))throw invalid('Selecciona la revisión exacta.');
  const review=reviews.get(body.id);
  if(!review||review.session!==session||review.cookieKey!==access.cookieKey||!matches(review.claim,ownerId,access)||review.expires<=now()){
   throw invalid('La revisión venció o el acceso cambió. Actualiza antes de volver a revisar.',409);
  }
  reviews.delete(body.id);
  if(url.pathname===base+'/cancel')return json({id:body.id,cancelled:true});
  const backup=await approvedBackup();
  if(!backup||!sameBackup(backup,review.claim.backup))throw invalid('La copia verificada cambió. Actualiza para revisarla otra vez.',409);
  const originalAccess=await readAccess();
  administratorKind(originalAccess);
  if(originalAccess.cookieKey!==access.cookieKey||!matches(review.claim,ownerId,originalAccess))throw invalid('El acceso de OpenMU cambió.',409);
  await claimRun({...review.claim,startedAt:new Date(now()).toISOString()});
  return json({id:body.id,accepted:true},202);
 };
}
