// Starts (and, when the owner configures it, stops) OpenMU from Studio when OpenMU itself cannot help.
// The only commands are the scripts named in state/local.json: `openMuStart.script` and the optional
// `openMuStop.script` (a .ps1 run with PowerShell on Windows, a .sh run with /bin/sh on Linux and macOS).
// The browser sends no path or argument; Studio runs one script at a time,
// hidden, ignores its output (no secrets reach the browser or the logs) and waits with a timeout.
// Before a start, the admin port and the game ports (Connect Server and Server 0 by default) must be
// free, so a hung OpenMU is never doubled. The start script must itself refuse when OpenMU still runs.
// Stopping or restarting needs the signed-in OpenMU Administrator (read through api/studio-servers)
// and a one-use review that proves no player is online.
import {createHash,randomBytes} from 'node:crypto';
import {lstat} from 'node:fs/promises';
import {connect} from 'node:net';
import {posix,win32} from 'node:path';
import {adminCookie} from './world-bridge';

export type LauncherAction='start'|'stop'|'restart';
export type LauncherPhase='idle'|'starting'|'stopping'|'restarting';
export type LauncherOutcome='started'|'stopped'|'restarted'|'failed'|'timeout'|'still_running'|'ports_busy';
type ServerRow={id:number;description:string;type:string;state:string;currentConnections:number|null;maximumConnections:number|null};
export type OverviewRead={status:'ok';rows:ServerRow[]}|{status:'signin'}|{status:'error'};
type LastRun={action:LauncherAction;user:string;startedAt:string;finishedAt:string|null;outcome:LauncherOutcome|null;exitCode:number|null};
type Review={action:'stop'|'restart';session:string;cookieKey:string;expires:number;online:number};
type Child={exited:Promise<number|null>;kill():void};
type LauncherOptions={
 config:any;port:number;
 probe?:(port:number)=>Promise<boolean>;
 portInUse?:(port:number)=>Promise<boolean>;
 spawn?:(command:string,args:string[],cwd:string)=>Child;
 platform?:string;
 fileCheck?:(path:string)=>Promise<boolean>;
 overview?:(request:Request)=>Promise<OverviewRead>;
 log?:(entry:Record<string,unknown>)=>Promise<void>;
 assertIdle?:()=>Promise<void>;
 now?:()=>number;
 sleep?:(ms:number)=>Promise<void>;
 timing?:Partial<typeof defaultTiming>;
};
type HandlerContext={session:string;user:string;preview?:boolean};

export const defaultTiming={startTimeoutMs:240_000,stopTimeoutMs:120_000,pollMs:2_000,cooldownMs:60_000,reviewMs:120_000,overviewMs:8_000,
 overviewOkMs:60_000,overviewErrorMs:300_000,overviewRefreshMs:10_000,portWaitMs:20_000};
