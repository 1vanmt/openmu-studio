import {readdir,lstat,readFile,open} from 'node:fs/promises';
import {createHash} from 'node:crypto';

type Backup = {name:string;createdAt:string;sizeBytes:number};
type BackupIntegrity = {backupName:string;sha256:string;sizeBytes?:number};
const backupNamePattern=/^openmu-\d{8}-\d{6}\.dump$/;
const sha256Pattern=/^[a-f0-9]{64}$/i;

// Hash only the retained backup named by the restore evidence, without buffering its bytes.
export async function restoreBackupIntegrity(directory: URL, report: any): Promise<BackupIntegrity|null> {
 if(report?.status!=='verified'||report.cleanupComplete!==true||!Number.isInteger(report.tableCount)||report.tableCount<=0||typeof report.backupName!=='string'||!backupNamePattern.test(report.backupName)||typeof report.backupSha256!=='string'||!sha256Pattern.test(report.backupSha256))return null;
 try{
  const path=new URL(report.backupName,directory);
  if(!(await lstat(path)).isFile())return null;
  const file=await open(path,'r');
  try{
   const before=await file.stat();if(!before.isFile())return null;
   const hash=createHash('sha256');
   for await(const chunk of file.createReadStream({autoClose:false}))hash.update(chunk);
   const after=await file.stat(),retained=await lstat(path);
   if(!retained.isFile()||before.size!==after.size||before.mtimeMs!==after.mtimeMs||before.ctimeMs!==after.ctimeMs||after.dev!==retained.dev||after.ino!==retained.ino||after.size!==retained.size||after.mtimeMs!==retained.mtimeMs||after.ctimeMs!==retained.ctimeMs)return null;
   return {backupName:report.backupName,sha256:hash.digest('hex'),sizeBytes:after.size};
  }finally{await file.close();}
 }catch{return null;}
}

export function normalizeMaintenance(rows: unknown, backups: Backup[], report: any, integrity: BackupIntegrity|null = null) {
 const known=[['game','Servidor del juego',8090],['proxy','Conexión del navegador',3000],['client','Cliente web',5173],['console','Panel de administración',8091],['database','Base de datos PostgreSQL',55432]] as const;
 const states=Array.isArray(rows)?rows:[];
 const services=known.map(([id,label,port])=>({id,label,port,status:states.find(row=>row?.id===id&&['running','stopped','unknown'].includes(row.status))?.status??'unknown'}));
 const verified=report?.status==='verified'&&report.cleanupComplete===true&&Number.isInteger(report.tableCount)&&report.tableCount>0&&typeof report.backupName==='string'&&backupNamePattern.test(report.backupName)&&typeof report.backupSha256==='string'&&sha256Pattern.test(report.backupSha256)&&integrity!==null&&integrity.backupName===report.backupName&&sha256Pattern.test(integrity.sha256)&&integrity.sha256.toLowerCase()===report.backupSha256.toLowerCase();
 const status=verified?'verified':report?.status==='failed'?'failed':'not_tested';
 const reason=verified?null:report?.status==='verified'?'unconfirmed_file':status==='failed'?'restore_failed':'no_report';
 return {checkedAt:new Date().toISOString(),services,backups,restoreVerification:{status,reason,checkedAt:typeof report?.checkedAt==='string'&&Number.isFinite(Date.parse(report.checkedAt))?report.checkedAt:undefined,...(verified?{backupName:report.backupName,tableCount:report.tableCount,sha256:integrity.sha256.toLowerCase(),sizeBytes:integrity.sizeBytes,comparison:report.comparison==='all_saved_rows'?'all_saved_rows':null,cleanupComplete:true}:{}),message:verified?`Restauración aislada verificada: ${report.tableCount} tablas, sin reemplazar la partida activa.`:'No hay una recuperación verificada disponible. Las copias no se restauran desde este panel.'}};
}

export async function listBackups(directory: URL): Promise<Backup[]> {
 const entries=await readdir(directory,{withFileTypes:true});
 const records=await Promise.all(entries
  .filter(entry=>entry.isFile()&&backupNamePattern.test(entry.name))
  .map(async ({name})=>{
   const metadata=await lstat(new URL(name,directory)).catch(()=>null);
   return metadata?.isFile()&&metadata.size>0?{name,createdAt:metadata.mtime.toISOString(),sizeBytes:metadata.size}:null;
  }));
 return records.filter((row):row is Backup=>row!==null)
  .sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.name.localeCompare(a.name)).slice(0,20);
}

export async function maintenance(){
 const root=new URL('../',import.meta.url);
 const config=JSON.parse(await readFile(new URL('state/local.json',root),'utf8'));
 const result=await Promise.allSettled([
  (async()=>{const worker=Bun.spawn([config.PowerShell,'-NoProfile','-File',new URL('inspect-services.ps1',root).pathname.replace(/^\/([A-Za-z]:)/,'$1')],{stdout:'pipe',stderr:'pipe',windowsHide:true});const output=await new Response(worker.stdout).text();if(await worker.exited!==0)throw new Error('Estado no disponible');return JSON.parse(output);})(),
  listBackups(new URL('state/backups/',root)),
  readFile(new URL('state/restore-verification.json',root),'utf8').then(JSON.parse),
 ]);
 const report=result[2].status==='fulfilled'?result[2].value:null;
 const backups=result[1].status==='fulfilled'?result[1].value:[];
 const integrity=await restoreBackupIntegrity(new URL('state/backups/',root),report);
 return normalizeMaintenance(result[0].status==='fulfilled'?result[0].value:[],backups,report,integrity);
}
