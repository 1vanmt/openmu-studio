import {describe,expect,test} from 'bun:test';
import {handleStudioLogs,projectTail} from './studio-logs';
import {followDelay,logsAsText,logsFileName,redactLogText,utf8Length,LOG_EXPORT_LIMIT,LOG_REDACTED_LINE} from './public/studio/logs-export.js';
import {createLogsState,renderLogs,viewDescription} from './public/studio/logs-model.js';
import {mountLogs} from './public/studio/logs-app.js';

const ctx={json:(value:any,status=200)=>Response.json(value,{status})};
const entry=(text:string,at='2026-12-08T10:00:00Z',level='error')=>({file:'GameServer.log',timestamp:at,level,text});

describe('Studio redacts log text again',()=>{
 test('credential-like lines and connection strings are replaced whole, addresses hidden',()=>{
  expect(redactLogText('Host=db;Port=5432;Database=openmu;Username=postgres')).toBe(LOG_REDACTED_LINE);
  expect(redactLogText('Server=x;User Id=sa;Pwd=hunter2')).toBe(LOG_REDACTED_LINE);
  expect(redactLogText('key omu_abcdefghijklmnop')).toBe(LOG_REDACTED_LINE);
  expect(redactLogText('Authorization: Bearer abc')).toBe(LOG_REDACTED_LINE);
  expect(redactLogText('player connected from 192.168.1.20:55901')).toBe('player connected from [address redacted]:55901');
  expect(redactLogText('ok line\nPassword=abc\nnext')).toBe('ok line\n'+LOG_REDACTED_LINE+'\nnext');
 });
 test('the same extra patterns as OpenMU: spaced password keys, URLs with credentials, JWTs and e-mail addresses',()=>{
  for(const line of ['connect Pwd = hunter2','retry with pass=hunter2','retry with PW =hunter2','Data Source=db; Initial Catalog=x;',
   'fetch postgres://openmu:hunter2@db:5432/openmu','callback access_token=abc123','Token: abc123','body {"refreshToken": "abc123"}','reset failed for Password','session eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.abc','-----BEGIN PRIVATE KEY-----'])
   expect(redactLogText(line)).toBe(LOG_REDACTED_LINE);
  expect(redactLogText('mail hero@example.com from 192.0.2.20:55901')).toBe('mail [email redacted] from [address redacted]:55901');
  expect(redactLogText('Hero passed gate; compass=north; https://example.com/path')).toBe('Hero passed gate; compass=north; https://example.com/path');
  // Stack frames naming CancellationToken stay readable.
  const frame='   at MUnique.OpenMU.GameServer.Foo(CancellationToken cancellationToken) in C:\\src\\Foo.cs:line 42';
  expect(redactLogText(frame)).toBe(frame);
  expect(redactLogText('System.OperationCanceledException: The operation was canceled. CancellationToken was signaled')).not.toContain('redacted');
 });
 test('tail answers pass through the same redaction before reaching the page',()=>{
  const out=projectTail({available:true,scannedFiles:['GameServer.log'],entries:[entry('connect Pwd=secret1'),entry('from 10.0.0.5')]});
  expect(out.entries.map((e:any)=>e.text)).toEqual([LOG_REDACTED_LINE,'from [address redacted]']);
 });
});

