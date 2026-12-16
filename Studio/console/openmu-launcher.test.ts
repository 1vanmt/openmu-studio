import {describe,expect,test} from 'bun:test';
import {existsSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createOpenMuLauncher,launcherSettings,scriptExtension,onlinePlayers,powerShellPath,readStudioOverview,scriptPathProblem,serverRows,tcpPortInUse,WINDOWS_POWERSHELL} from './openmu-launcher';

const START='C:\\qa\\start-openmu.ps1',STOP='C:\\qa\\stop-openmu.ps1';
const ADMIN='OpenMU.AdminPanel.Auth=abc123';
const url=(path:string,host='127.0.0.1:8091')=>new URL('http://'+host+'/api/openmu-launcher/'+path);
const post=(path:string,body:unknown,{host,cookie=ADMIN}:{host?:string,cookie?:string}={})=>[new Request(url(path,host),{method:'POST',headers:{'Content-Type':'application/json',Host:host??'127.0.0.1:8091',...(cookie?{Cookie:cookie}:{})},body:JSON.stringify(body)}),url(path,host)] as const;
const get=(path:string,cookie=ADMIN)=>[new Request(url(path),{headers:{Host:'127.0.0.1:8091',...(cookie?{Cookie:cookie}:{})}}),url(path)] as const;
const ctx={session:'a'.repeat(64),user:'studio-local'};
const rows=(connections:number|null=0)=>serverRows({servers:[{id:0,description:'Connect Server',type:'ConnectServer',state:'Started',currentConnections:3,maximumConnections:100},
 {id:1,description:'Server 0',type:'GameServer',state:'Started',currentConnections:connections,maximumConnections:200}]})!;

function fake({up=false,exitCode=0,exitAfter=0,comesUp=true,config={openMuStart:{script:START},openMuStop:{script:STOP}} as any,connections=0 as number|null,overviewStatus='ok' as 'ok'|'signin'|'error',busyPorts=[] as number[]}={}){
 let clock=0,reachable=up,overviewCalls=0;const spawned:string[][]=[],logs:any[]=[];
 const launcher=createOpenMuLauncher({config,port:8090,platform:'win32',now:()=>clock,sleep:async ms=>{await new Promise(resolve=>setTimeout(resolve,0));clock+=ms;},
  probe:async()=>reachable,portInUse:async port=>busyPorts.includes(port),fileCheck:async path=>path===START||path===STOP,
  overview:async request=>{overviewCalls++;if(!request.headers.get('cookie'))return {status:'signin'};return overviewStatus==='ok'?{status:'ok',rows:rows(connections)}:{status:overviewStatus};},
  log:async entry=>{logs.push(entry);},
  spawn:(command,args)=>{
   spawned.push([command,...args]);const script=args.at(-1);
   if(script===START&&comesUp)setTimeout(()=>{reachable=true;},0);
   if(script===STOP)reachable=false;
   return {exited:new Promise(resolve=>{if(exitAfter>=0)setTimeout(()=>resolve(exitCode),exitAfter);}),kill(){}};
  }});
 return {launcher,spawned,logs,calls:()=>overviewCalls,advance:(ms:number)=>{clock+=ms;}};
}

