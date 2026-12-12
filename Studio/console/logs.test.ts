import {describe,expect,test} from 'bun:test';
import {logsQuery,projectFiles,projectTail,handleStudioLogs} from './studio-logs';
import {createLogsState,applyView,tailQuery,formatSize,renderLogs,levelFilterLabel} from './public/studio/logs-model.js';

const q=(s:string)=>new URLSearchParams(s);

describe('logsQuery',()=>{
 test('accepts a listed file name, level, text and bounds',()=>{
  expect(logsQuery(q('file=GameServer.log&level=error&text=hola&sinceHours=24&limit=200')).toString())
   .toBe('file=GameServer.log&level=error&text=hola&sinceHours=24&limit=200');
 });
 test('defaults the limit',()=>expect(logsQuery(q('')).get('limit')).toBe('200'));
 test.each(['file=..%2Fsecret.log','file=..\\x.log','file=a/b.log','file=C%3A%5Cx.log','file=.hidden','file=','level=debug','sinceHours=0','sinceHours=721','limit=501','limit=0','extra=1','file=a.log&file=b.log','text=a%00b'])(
  'rejects %s',s=>expect(()=>logsQuery(q(s))).toThrow());
 test('rejects text over 200 characters',()=>expect(()=>logsQuery(q('text='+'a'.repeat(201)))).toThrow());
});

describe('response projection',()=>{
 test('files keep only name, size and date',()=>{
  const out=projectFiles({available:true,files:[{name:'a.log',size:5,modified:'2026-12-01T00:00:00+00:00',path:'C:\\x'}]});
  expect(out.files[0]).toEqual({name:'a.log',size:5,modified:'2026-12-01T00:00:00+00:00'});
 });
 test('files reject traversal names from the upstream',()=>{
  expect(()=>projectFiles({available:true,files:[{name:'../a.log',size:1,modified:'2026-12-01T00:00:00Z'}]})).toThrow();
 });
 test('tail validates levels and shapes',()=>{
  const out=projectTail({available:true,scannedFiles:['a.log'],entries:[{file:'a.log',timestamp:null,level:'error',text:'x',extra:1}]});
  expect(out.entries[0]).toEqual({file:'a.log',timestamp:null,level:'error',text:'x'});
  expect(()=>projectTail({available:true,scannedFiles:[],entries:[{file:'a.log',level:'weird',text:'x'}]})).toThrow();
  expect(()=>projectTail({available:true,scannedFiles:[],entries:'no'})).toThrow();
 });
 test('clips very long text instead of rejecting the response',()=>{
  const out=projectTail({available:true,scannedFiles:['a.log'],entries:[{file:'a.log',timestamp:null,level:'error',text:'x'.repeat(20000)}]});
  expect(out.entries[0].text.length).toBeLessThanOrEqual(8201);
 });
 test('reports skipped files and drops invalid names',()=>{
  const out=projectTail({available:true,scannedFiles:['a.log'],skippedFiles:['b.log','../x'],entries:[]});
  expect(out.skippedFiles).toEqual(['b.log']);
 });
 test('unavailable is passed through',()=>expect(projectTail({available:false}).available).toBe(false));
});

describe('handler',()=>{
 const ctx={json:(value:any,status=200)=>Response.json(value,{status})};
 test('ignores other paths',async()=>expect(await handleStudioLogs(new Request('http://127.0.0.1/x'),new URL('http://127.0.0.1/api/other'),ctx)).toBeNull());
 test('rejects POST and bad host',async()=>{
  expect((await handleStudioLogs(new Request('http://127.0.0.1/api/studio-logs/files',{method:'POST'}),new URL('http://127.0.0.1/api/studio-logs/files'),ctx))!.status).toBe(405);
  const bad=new Request('http://evil.example/api/studio-logs/files',{headers:{host:'evil.example'}});
  expect((await handleStudioLogs(bad,new URL('http://evil.example/api/studio-logs/files'),ctx))!.status).toBe(403);
 });
 test('rejects traversal before contacting OpenMU',async()=>{
  let called=false;
  const request=new Request('http://127.0.0.1:8091/api/studio-logs/tail?file=..%2Fa.log',{headers:{host:'127.0.0.1:8091'}});
  const res=await handleStudioLogs(request,new URL(request.url),ctx,(async()=>{called=true;return new Response('{}');}) as any);
  expect(res!.status).toBe(400);expect(called).toBe(false);
 });
});