// OpenMU's defaults: Connect Server (first client) 44405 and Server 0 on 45901.
export const DEFAULT_GAME_PORTS=[44405,45901];
export const WINDOWS_POWERSHELL=win32.join(process.env.SystemRoot??'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
const reviewPattern=/^[a-f0-9]{48}$/;
const loopback=['127.0.0.1','localhost'];
const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const plain=(value:any)=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exactKeys=(value:any,keys:string[])=>plain(value)&&Object.keys(value).sort().join('|')===[...keys].sort().join('|');
const onlyKeys=(value:any,required:string[],optional:string[])=>plain(value)&&required.every(key=>Object.hasOwn(value,key))&&Object.keys(value).every(key=>required.includes(key)||optional.includes(key));

const isWindows=(platform:string)=>platform==='win32';
/** The launcher script type: PowerShell on Windows, a POSIX shell script elsewhere. */
export function scriptExtension(platform:string=process.platform){return isWindows(platform)?'.ps1':'.sh';}

/** Shape-only check of a configured path: an absolute local path with the given extension
 * (a drive path such as C:\... on Windows, a path from / on Linux and macOS). */
export function scriptPathProblem(value:unknown,extension=scriptExtension(),platform:string=process.platform):string|null{
 if(typeof value!=='string'||!value.trim())return 'falta la ruta';
 if(value.length>260)return 'la ruta es demasiado larga';
 if(/[\u0000-\u001f"'`$;&|<>*?%]/.test(value))return 'la ruta contiene caracteres no permitidos';
 if(!isWindows(platform)){
  if(!value.startsWith('/'))return 'la ruta debe ser absoluta (por ejemplo /opt/openmu/start-openmu.sh)';
  if(value.includes('\\'))return 'la ruta contiene caracteres no permitidos';
  if(posix.normalize(value)!==value)return 'la ruta no debe contener . o .. ni separadores repetidos';
  if(posix.extname(value)!==extension)return extension==='.sh'?'el script debe ser un archivo .sh':'debe ser un archivo '+extension;
  return null;
 }
 if(!/^[A-Za-z]:\\/.test(value.replaceAll('/','\\')))return 'la ruta debe ser absoluta en una unidad local (por ejemplo C:\\...)';
 const normal=win32.normalize(value);
 if(normal.toLowerCase()!==value.replaceAll('/','\\').toLowerCase())return 'la ruta no debe contener . o .. ni separadores repetidos';
 if(win32.extname(normal).toLowerCase()!==extension)return extension==='.ps1'?'el script debe ser un archivo .ps1':'debe ser un archivo '+extension;
 return null;
}

/** Studio's `PowerShell` setting when it names powershell.exe or pwsh.exe by absolute path; otherwise Windows PowerShell. */
export function powerShellPath(config:any){
 const value=config?.PowerShell;
 if(scriptPathProblem(value,'.exe','win32')===null&&['powershell.exe','pwsh.exe'].includes(win32.basename(value).toLowerCase()))return win32.normalize(value) as string;
 return WINDOWS_POWERSHELL;
}

/** Reads `openMuStart` and `openMuStop` from Studio's local config without exposing the paths. */
export function launcherSettings(config:any,platform:string=process.platform){
 const problems:string[]=[];
 const read=(key:string,optional:string[])=>{
  const entry=config?.[key];
  if(entry===undefined||entry===null)return null;
  const example=isWindows(platform)?'C:\\\\ruta\\\\script.ps1':'/ruta/script.sh';
  if(!onlyKeys(entry,['script'],optional)){problems.push(`${key} debe tener la forma {"script": "${example}"${optional.length?', "ports": [44405, 45901]':''}}`);return null;}
  const problem=scriptPathProblem(entry.script,scriptExtension(platform),platform);
  if(problem){problems.push(`${key}.script: ${problem}`);return null;}
  return entry;
 };
 const start=read('openMuStart',['ports']),stop=read('openMuStop',[]);
 let ports=DEFAULT_GAME_PORTS;
 if(start&&Object.hasOwn(start,'ports')){
  const value=start.ports;
  if(Array.isArray(value)&&value.length>=1&&value.length<=8&&value.every((p:any)=>Number.isInteger(p)&&p>0&&p<65536))ports=[...new Set<number>(value)];
  else problems.push('openMuStart.ports debe ser una lista de 1 a 8 puertos (por ejemplo [44405, 45901]).');
 }
 const normal=(path:string)=>isWindows(platform)?win32.normalize(path):path;
 return {start:start?normal(start.script):null,stop:stop?normal(stop.script):null,ports,problems};
}

/** Keeps only the fields Studio shows from OpenMU's server overview; Connect Server included. */
export function serverRows(value:any):ServerRow[]|null{
 const rows=value?.servers??value?.items;
 if(!Array.isArray(rows))return null;
 const count=(n:unknown)=>Number.isSafeInteger(n)&&(n as number)>=0?n as number:null;
 return rows.slice(0,50).filter((row:any)=>row&&Number.isInteger(row.id??row.Id)&&typeof (row.type??row.Type)==='string').map((row:any)=>({
  id:row.id??row.Id,description:String(row.description??row.Description??'').slice(0,80),type:String(row.type??row.Type).slice(0,32),
  state:String(row.state??row.State??'Unknown').slice(0,32),currentConnections:count(row.currentConnections??row.CurrentConnections),maximumConnections:count(row.maximumConnections??row.MaximumConnections)}));
}

/** Players connected to game channels, or null when a channel does not report a count. */
export function onlinePlayers(rows:ServerRow[]|null):number|null{
 if(!rows)return null;
 const games=rows.filter(row=>row.type==='GameServer');
 if(games.some(row=>row.currentConnections===null))return null;
 return games.reduce((sum,row)=>sum+(row.currentConnections??0),0);
}

/** Reads api/studio-servers/overview with the signed-in Administrator's OpenMU cookie, never the API key. */
export async function readStudioOverview(request:Request,port:number,fetcher:typeof fetch=fetch):Promise<OverviewRead>{
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')return {status:'error'};
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{return {status:'signin'};}
 try{
  const response=await fetcher(`http://${host}:${port}/api/studio-servers/overview`,{headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(8000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))return {status:'signin'};
  if(!response.ok)return {status:'error'};
  const rows=serverRows(await response.json());
  return rows?{status:'ok',rows}:{status:'error'};
 }catch{return {status:'error'};}
}

export async function probeOpenMu(port:number):Promise<boolean>{
 try{await fetch(`http://127.0.0.1:${port}/login`,{redirect:'manual',signal:AbortSignal.timeout(3000)});return true;}
 catch{return false;}
}

/** True when something accepts TCP connections on 127.0.0.1:port. */
export function tcpPortInUse(port:number,timeoutMs=1500):Promise<boolean>{
 return new Promise(resolve=>{
  const socket=connect({host:'127.0.0.1',port});
  const done=(value:boolean)=>{socket.removeAllListeners();socket.destroy();resolve(value);};
  socket.setTimeout(timeoutMs,()=>done(false));
  socket.once('connect',()=>done(true));
  socket.once('error',()=>done(false));
 });
}

async function isPlainFile(path:string){
 try{const info=await lstat(path);return info.isFile()&&!info.isSymbolicLink();}catch{return false;}
}

// Bun on Windows loses `detached` children (they exit at once without running), so the script runs as a
// hidden child with no input or output. The script detaches OpenMU itself (Start-Process); that process
// keeps running if Studio restarts, as checked with a fake script.
function spawnHidden(command:string,args:string[],cwd:string):Child{
 try{
  const child=Bun.spawn([command,...args],{cwd,stdin:'ignore',stdout:'ignore',stderr:'ignore',windowsHide:true});
  return {exited:child.exited.then(code=>code,()=>null),kill:()=>{try{child.kill();}catch{}}};
 }catch{return {exited:Promise.resolve(null),kill(){}};}
}

export function createOpenMuLauncher(options:LauncherOptions){
 const timing={...defaultTiming,...options.timing};
 const now=options.now??Date.now;
 const sleep=options.sleep??((ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms)));
 const probe=options.probe??probeOpenMu;
 const portInUse=options.portInUse??(port=>tcpPortInUse(port));
 const spawn=options.spawn??spawnHidden;
 const fileCheck=options.fileCheck??isPlainFile;
 const overview=options.overview??((request:Request)=>readStudioOverview(request,options.port));
 const platform=options.platform??process.platform;
 const powerShell=powerShellPath(options.config);
 const settings=launcherSettings(options.config,platform);
 const reviews=new Map<string,Review>();
 // One cached overview per OpenMU cookie: reads at most once a minute, after an error once every 5 minutes.
 const overviews=new Map<string,{at:number;value:OverviewRead}>();
 let phase:LauncherPhase='idle',childAlive=false,cooldownUntil=0,last:LastRun|null=null,running:Promise<void>|null=null,lastChild:Child|null=null;

 const busy=()=>phase!=='idle'||childAlive;
 const fail=(error:string,status:number)=>json({error},status);
 const cookieKey=(request:Request)=>{try{return createHash('sha256').update(adminCookie(request.headers.get('cookie'))).digest('hex');}catch{return '';}};

 async function readOverview(request:Request):Promise<OverviewRead>{
  try{
   return await Promise.race([overview(request),sleep(timing.overviewMs).then(():OverviewRead=>({status:'error'}))]);
  }catch{return {status:'error'};}
 }

 async function cachedOverview(request:Request,refresh:boolean):Promise<OverviewRead>{
  const key=cookieKey(request);
  if(!key)return {status:'signin'};
  const cached=overviews.get(key),age=cached?now()-cached.at:Infinity;
  const fresh=cached&&(refresh?age<timing.overviewRefreshMs:age<(cached.value.status==='ok'?timing.overviewOkMs:timing.overviewErrorMs));
  if(fresh)return cached!.value;
  const value=await readOverview(request);
  for(const [k,entry] of overviews)if(now()-entry.at>timing.overviewErrorMs)overviews.delete(k);
  overviews.set(key,{at:now(),value});
  return value;
 }

 /** Ports that already accept connections: the OpenMU admin port and the configured game ports. */
 async function busyPorts(){
  const result:number[]=[];
  for(const port of [options.port,...settings.ports])if(await portInUse(port))result.push(port);
  return result;
 }

 /** Runs one configured script hidden; its output is never read. */
 async function runScript(script:string){
  if(!(await fileCheck(script)))throw new Error('missing');
  const child=isWindows(platform)
   ?spawn(powerShell,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script],win32.dirname(script))
   :spawn('/bin/sh',[script],posix.dirname(script));
  childAlive=true;lastChild=child;
  child.exited.finally(()=>{childAlive=false;});
  return child;
 }

 async function stopChild(child:Child){
  child.kill();
  await Promise.race([child.exited,sleep(5_000)]);
 }

 async function waitFor(target:boolean,deadline:number){
  while(now()<deadline){
   if(await probe(options.port)===target)return true;
   await sleep(timing.pollMs);
  }
  return await probe(options.port)===target;
 }

 async function startFlow(waitForPorts=false):Promise<{outcome:LauncherOutcome,exitCode:number|null}>{
  // After a stop the sockets may take a moment to close; a plain start was already checked.
  const portDeadline=now()+(waitForPorts?timing.portWaitMs:0);
  while((await busyPorts()).length){
   if(now()>=portDeadline)return {outcome:'ports_busy',exitCode:null};
   await sleep(timing.pollMs);
  }
  const deadline=now()+timing.startTimeoutMs;
  const child=await runScript(settings.start!);
  let exitCode:number|null|undefined;
  child.exited.then(code=>{exitCode=code;});
  while(now()<deadline){
   if(await probe(options.port))return {outcome:'started',exitCode:exitCode??null};
   // The script ended and OpenMU still does not answer: report it instead of waiting the full timeout.
   if(exitCode!==undefined&&exitCode!==0)return {outcome:'failed',exitCode};
   await sleep(timing.pollMs);
  }
  if(await probe(options.port))return {outcome:'started',exitCode:exitCode??null};
  if(exitCode===undefined)await stopChild(child);
  return {outcome:'timeout',exitCode:exitCode??null};
 }

 async function stopFlow():Promise<{outcome:LauncherOutcome,exitCode:number|null}>{
  const deadline=now()+timing.stopTimeoutMs;
  const child=await runScript(settings.stop!);
  const exitCode=await Promise.race([child.exited,sleep(timing.stopTimeoutMs).then(()=>undefined)]);
  if(exitCode===undefined){await stopChild(child);return {outcome:await probe(options.port)?'timeout':'stopped',exitCode:null};}
  const down=await waitFor(false,deadline);
  return {outcome:down?'stopped':exitCode!==0?'failed':'still_running',exitCode};
 }

 function begin(action:LauncherAction,user:string){
  phase=action==='start'?'starting':action==='stop'?'stopping':'restarting';
  last={action,user,startedAt:new Date(now()).toISOString(),finishedAt:null,outcome:null,exitCode:null};
  const run=last;
  const title={start:'Encender OpenMU',stop:'Apagar OpenMU',restart:'Reiniciar OpenMU'}[action];
  overviews.clear();
  running=(async()=>{
   let result:{outcome:LauncherOutcome,exitCode:number|null};
   try{
    if(action==='start')result=await startFlow();
    else if(action==='stop')result=await stopFlow();
    else{
     const stopped=await stopFlow();
     if(stopped.outcome!=='stopped')result=stopped;
     else{const started=await startFlow(true);result=started.outcome==='started'?{outcome:'restarted',exitCode:started.exitCode}:started;}
    }
   }catch{result={outcome:'failed',exitCode:null};}
   run.outcome=result.outcome;run.exitCode=result.exitCode;run.finishedAt=new Date(now()).toISOString();
   cooldownUntil=now()+timing.cooldownMs;phase='idle';overviews.clear();
   try{await options.log?.({scope:'server',title,user,action,status:result.outcome,exitCode:result.exitCode,startedAt:run.startedAt});}catch{}
  })().finally(()=>{running=null;});
 }

 async function status(request?:Request,refresh=false){
  const reachable=await probe(options.port);
  const read:OverviewRead|null=reachable&&phase==='idle'&&request?await cachedOverview(request,refresh):null;
  const servers=read?.status==='ok'?read.rows:null;
  return {configured:{start:!!settings.start,stop:!!settings.stop},problems:settings.problems,reachable,phase,busy:busy(),
   cooldownUntil:cooldownUntil>now()?new Date(cooldownUntil).toISOString():null,last,servers,serversStatus:read?read.status:reachable?'pending':'down',
   online:onlinePlayers(servers),port:options.port,timeoutSeconds:{start:Math.round(timing.startTimeoutMs/1000),stop:Math.round(timing.stopTimeoutMs/1000)}};
 }

 function refuseCommon(ctx:HandlerContext){
  if(ctx.preview)return fail('Esta versión de prueba no enciende ni apaga OpenMU.',403);
  if(busy())return fail('Ya hay un encendido o apagado de OpenMU en curso. Espera a que termine.',409);
  if(cooldownUntil>now())return fail(`Espera ${Math.ceil((cooldownUntil-now())/1000)} s antes de volver a intentarlo.`,429);
  return null;
 }

 /** Stop and restart need the signed-in OpenMU Administrator and a fresh, complete player count of 0. */
 async function verifiedIdleServers(request:Request){
  const read=await readOverview(request);
  if(read.status==='signin')return fail('Conecta tu sesión Administrator de OpenMU para apagar o reiniciar.',428);
  if(read.status!=='ok')return fail('Studio no pudo leer cuántos jugadores hay conectados. No se apaga OpenMU sin esa comprobación.',503);
  const online=onlinePlayers(read.rows);
  if(online===null)return fail('OpenMU no informó las conexiones de todos los canales. No se apaga OpenMU sin esa comprobación.',503);
  if(online>0)return fail(`Hay ${online} jugador(es) conectado(s). Pídeles que salgan o detén su canal desde Operación antes de apagar OpenMU.`,409);
  return 0;
 }

 async function handle(request:Request,url:URL,ctx:HandlerContext):Promise<Response|null>{
  if(!url.pathname.startsWith('/api/openmu-launcher/'))return null;
  if(!loopback.includes(url.hostname))return fail('Solo disponible desde este equipo.',403);
  const path=url.pathname.slice('/api/openmu-launcher/'.length);
  if(path==='status'&&request.method==='GET'){
   const refresh=url.search==='?servers=refresh';
   if(url.search&&!refresh)return fail('La consulta no admite filtros.',400);
   return json(await status(request,refresh));
  }
  if(request.method!=='POST'||!['start','review','stop','restart'].includes(path))return fail('Ruta no disponible.',404);
  if(url.search)return fail('La acción no admite parámetros.',400);
  const body=await request.json().catch(()=>undefined) as any;
  if(path==='start'){
   if(!exactKeys(body,[]))return fail('Esta acción no admite datos del navegador.',400);
   if(!settings.start)return fail('Configura openMuStart.script en state/local.json para encender OpenMU desde Studio.',409);
   const refused=refuseCommon(ctx);if(refused)return refused;
   if(!(await fileCheck(settings.start)))return fail('El script configurado en openMuStart.script no existe o no es un archivo normal.',409);
   if(await probe(options.port))return fail('OpenMU ya responde. Usa Reiniciar si quieres volver a iniciarlo.',409);
   const ports=await busyPorts();
   if(ports.length)return fail(`Algo ya usa el puerto ${ports.join(', ')}. Puede que OpenMU siga en marcha sin responder: revísalo (Administrador de tareas, o ps en Linux) antes de encender otro.`,409);
   if(busy())return fail('Ya hay un encendido o apagado de OpenMU en curso. Espera a que termine.',409);
   begin('start',ctx.user);
   return json({ok:true,phase},202);
  }
  if(path==='review'){
   if(!exactKeys(body,['action'])||!['stop','restart'].includes(body.action))return fail('Elige apagar o reiniciar.',400);
   if(!settings.stop||(body.action==='restart'&&!settings.start))return fail(body.action==='restart'?'Reiniciar necesita openMuStart.script y openMuStop.script en state/local.json.':'Configura openMuStop.script en state/local.json para apagar OpenMU desde Studio.',409);
   const refused=refuseCommon(ctx);if(refused)return refused;
   if(!(await probe(options.port)))return fail('OpenMU no responde: no hay nada que apagar.',409);
   const checked=await verifiedIdleServers(request);if(checked instanceof Response)return checked;
   for(const [token,review] of reviews)if(review.expires<=now()||review.session===ctx.session)reviews.delete(token);
   const token=randomBytes(24).toString('hex'),expires=now()+timing.reviewMs;
   reviews.set(token,{action:body.action,session:ctx.session,cookieKey:cookieKey(request),expires,online:checked});
   return json({action:body.action,token,expiresAt:new Date(expires).toISOString(),online:checked});
  }
  // stop / restart: apply a reviewed action exactly once, by the same Studio session and OpenMU Administrator.
  if(!exactKeys(body,['token'])||typeof body.token!=='string'||!reviewPattern.test(body.token))return fail('Revisa la acción antes de confirmarla.',400);
  const review=reviews.get(body.token);
  reviews.delete(body.token);
  if(!review||review.session!==ctx.session||review.cookieKey!==cookieKey(request)||review.action!==path||review.expires<=now())return fail('La revisión venció o no corresponde. Revisa de nuevo.',409);
  const refused=refuseCommon(ctx);if(refused)return refused;
  if(!(await fileCheck(settings.stop!))||(path==='restart'&&!(await fileCheck(settings.start!))))return fail('Un script configurado no existe o no es un archivo normal.',409);
  try{await options.assertIdle?.();}catch(error:any){return fail(String(error?.message??'Hay una operación de Studio pendiente. Resuélvela antes de apagar OpenMU.').slice(0,300),409);}
  const checked=await verifiedIdleServers(request);if(checked instanceof Response)return checked;
  if(busy())return fail('Ya hay un encendido o apagado de OpenMU en curso. Espera a que termine.',409);
  begin(path as LauncherAction,ctx.user);
  return json({ok:true,phase},202);
 }

 /** Resolves when the current run ends and its script has exited (at most 10 s after the run). */
 async function settled(){
  await running;
  if(lastChild)await Promise.race([lastChild.exited,sleep(10_000)]);
 }

 return {handle,status,settled};
}