describe('configuration',()=>{
 test('accepts only absolute local .ps1 paths',()=>{
  expect(scriptPathProblem('C:\\src\\openmu-qa-local\\start-openmu-qa.ps1','.ps1','win32')).toBeNull();
  expect(scriptPathProblem('C:/src/start.ps1','.ps1','win32')).toBeNull();
  for(const bad of ['start.ps1','..\\start.ps1','\\\\server\\share\\start.ps1','C:\\a\\..\\start.ps1','C:\\a\\start.bat','C:\\a\\start.ps1 -Foo','C:\\a\\$x.ps1','',null,42])
   expect(scriptPathProblem(bad,'.ps1','win32')).not.toBeNull();
 });
 test('accepts only absolute .sh paths on Linux and macOS',()=>{
  expect(scriptExtension('linux')).toBe('.sh');expect(scriptExtension('darwin')).toBe('.sh');expect(scriptExtension('win32')).toBe('.ps1');
  expect(scriptPathProblem('/opt/openmu/start-openmu.sh','.sh','linux')).toBeNull();
  for(const bad of ['start-openmu.sh','./start.sh','/opt/../start.sh','/opt//start.sh','/opt/start.ps1','C:\\a\\start.sh','/opt/a\\b.sh','/opt/start.sh -x','/opt/$x.sh','/opt/a;b.sh','',null])
   expect(scriptPathProblem(bad,'.sh','linux')).not.toBeNull();
  const linux=launcherSettings({openMuStart:{script:'/opt/openmu/start.sh'},openMuStop:{script:'C:\\qa\\stop.ps1'}},'linux');
  expect(linux.start).toBe('/opt/openmu/start.sh');expect(linux.stop).toBeNull();expect(linux.problems.length).toBe(1);
 });
 test('reads optional fields, ports and reports bad ones',()=>{
  expect(launcherSettings({},'win32')).toEqual({start:null,stop:null,ports:[44405,45901],problems:[]});
  expect(launcherSettings({openMuStart:{script:START,ports:[44405,45901,45902]}},'win32').ports).toEqual([44405,45901,45902]);
  expect(launcherSettings({openMuStart:{script:START,ports:[0]}},'win32').problems.length).toBe(1);
  const bad=launcherSettings({openMuStart:{script:'start.ps1'},openMuStop:{script:STOP,args:'-x'}},'win32');
  expect(bad.start).toBeNull();expect(bad.stop).toBeNull();expect(bad.problems.length).toBe(2);
 });
 test('uses config.PowerShell only when it is an absolute powershell.exe or pwsh.exe',()=>{
  expect(powerShellPath({PowerShell:'C:/Program Files/PowerShell/7/pwsh.exe'})).toBe('C:\\Program Files\\PowerShell\\7\\pwsh.exe');
  for(const bad of [undefined,'pwsh.exe','C:\\tools\\evil.exe','C:\\x\\pwsh.exe -Command x'])expect(powerShellPath({PowerShell:bad})).toBe(WINDOWS_POWERSHELL);
 });
 test('shapes the server overview and counts players on game channels only',()=>{
  expect(rows(4).map(r=>r.type)).toEqual(['ConnectServer','GameServer']);
  expect(onlinePlayers(rows(4))).toBe(4);
  expect(onlinePlayers(rows(null))).toBeNull();
  expect(serverRows({nothing:true})).toBeNull();
 });
 test('reads the overview with the OpenMU cookie only',async()=>{
  const seen:any[]=[];
  const fetcher=(async (target:string,init:any)=>{seen.push([target,init.headers.Cookie]);return Response.json({servers:[{id:0,description:'CS',type:'ConnectServer',state:'Started',currentConnections:0,maximumConnections:5}]});}) as any;
  const request=(cookie?:string)=>new Request('http://127.0.0.1:8091/x',{headers:{Host:'127.0.0.1:8091',...(cookie?{Cookie:cookie}:{})}});
  expect(await readStudioOverview(request(),8090,fetcher)).toEqual({status:'signin'});
  expect(seen.length).toBe(0);
  const read=await readStudioOverview(request('mu_console='+'f'.repeat(64)+'; '+ADMIN),8090,fetcher);
  expect(read.status).toBe('ok');
  expect(seen).toEqual([['http://127.0.0.1:8090/api/studio-servers/overview',ADMIN]]);
  expect((await readStudioOverview(request(ADMIN),8090,(async()=>new Response('',{status:302})) as any)).status).toBe('signin');
 });
 test('detects a listening TCP port',async()=>{
  const server=createServer();await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=(server.address() as any).port;
  try{expect(await tcpPortInUse(port)).toBe(true);}finally{await new Promise(resolve=>server.close(resolve));}
  expect(await tcpPortInUse(port)).toBe(false);
 });
});

describe('status',()=>{
 test('caches the overview and backs off after an error instead of retrying every poll',async()=>{
  const {launcher,calls,advance}=fake({up:true,overviewStatus:'error'});
  expect((await launcher.handle(...get('status'),ctx))!.status).toBe(200);
  await launcher.handle(...get('status'),ctx);advance(60_000);await launcher.handle(...get('status'),ctx);
  expect(calls()).toBe(1);
  advance(300_000);await launcher.handle(...get('status'),ctx);
  expect(calls()).toBe(2);
  advance(10_000);await launcher.handle(...get('status?servers=refresh'),ctx);
  expect(calls()).toBe(3);
 });
 test('reports signin without calling OpenMU when there is no OpenMU cookie',async()=>{
  const {launcher,calls}=fake({up:true});
  const body:any=await (await launcher.handle(...get('status',''),ctx))!.json();
  expect(body.serversStatus).toBe('signin');expect(body.servers).toBeNull();expect(calls()).toBe(0);
 });
});

