import {describe,expect,test} from 'bun:test';
import {backupKinds,createBackupExporter,exportFileName,upstreamPath,upstreamProblem} from './studio-backup-export';
import {WorldAccessError} from './world-bridge';
import {backupPanelModel,exportFailure,exportKind} from './public/studio/backup-model.js';

const cookie='OpenMU.AdminPanel.Auth=abc123';
const ctx={session:'s1',user:'owner'};
const req=(path:string,init:RequestInit={},withCookie=true)=>new Request('http://127.0.0.1:8091'+path,{...init,headers:{host:'127.0.0.1:8091',...(withCookie?{cookie}:{}),...(init.headers??{})}});
const start=(exporter:any,kind:any,withCookie=true,c=ctx)=>exporter.handle(req('/api/backup-export/start',{method:'POST',body:JSON.stringify({kind})},withCookie),new URL('http://127.0.0.1:8091/api/backup-export/start'),c);
function setup(over:any={}){
 const calls:any[]=[],logs:any[]=[];
 const exporter=createBackupExporter({port:8090,readAccess:async()=>({role:'Administrator'}),log:async e=>{logs.push(e);},
  fetcher:(async(url:any,init:any)=>{calls.push({url:String(url),cookie:init.headers.Cookie});return new Response('zipbytes',{status:200,headers:{'content-length':'8'}});}) as any,...over});
 return {exporter,calls,logs};
}
const download=(exporter:any,url:string,c=ctx,withCookie=true)=>exporter.handle(req(url,{},withCookie),new URL('http://127.0.0.1:8091'+url),c);