describe('export',()=>{
 test('writes oldest first with a header and redacts each entry',()=>{
  const text=logsAsText([entry('newest','2026-12-08T10:00:00Z'),entry('older\ncontinued password=x','2026-12-08T09:00:00Z','warning')],{scope:'file GameServer.log',filters:'level error',generatedAt:'2026-12-08T11:00:00Z'});
  expect(text).toContain('# Scope: file GameServer.log');
  expect(text).toContain('# Filters: level error');
  expect(text.indexOf('older')).toBeLessThan(text.indexOf('newest'));
  expect(text).toContain('    '+LOG_REDACTED_LINE);
  expect(text).not.toContain('password=x');
 });
 test('is bounded: the newest entries are kept and the omission is stated',()=>{
  const many=Array.from({length:400},(_,index)=>entry(String(index).padStart(3,'0')+'x'.repeat(4000)));
  const text=logsAsText(many);
  expect(utf8Length(text)).toBeLessThanOrEqual(LOG_EXPORT_LIMIT);
  expect(text).toContain('# Omitted:');
  expect(text).toContain('000xxx');
  expect(text).not.toContain('399xxx');
 });
 test('the bound counts UTF-8 bytes, not characters',()=>{
  // 2-byte and 4-byte characters: 300 entries of about 4 KB each fit in characters but not in bytes.
  const many=Array.from({length:300},(_,index)=>entry(String(index).padStart(3,'0')+'\u00e1'.repeat(1500)+'\u{1F600}'.repeat(200)));
  const text=logsAsText(many);
  expect(utf8Length(text)).toBe(new TextEncoder().encode(text).length);
  expect(utf8Length(text)).toBeLessThanOrEqual(LOG_EXPORT_LIMIT);
  expect(text).toContain('# Omitted:');
  expect(text).toContain('000\u00e1');
 });
 test('download names are safe',()=>{
  const now=new Date('2026-12-08T10:11:12Z');
  expect(logsFileName('GameServer.log',now)).toBe('openmu-logs-GameServer-2026-12-08-10-11-12.txt');
  expect(logsFileName('../x',now)).toBe('openmu-logs-view-2026-12-08-10-11-12.txt');
 });
 test('the view description names scope and filters',()=>{
  const state=createLogsState();
  expect(viewDescription(state)).toEqual({scope:'errors of the last 24 h, recent files',filters:'level error, last 24 h, newest 200'});
 });
});

describe('file download route',()=>{
 test('asks OpenMU for the newest 500 entries of the listed file and returns redacted plain text',async()=>{
  const urls:string[]=[];
  const fetcher=(async(url:any)=>{urls.push(String(url));return Response.json({available:true,scannedFiles:['GameServer.log'],partial:true,truncated:true,matches:900,
   entries:[entry('started'),entry('Password=abc','2026-12-08T09:00:00Z')]});}) as any;
  const request=new Request('http://127.0.0.1:8091/api/studio-logs/download?file=GameServer.log',{headers:{host:'127.0.0.1:8091',cookie:'OpenMU.AdminPanel.Auth=example'}});
  const res=await handleStudioLogs(request,new URL(request.url),ctx,fetcher);
  expect(res!.status).toBe(200);
  expect(res!.headers.get('content-type')).toContain('text/plain');
  expect(res!.headers.get('content-disposition')).toMatch(/^attachment; filename="openmu-logs-GameServer-[0-9-]+\.txt"$/);
  const text=await res!.text();
  expect(text).toContain('newest 500 of 900 entries');
  expect(text).toContain('only the last 1 MB');
  expect(text).not.toContain('Password=abc');
  expect(new URL(urls[0]).searchParams.toString()).toBe('file=GameServer.log&limit=500');
 });
 test('refuses traversal or extra parameters before contacting OpenMU',async()=>{
  let called=false;
  const fetcher=(async()=>{called=true;return new Response('{}');}) as any;
  for(const query of ['file=..%2Fa.log','file=a.log&limit=5','',"file=a.log&file=b.log"]){
   const request=new Request('http://127.0.0.1:8091/api/studio-logs/download?'+query,{headers:{host:'127.0.0.1:8091',cookie:'OpenMU.AdminPanel.Auth=example'}});
   expect((await handleStudioLogs(request,new URL(request.url),ctx,fetcher))!.status).toBe(400);
  }
  expect(called).toBe(false);
 });
 test('the page offers the file download only for a selected file, and the view download only with entries',()=>{
  const state=createLogsState();state.files=[];
  expect(renderLogs(state,{language:'en'})).not.toContain('logs-download-file');
  expect(renderLogs(state,{language:'en'})).toMatch(/id="logs-download-view"[^>]*disabled/);
  state.view='file';state.file='GameServer.log';state.result={available:true,matches:1,truncated:false,partial:false,skippedFiles:[],entries:[entry('x')]};
  const html=renderLogs(state,{language:'es'});
  expect(html).toContain('href="/api/studio-logs/download?file=GameServer.log"');
  expect(html).not.toMatch(/id="logs-download-view"[^>]*disabled/);
  expect(html).toContain('Seguir en vivo');
 });
});