describe('start',()=>{
 test('runs the configured script once, polls until OpenMU answers and records who started it',async()=>{
  const {launcher,spawned,logs}=fake();
  const response=await launcher.handle(...post('start',{}),ctx);
  expect(response!.status).toBe(202);
  expect((await launcher.handle(...post('start',{}),ctx))!.status).toBe(409);
  await launcher.settled();
  expect(spawned).toEqual([[WINDOWS_POWERSHELL,'-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',START]]);
  const status:any=await (await launcher.handle(...get('status'),ctx))!.json();
  expect(status.reachable).toBe(true);expect(status.phase).toBe('idle');expect(status.last.outcome).toBe('started');expect(status.last.user).toBe('studio-local');
  expect(status.servers[0].type).toBe('ConnectServer');
  expect(logs).toEqual([expect.objectContaining({scope:'server',title:'Encender OpenMU',user:'studio-local',status:'started'})]);
  expect(JSON.stringify(status)).not.toContain('start-openmu');
 });
 test('refuses browser data, missing config, a running OpenMU, busy game ports, preview and other hosts',async()=>{
  expect((await fake().launcher.handle(...post('start',{script:'C:\\evil.ps1'}),ctx))!.status).toBe(400);
  expect((await fake({config:{}}).launcher.handle(...post('start',{}),ctx))!.status).toBe(409);
  expect((await fake({up:true}).launcher.handle(...post('start',{}),ctx))!.status).toBe(409);
  const ports=fake({busyPorts:[45901]});
  const refused=await ports.launcher.handle(...post('start',{}),ctx);
  expect(refused!.status).toBe(409);expect((await refused!.json() as any).error).toContain('45901');expect(ports.spawned.length).toBe(0);
  expect((await fake().launcher.handle(...post('start',{}),{...ctx,preview:true}))!.status).toBe(403);
  expect((await fake().launcher.handle(...post('start',{},{host:'studio.example:8091'}),ctx))!.status).toBe(403);
  expect(await fake().launcher.handle(new Request('http://127.0.0.1:8091/api/other'),new URL('http://127.0.0.1:8091/api/other'),ctx)).toBeNull();
 });
 test('reports a failing script and applies a cooldown',async()=>{
  const {launcher}=fake({exitCode:1,comesUp:false});
  await launcher.handle(...post('start',{}),ctx);await launcher.settled();
  expect(((await launcher.status()) as any).last.outcome).toBe('failed');
  expect((await launcher.handle(...post('start',{}),ctx))!.status).toBe(429);
 });
 test('gives up with a timeout when OpenMU never answers',async()=>{
  const {launcher}=fake({comesUp:false,exitAfter:-1});
  await launcher.handle(...post('start',{}),ctx);await launcher.settled();
  expect(((await launcher.status()) as any).last.outcome).toBe('timeout');
 });
});