describe('backup export',()=>{
 test('names files openmu-backup-YYYYMMDD-HHMMSS.zip',()=>{
  const d=new Date(2026,11,8,9,5,7);
  expect(exportFileName('accounts',d)).toBe('openmu-backup-20261208-090507.zip');
  expect(exportFileName('no-accounts',d)).toBe('openmu-backup-noaccounts-20261208-090507.zip');
  expect(exportFileName('snapshot',d)).toBe('openmu-snapshot-20261208-090507.zip');
  expect(upstreamPath('accounts')).toBe('/admin/backup?includeAccounts=true');
  expect(upstreamPath('no-accounts')).toBe('/admin/backup?includeAccounts=false');
  expect(upstreamPath('snapshot')).toBe('/admin/backup/snapshot');
 });
 test('requires the OpenMU admin cookie and a known kind',async()=>{
  const {exporter}=setup();
  expect((await start(exporter,'accounts',false)).status).toBe(428);
  expect((await start(exporter,'dump')).status).toBe(400);
  const other=await exporter.handle(req('/api/other'),new URL('http://127.0.0.1:8091/api/other'),ctx);
  expect(other).toBeNull();
 });
 test('rejects non-administrators, expired OpenMU sign-in and OpenMU down',async()=>{
  expect((await start(setup({readAccess:async()=>({role:'Moderator'})}).exporter,'accounts')).status).toBe(403);
  expect((await start(setup({readAccess:async()=>{throw new WorldAccessError('x',428);}}).exporter,'accounts')).status).toBe(428);
  const down=await start(setup({readAccess:async()=>{throw new Error('ECONNREFUSED');}}).exporter,'accounts');
  expect(down.status).toBe(503);expect((await down.json()).errorEn).toContain('not responding');
 });
 test('streams the file once with the admin cookie, filename and a log without secrets',async()=>{
  const {exporter,calls,logs}=setup();
  const {url}=await (await start(exporter,'no-accounts')).json();
  // Issuing the link is logged at once, without the token itself.
  expect(logs).toEqual([{scope:'backup',title:'Exportar copia',user:'owner',kind:'no-accounts',status:'link_issued',expiresInSeconds:60}]);
  expect(JSON.stringify(logs)).not.toContain(new URL(url,'http://127.0.0.1').searchParams.get('token')!);
  const response=await download(exporter,url);
  expect(response.status).toBe(200);
  expect(response.headers.get('content-disposition')).toMatch(/^attachment; filename="openmu-backup-noaccounts-\d{8}-\d{6}\.zip"$/);
  expect(await response.text()).toBe('zipbytes');
  await Bun.sleep(5);
  expect(calls[0]).toEqual({url:'http://127.0.0.1:8090/admin/backup?includeAccounts=false',cookie});
  expect(logs.at(-1)).toMatchObject({scope:'backup',user:'owner',kind:'no-accounts',status:'exported',bytes:8});
  expect(JSON.stringify(logs)).not.toContain('abc123');
  expect((await download(exporter,url)).status).toBe(409);
 });
 test('a link belongs to its session and cookie',async()=>{
  const {exporter}=setup();
  const {url}=await (await start(exporter,'snapshot')).json();
  expect((await download(exporter,url,{session:'other',user:'x'})).status).toBe(409);
  const second=await (await start(exporter,'snapshot')).json();
  expect((await download(exporter,second.url,ctx,false)).status).toBe(409);
 });
 test('maps OpenMU answers',async()=>{
  const status=async(code:number,kind:any='accounts')=>{
   const {exporter,logs}=setup({fetcher:(async()=>new Response('no',{status:code}))as any});
   const {url}=await (await start(exporter,kind)).json();
   const response=await download(exporter,url);return {response,logs};
  };
  expect((await status(401)).response.status).toBe(428);
  expect((await status(302)).response.status).toBe(428);
  expect((await status(403)).response.status).toBe(403);
  expect((await status(404,'snapshot')).response.status).toBe(409);
  const failed=await status(500);expect(failed.response.status).toBe(502);expect(failed.logs.at(-1).status).toBe('refused');
  expect(upstreamProblem(200)).toBeNull();
  const down=setup({fetcher:(async()=>{throw new Error('down');})as any});
  const {url}=await (await start(down.exporter,'accounts')).json();
  expect((await download(down.exporter,url)).status).toBe(503);
 });
 test('enforces the size cap while streaming and when declared',async()=>{
  const declared=setup({maxBytes:4});
  const a=await (await start(declared.exporter,'accounts')).json();
  expect((await download(declared.exporter,a.url)).status).toBe(413);
  const chunked=setup({maxBytes:4,fetcher:(async()=>new Response('0123456789'))as any});
  const b=await (await start(chunked.exporter,'accounts')).json();
  const response=await download(chunked.exporter,b.url);
  await expect(response.text()).rejects.toBeDefined();
  await Bun.sleep(5);
  expect(chunked.logs.at(-1).status).toBe('interrupted');
 });
 test('refuses preview and foreign hosts',async()=>{
  const {exporter}=setup();
  expect((await start(exporter,'accounts',true,{...ctx,preview:true} as any)).status).toBe(403);
  const r=await exporter.handle(new Request('http://evil.test/api/backup-export/start',{method:'POST'}),new URL('http://evil.test/api/backup-export/start'),ctx);
  expect(r!.status).toBe(403);
 });
});

describe('backup panel model',()=>{
 test('lists the three exports',()=>{
  expect(backupKinds).toEqual(['accounts','no-accounts','snapshot']);
  expect(exportKind('snapshot')?.en).toBe('Export snapshot');
  expect(exportKind('x')).toBeNull();
 });
 test('is honest about sources and the recovery drill',()=>{
  const none=backupPanelModel({backups:[],recoveryDrill:{available:false}});
  expect(none.drillAvailable).toBe(false);
  expect(none.sourceEs).toContain('OpenMU');expect(none.sourceEn).toContain('No local .dump files');
  expect(none.drillEn).toContain('runtime/postgresql');
  const some=backupPanelModel({backups:[{name:'a'}],recoveryDrill:{available:true}});
  expect(some.drillAvailable).toBe(true);expect(some.sourceEn).toContain('also listed');
  expect(backupPanelModel(null).drillAvailable).toBe(false);
 });
 test('picks the language of the failure text',()=>{
  expect(exportFailure(503,{error:'es',errorEn:'en'},'en')).toBe('en');
  expect(exportFailure(503,{error:'es'},'en')).toBe('es');
  expect(exportFailure(403,null,'es')).toContain('Administrator');
 });
});
