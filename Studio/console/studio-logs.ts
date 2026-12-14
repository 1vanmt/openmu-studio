import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {logsAsText,logsFileName,redactLogText} from './public/studio/logs-export.js';

// Read-only log viewer. Studio only forwards a validated file name from OpenMU's own listing; OpenMU resolves it inside its log folder.
const FILE_NAME=/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;
const LEVELS=['error','warning','info'];
const QUERY_KEYS=['file','level','text','sinceHours','limit'];
const invalid=()=>new WorldAccessError('Consulta de registros no válida.',400);

export function logsQuery(params:URLSearchParams){
 for(const key of params.keys())if(!QUERY_KEYS.includes(key)||params.getAll(key).length!==1)throw invalid();
 const file=params.get('file'),level=params.get('level'),text=(params.get('text')??'').trim();
 const since=params.get('sinceHours'),limit=params.get('limit')??'200';
 if(file!==null&&!FILE_NAME.test(file))throw invalid();
 if(level!==null&&!LEVELS.includes(level))throw invalid();
 if(text.length>200||/[\u0000-\u001f]/.test(text))throw invalid();
 if(since!==null&&(!/^\d{1,3}$/.test(since)||Number(since)<1||Number(since)>720))throw invalid();
 if(!/^\d{1,3}$/.test(limit)||Number(limit)<1||Number(limit)>500)throw invalid();
 const out=new URLSearchParams();
 if(file)out.set('file',file);
 if(level)out.set('level',level);
 if(text)out.set('text',text);
 if(since)out.set('sinceHours',since);
 out.set('limit',limit);
 return out;
}

const isoDate=(value:unknown)=>typeof value==='string'&&value.length<=40&&Number.isFinite(Date.parse(value));
const MAX_TEXT=8200;
const bad=()=>new WorldAccessError('OpenMU devolvió una respuesta de registros no válida.',503);

export function projectFiles(data:any){
 if(data?.available===false)return {available:false,files:[],truncated:false};
 if(data?.available!==true||!Array.isArray(data.files)||data.files.length>50)throw bad();
 const files=data.files.map((f:any)=>{
  if(typeof f?.name!=='string'||!FILE_NAME.test(f.name)||!Number.isSafeInteger(f.size)||f.size<0||!isoDate(f.modified))throw bad();
  return {name:f.name,size:f.size,modified:f.modified};
 });
 return {available:true,files,truncated:data.truncated===true};
}

export function projectTail(data:any){
 if(data?.available===false)return {available:false,entries:[],scannedFiles:[],skippedFiles:[],partial:false,truncated:false,matches:0};
 if(data?.available!==true||!Array.isArray(data.entries)||data.entries.length>500||!Array.isArray(data.scannedFiles)||data.scannedFiles.length>5)throw bad();
 const entries=data.entries.map((e:any)=>{
  if(typeof e?.file!=='string'||!FILE_NAME.test(e.file)||typeof e.text!=='string'
   ||!['error','warning','info','other'].includes(e.level)||(e.timestamp!==null&&e.timestamp!==undefined&&!isoDate(e.timestamp)))throw bad();
  // OpenMU already redacts; Studio redacts again so a marker OpenMU does not know (e.g. Pwd=) never reaches the page or a download.
  const text=redactLogText(e.text);
  return {file:e.file,timestamp:e.timestamp??null,level:e.level,text:text.length>MAX_TEXT?text.slice(0,MAX_TEXT)+'…':text};
 });
 const scannedFiles=data.scannedFiles.map((n:any)=>{if(typeof n!=='string'||!FILE_NAME.test(n))throw bad();return n;});
 const skippedFiles=Array.isArray(data.skippedFiles)?data.skippedFiles.filter((n:any)=>typeof n==='string'&&FILE_NAME.test(n)).slice(0,5):[];
 return {available:true,entries,scannedFiles,skippedFiles,partial:data.partial===true,truncated:data.truncated===true,matches:Number.isSafeInteger(data.matches)?data.matches:entries.length};
}