describe('stop and restart',()=>{
 test('need the OpenMU Administrator, a one-use review bound to session and cookie, and no players online',async()=>{
  const {launcher,spawned}=fake({up:true});
  expect((await launcher.handle(...post('review',{action:'stop'},{cookie:''}),ctx))!.status).toBe(428);
  expect((await launcher.handle(...post('stop',{token:'b'.repeat(48)}),ctx))!.status).toBe(409);
  const review:any=await (await launcher.handle(...post('review',{action:'stop'}),ctx))!.json();
  expect(review.online).toBe(0);
  expect((await launcher.handle(...post('stop',{token:review.token}),{...ctx,session:'c'.repeat(64)}))!.status).toBe(409);
  const second:any=await (await launcher.handle(...post('review',{action:'stop'}),ctx))!.json();
  expect((await launcher.handle(...post('stop',{token:second.token},{cookie:'OpenMU.AdminPanel.Auth=other'}),ctx))!.status).toBe(409);
  const third:any=await (await launcher.handle(...post('review',{action:'stop'}),ctx))!.json();
  expect((await launcher.handle(...post('restart',{token:third.token}),ctx))!.status).toBe(409);
  const fourth:any=await (await launcher.handle(...post('review',{action:'stop'}),ctx))!.json();
  expect((await launcher.handle(...post('stop',{token:fourth.token}),ctx))!.status).toBe(202);
  await launcher.settled();
  expect(spawned.map(row=>row.at(-1))).toEqual([STOP]);
  expect(((await launcher.status()) as any).last.outcome).toBe('stopped');
 });
 test('refuse with players online, an unreadable count or a missing start script for restart',async()=>{
  expect((await fake({up:true,connections:2}).launcher.handle(...post('review',{action:'stop'}),ctx))!.status).toBe(409);
  expect((await fake({up:true,connections:null}).launcher.handle(...post('review',{action:'stop'}),ctx))!.status).toBe(503);
  expect((await fake({up:true,overviewStatus:'error'}).launcher.handle(...post('review',{action:'stop'}),ctx))!.status).toBe(503);
  expect((await fake({up:true,config:{openMuStop:{script:STOP}}}).launcher.handle(...post('review',{action:'restart'}),ctx))!.status).toBe(409);
 });
 test('restart runs stop then start',async()=>{
  const {launcher,spawned,logs}=fake({up:true});
  const review:any=await (await launcher.handle(...post('review',{action:'restart'}),ctx))!.json();
  expect((await launcher.handle(...post('restart',{token:review.token}),ctx))!.status).toBe(202);
  await launcher.settled();
  expect(spawned.map(row=>row.at(-1))).toEqual([STOP,START]);
  expect(logs[0]).toEqual(expect.objectContaining({title:'Reiniciar OpenMU',status:'restarted'}));
 });
 test('restart does not start while a game port stays busy',async()=>{
  const {launcher,spawned}=fake({up:true,busyPorts:[44405]});
  const review:any=await (await launcher.handle(...post('review',{action:'restart'}),ctx))!.json();
  await launcher.handle(...post('restart',{token:review.token}),ctx);await launcher.settled();
  expect(spawned.map(row=>row.at(-1))).toEqual([STOP]);
  expect(((await launcher.status()) as any).last.outcome).toBe('ports_busy');
 });
});

// Real Windows PowerShell (or /bin/sh on Linux and macOS) with throwaway scripts; a cold start can be slow, so the limits are generous
// and cleanup waits for the child and never fails the test.
function tempFolder(){return mkdtempSync(join(tmpdir(),'openmu-launcher-'));}
function cleanup(folder:string){try{rmSync(folder,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch{}}
const freePorts=async()=>false;

const windows=process.platform==='win32',ext=windows?'.ps1':'.sh';
describe('real launcher shell with a fake script',()=>{
 test('starts a temporary script and sees its result',async()=>{
  const folder=tempFolder();
  try{
   const marker=join(folder,'started.txt'),script=join(folder,'fake-start'+ext);
   writeFileSync(script,windows?`Set-Content -LiteralPath '${marker}' -Value 'ok'\r\nexit 0\r\n`:`echo ok > '${marker}'\nexit 0\n`);
   const launcher=createOpenMuLauncher({config:{openMuStart:{script}},port:1,portInUse:freePorts,probe:async()=>existsSync(marker),timing:{pollMs:200,startTimeoutMs:90_000}});
   expect((await launcher.handle(...post('start',{}),ctx))!.status).toBe(202);
   await launcher.settled();
   expect(((await launcher.status()) as any).last.outcome).toBe('started');
  }finally{cleanup(folder);}
 },120_000);
 test('reports a temporary script that fails without waiting for the timeout',async()=>{
  const folder=tempFolder();
  try{
   const script=join(folder,'fake-fail'+ext);
   writeFileSync(script,windows?'exit 3\r\n':'exit 3\n');
   const launcher=createOpenMuLauncher({config:{openMuStart:{script}},port:1,portInUse:freePorts,probe:async()=>false,timing:{pollMs:200,startTimeoutMs:90_000}});
   expect((await launcher.handle(...post('start',{}),ctx))!.status).toBe(202);
   await launcher.settled();
   const last=((await launcher.status()) as any).last;
   expect(last.outcome).toBe('failed');expect(last.exitCode).toBe(3);
  }finally{cleanup(folder);}
 },120_000);
});