describe('model',()=>{
 test('errors24 view builds the quick query',()=>{
  const state=applyView(createLogsState(),'errors24');
  expect(tailQuery(state).toString()).toBe('level=error&sinceHours=24&limit=200');
 });
 test('file view targets one file',()=>{
  const state=applyView(createLogsState(),'file','a.log');
  expect(tailQuery(state).toString()).toBe('file=a.log&limit=200');
  expect(()=>tailQuery(applyView(createLogsState(),'file','../a.log'))).toThrow();
 });
 test('formats sizes',()=>{expect(formatSize(512)).toBe('512 B');expect(formatSize(1536)).toBe('1.5 KB');expect(formatSize(3*1048576)).toBe('3.0 MB');});
 test('shows skipped files in both languages',()=>{
  const state=createLogsState();state.files=[];state.result={available:true,matches:0,truncated:false,partial:false,skippedFiles:['b.log'],entries:[]};
  expect(renderLogs(state,{language:'es'})).toContain('No se pudo leer: b.log');
  expect(renderLogs(state,{language:'en'})).toContain('Could not read: b.log');
 });
 test('escapes log text',()=>{
  const state=createLogsState();
  state.files=[];state.result={available:true,matches:1,truncated:false,partial:false,entries:[{file:'a.log',timestamp:null,level:'error',text:'<script>alert(1)</script>'}]};
  const html=renderLogs(state,{});
  expect(html).not.toContain('<script>alert');expect(html).toContain('&lt;script&gt;');
 });
});

describe('warning filter means warning and above',()=>{
 const ctx={json:(value:any,status=200)=>Response.json(value,{status})};
 const entry=(level:string,at:string,text:string)=>({file:'a.log',timestamp:at,level,text});
 test('asks OpenMU for warnings and errors and merges them newest first within the limit',async()=>{
  const levels:string[]=[];
  const fetcher=(async(url:any)=>{
   const level=new URL(url).searchParams.get('level')!;levels.push(level);
   const entries=level==='warning'?[entry('warning','2026-12-08T10:00:00Z','w1'),entry('warning','2026-12-08T08:00:00Z','w2')]:[entry('error','2026-12-08T09:00:00Z','e1')];
   return Response.json({available:true,scannedFiles:['a.log'],entries,matches:entries.length,truncated:false,partial:level==='error'});
  }) as any;
  const request=new Request('http://127.0.0.1:8091/api/studio-logs/tail?level=warning&limit=2',{headers:{host:'127.0.0.1:8091',cookie:'OpenMU.AdminPanel.Auth=example'}});
  const res=await handleStudioLogs(request,new URL(request.url),ctx,fetcher);
  const body=await res!.json();
  expect(levels.sort()).toEqual(['error','warning']);
  expect(body.entries.map((e:any)=>e.text)).toEqual(['w1','e1']);
  expect(body).toMatchObject({matches:3,truncated:true,partial:true,scannedFiles:['a.log']});
 });
 test('other levels keep a single exact request',async()=>{
  let calls=0;
  const fetcher=(async()=>{calls++;return Response.json({available:true,scannedFiles:[],entries:[],matches:0});}) as any;
  const request=new Request('http://127.0.0.1:8091/api/studio-logs/tail?level=error',{headers:{host:'127.0.0.1:8091',cookie:'OpenMU.AdminPanel.Auth=example'}});
  await handleStudioLogs(request,new URL(request.url),ctx,fetcher);
  expect(calls).toBe(1);
 });
 test('the level filter names what it matches',()=>{
  expect(levelFilterLabel('warning','es')).toBe('Avisos y errores');
  expect(levelFilterLabel('warning','en')).toBe('Warnings and errors');
  expect(levelFilterLabel('info','es')).toBe('Info');
 });
});