/**
 * OpenMU filters by exact level, so "warning" would hide errors. A warning filter means warning and above:
 * Studio asks for both levels and merges them newest first, within the same limit.
 */
export function mergeTails(first:ReturnType<typeof projectTail>,second:ReturnType<typeof projectTail>,limit:number){
 if(!first.available||!second.available)return first.available?first:second;
 const stamp=(entry:{timestamp:string|null})=>entry.timestamp?Date.parse(entry.timestamp):-Infinity;
 const all=[...first.entries,...second.entries].sort((a,b)=>stamp(b)-stamp(a));
 return {available:true as const,entries:all.slice(0,limit),scannedFiles:[...new Set([...first.scannedFiles,...second.scannedFiles])],
  skippedFiles:[...new Set([...first.skippedFiles,...second.skippedFiles])].slice(0,5),partial:first.partial||second.partial,
  truncated:first.truncated||second.truncated||all.length>limit,matches:first.matches+second.matches};
}

async function logsGet<T>(request:Request,path:string,params:URLSearchParams,project:(value:any)=>T,fetcher:typeof fetch=fetch){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-logs/'+path);
  url.search=params.toString();
  const response=await fetcher(url,{headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(15000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
  if(response.status===400)throw new WorldAccessError('OpenMU rechazó la consulta de registros.',400);
  if(!response.ok)throw Error();
  return project(await response.json());
 }catch(error){if(error instanceof WorldAccessError)throw error;throw new WorldAccessError('No se pudo consultar OpenMU. Vuelve a actualizar.',503);}
}

/**
 * A bounded, redacted download of one listed file: its newest 500 entries (OpenMU reads at most the last 1 MB),
 * written oldest first, at most 1 MB of text.
 */
export async function studioLogDownload(request:Request,params:URLSearchParams,fetcher:typeof fetch=fetch){
 if([...params.keys()].some(key=>key!=='file')||params.getAll('file').length!==1||!FILE_NAME.test(params.get('file')!))throw invalid();
 const file=params.get('file')!;
 const tail=await logsGet(request,'tail',new URLSearchParams({file,limit:'500'}),projectTail,fetcher);
 if(!tail.available)throw new WorldAccessError('Este servidor no guarda registros locales.',404);
 const notes=[tail.partial?'only the last 1 MB of the file was read':'',tail.truncated?'newest 500 of '+tail.matches+' entries':''].filter(Boolean).join('; ');
 const text=logsAsText(tail.entries,{scope:file,filters:notes});
 return new Response(text,{headers:{'Content-Type':'text/plain; charset=utf-8','Content-Disposition':'attachment; filename="'+logsFileName(file)+'"',
  'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}

/** Routes /api/studio-logs/files, /tail and /download; returns null for any other path. */
export async function handleStudioLogs(request:Request,url:URL,ctx:{json:(value:any,status?:number)=>Response},fetcher:typeof fetch=fetch):Promise<Response|null>{
 if(!['/api/studio-logs/files','/api/studio-logs/tail','/api/studio-logs/download'].includes(url.pathname))return null;
 if(request.method!=='GET')return ctx.json({error:'Método no permitido.'},405);
 try{
  if(url.pathname.endsWith('/download'))return await studioLogDownload(request,url.searchParams,fetcher);
  if(url.pathname.endsWith('/files')){
   if([...url.searchParams.keys()].length)throw invalid();
   return ctx.json(await logsGet(request,'files',new URLSearchParams(),projectFiles,fetcher));
  }
  const query=logsQuery(url.searchParams);
  if(query.get('level')==='warning'){
   const errors=new URLSearchParams(query);errors.set('level','error');
   const [warnings,above]=await Promise.all([logsGet(request,'tail',query,projectTail,fetcher),logsGet(request,'tail',errors,projectTail,fetcher)]);
   return ctx.json(mergeTails(warnings,above,Number(query.get('limit'))));
  }
  return ctx.json(await logsGet(request,'tail',query,projectTail,fetcher));
 }catch(error){
  if(error instanceof WorldAccessError)return ctx.json({error:error.message},error.status);
  throw error;
 }
}
