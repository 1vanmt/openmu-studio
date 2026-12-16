import {readdir,lstat,readFile,open,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {connect} from 'node:net';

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

const knownServices=[['game','Servidor del juego',8090],['proxy','Conexión del navegador',3000],['client','Cliente web',5173],['console','Panel de administración',8091],['database','Base de datos PostgreSQL',55432]] as const;
type ServiceId=typeof knownServices[number][0];
export type ServicePorts=Partial<Record<ServiceId,number>>;
const serviceStates=['running','stopped','unknown'];

// Optional `ServicePorts` in state/local.json overrides the launcher's default loopback ports.
export function servicePorts(config: any): Record<ServiceId,number> {
 const overrides=config?.ServicePorts&&typeof config.ServicePorts==='object'?config.ServicePorts:{};
 return Object.fromEntries(knownServices.map(([id,,port])=>{const value=overrides[id];return [id,Number.isInteger(value)&&value>0&&value<65536?value:port];})) as Record<ServiceId,number>;
}

export function probeLoopbackPort(port: number, timeoutMs = 750): Promise<boolean> {
 return new Promise(resolve=>{
  const socket=connect({host:'127.0.0.1',port});
  const finish=(open:boolean)=>{clearTimeout(timer);socket.destroy();resolve(open);};
  const timer=setTimeout(()=>finish(false),timeoutMs);
  socket.once('connect',()=>finish(true));
  socket.once('error',()=>finish(false));
 });
}

// The PID inspector only knows services started by the local launcher. A manually started
// service has no PID file, so a listener on its loopback port also counts as running.
export async function reconcileServiceStates(rows: unknown, ports: Record<ServiceId,number>, probe: (port:number)=>Promise<boolean> = probeLoopbackPort) {
 const states=Array.isArray(rows)?rows:[];
 return Promise.all(knownServices.map(async ([id])=>{
  const status=states.find(row=>row?.id===id&&serviceStates.includes(row.status))?.status??'unknown';
  if(status==='running')return {id,status,detectedBy:'pid'};
  return await probe(ports[id]).catch(()=>false)?{id,status:'running',detectedBy:'port'}:{id,status};
 }));
}

export function inspectorScriptPath(root: URL): string {
 return fileURLToPath(new URL('inspect-services.ps1',root));
}

export function normalizeMaintenance(rows: unknown, backups: Backup[], report: any, integrity: BackupIntegrity|null = null, ports: ServicePorts = {}) {
 const states=Array.isArray(rows)?rows:[];
 const services=knownServices.map(([id,label,port])=>{
  const row=states.find(row=>row?.id===id&&serviceStates.includes(row.status));
  return {id,label,port:ports[id]??port,status:row?.status??'unknown',...(row?.detectedBy==='pid'||row?.detectedBy==='port'?{detectedBy:row.detectedBy}:{})};
 });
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
  // The PID inspector is a Windows PowerShell script for the bundled local launcher. Elsewhere (Linux, macOS)
  // Studio has no PID files to read, so service states come from the loopback port probes below.
  (async()=>{if(process.platform!=='win32'||typeof config.PowerShell!=='string'||!config.PowerShell)return [];const worker=Bun.spawn([config.PowerShell,'-NoProfile','-File',inspectorScriptPath(root)],{stdout:'pipe',stderr:'pipe',windowsHide:true});const output=await new Response(worker.stdout).text();if(await worker.exited!==0)throw new Error('Estado no disponible');return JSON.parse(output);})(),
  listBackups(new URL('state/backups/',root)),
  readFile(new URL('state/restore-verification.json',root),'utf8').then(JSON.parse),
 ]);
 const report=result[2].status==='fulfilled'?result[2].value:null;
 const backups=result[1].status==='fulfilled'?result[1].value:[];
 const integrity=await restoreBackupIntegrity(new URL('state/backups/',root),report);
 const ports=servicePorts(config);
 const states=await reconcileServiceStates(result[0].status==='fulfilled'?result[0].value:[],ports);
 const result2=normalizeMaintenance(states,backups,report,integrity,ports);
 // The recovery drill restores into a throwaway PostgreSQL with Windows PowerShell; it is not offered elsewhere.
 const drillReady=process.platform==='win32'&&await stat(new URL('runtime/postgresql/pgsql/bin/',root)).then(info=>info.isDirectory(),()=>false);
 // Backups come from OpenMU's own export (see studio-backup-export.ts); local .dump files are only listed if present.
 return {...result2,services:visibleServices(result2.services,config),recoveryDrill:{available:drillReady}};
}

// Browser bridge and web client belong to installations that run them. Show them only when
// they answer or the installation lists them in ServicePorts.
const optionalServices=new Set(['proxy','client']);
export function visibleServices<T extends {id:string;status:string}>(services:T[],config:any):T[] {
 const configured=config?.ServicePorts&&typeof config.ServicePorts==='object'?config.ServicePorts:{};
 return services.filter(service=>!optionalServices.has(service.id)||service.status==='running'||Object.hasOwn(configured,service.id));
}