describe('follow mode',()=>{
 test('backs off after failures up to a minute',()=>{
  expect([0,1,2,3,4,5,50].map(followDelay)).toEqual([5000,10000,20000,40000,60000,60000,60000]);
 });
 function setup(answers:Array<()=>Promise<any>>){
  const listeners:Record<string,Function[]>={};
  const doc:any={hidden:false,activeElement:null,addEventListener:(type:string,fn:Function)=>{(listeners[type]??=[]).push(fn);},removeEventListener(){}};
  const root:any={ownerDocument:doc,innerHTML:'',contains:()=>false,querySelector:()=>null,addEventListener:(type:string,fn:Function)=>{(listeners['root:'+type]??=[]).push(fn);},removeEventListener(){}};
  const pending:Array<{fn:Function,delay:number}>=[];
  const timers={setTimeout:(fn:Function,delay:number)=>{pending.push({fn,delay});return pending.length;},clearTimeout:(id:number)=>{if(pending[id-1])pending[id-1].fn=()=>{};}};
  let calls=0;
  // The first tail answer is the page's own initial load.
  answers.unshift(()=>Promise.resolve({available:true,entries:[],scannedFiles:[]}));
  const api=async(path:string)=>{calls++;if(path==='files')return {available:true,files:[]};const next=answers.shift();if(!next)return {available:true,entries:[],scannedFiles:[]};return next();};
  const view=mountLogs({root,api,windowObject:{location:{hostname:'127.0.0.1'}},timers:timers as any});
  return {view,doc,listeners,pending,calls:()=>calls};
 }
 const flush=()=>new Promise(resolve=>setTimeout(resolve,0));
 test('polls with the filters, replaces the bounded result, backs off and pauses while hidden',async()=>{
  const fail=()=>Promise.reject(Object.assign(new Error('down'),{status:503}));
  const ok=()=>Promise.resolve({available:true,entries:[entry('live')],scannedFiles:['GameServer.log'],matches:1});
  const {view,doc,listeners,pending,calls}=setup([ok,fail,ok]);
  await view.ready;await flush();
  view.follow(true);await flush();
  expect(view.state.result.entries[0].text).toBe('live');
  expect(pending.at(-1)!.delay).toBe(5000);
  pending.at(-1)!.fn();await flush();
  expect(view.state.followFailures).toBe(1);
  expect(pending.at(-1)!.delay).toBe(10000);
  doc.hidden=true;for(const fn of listeners.visibilitychange)fn();
  expect(view.state.followPaused).toBe(true);
  const before=calls();
  pending.at(-1)!.fn();await flush();
  expect(calls()).toBe(before);
  doc.hidden=false;for(const fn of listeners.visibilitychange)fn();await flush();
  expect(view.state.followFailures).toBe(0);
  expect(calls()).toBe(before+1);
  view.follow(false);
  const stopped=calls();
  for(const timer of pending)timer.fn();await flush();
  expect(calls()).toBe(stopped);
  view.dispose();
 });
 test('keeps following when Refresh or new filters supersede a poll in flight',async()=>{
  let release:Function=()=>{};
  const slow=()=>new Promise(resolve=>{release=()=>resolve({available:true,entries:[entry('stale')],scannedFiles:[]});});
  const fresh=()=>Promise.resolve({available:true,entries:[entry('fresh')],scannedFiles:[]});
  const {view,pending}=setup([()=>Promise.resolve({available:true,entries:[],scannedFiles:[]}),slow,fresh]);
  await view.ready;await flush();
  view.follow(true);await flush();
  const scheduled=pending.length;
  pending.at(-1)!.fn();await flush();
  // The poll is waiting for OpenMU when the user presses Refresh.
  const refreshed=view.refresh();await flush();
  release();await refreshed;await flush();
  expect(view.state.follow).toBe(true);
  expect(view.state.result.entries[0].text).toBe('fresh');
  expect(pending.length).toBeGreaterThan(scheduled);
  expect(pending.at(-1)!.delay).toBe(5000);
  view.dispose();
 });
 test('stops following when OpenMU asks to sign in again',async()=>{
  const {view}=setup([()=>Promise.reject(Object.assign(new Error('sign in'),{status:428}))]);
  await view.ready;await flush();
  view.follow(true);await flush();
  expect(view.state.follow).toBe(false);
  expect(view.state.accessStatus).toBe(428);
  view.dispose();
 });
});
