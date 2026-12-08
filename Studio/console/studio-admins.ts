// Administradores y API keys: Studio forwards each request to OpenMU's api/studio-admins with the
// signed-in OpenMU Administrator's cookie. OpenMU enforces every rule again; Studio never stores,
// logs or returns a password, and passes a new API key to the browser exactly once.
import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {
 adminUserCommand,apiKeyCommand,ownPasswordCommand,statusCommand,
 checkUserList,checkApiKeyList,checkMe,
 verifyUserReview,verifyUserApplied,verifyApiKeyReview,verifyApiKeyApplied,verifyOwnPasswordReview,verifyOwnPasswordApplied,verifyStatus,
} from './public/studio/admins-model.js';

type Json=(value:any,status?:number,extra?:Record<string,string>)=>Response;
const control=/[\u0000-\u001f\u007f-\u009f]/gu;
const signIn=()=>new WorldAccessError('Inicia sesión en OpenMU como Administrator para gestionar administradores.',428);
const reads={users:checkUserList,'api-keys':checkApiKeyList,me:checkMe} as const;

function loopback(request:Request){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.',403);
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw signIn();}
 return {host,cookie};
}

/** OpenMU's own refusal text (e.g. a password rule) is shown bounded and without control characters. */
async function refusal(response:Response){
 try{
  const value:any=await response.json();
  if(typeof value?.error==='string'&&value.error.trim())return value.error.replace(control,' ').trim().slice(0,300);
 }catch{}
 return null;
}

async function call(request:Request,method:'GET'|'POST',path:string,body:unknown,apply:boolean,fetcher:typeof fetch){
 const {host,cookie}=loopback(request);
 const uncertain=()=>new WorldAccessError(apply
  ?'OpenMU no confirmó el resultado. Pulsa Comprobar resultado o revisa la lista antes de repetir.'
  :'No se pudo consultar OpenMU. Vuelve a actualizar.',503);
 let response:Response;
 try{
  response=await fetcher(openMuUrl(host)+'/api/studio-admins/'+path,{
   method,
   headers:method==='GET'?{Cookie:cookie}:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   ...(method==='POST'?{body:JSON.stringify(body)}:{}),
   redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store',
  });
 }catch{throw uncertain();}
 if([301,302,303,307,308,401,403].includes(response.status))throw signIn();
 if(response.status===400)throw new WorldAccessError(await refusal(response)??'OpenMU rechazó los datos.',400);
 if(response.status===409)throw new WorldAccessError(await refusal(response)??'El estado cambió desde la revisión. Actualiza y vuelve a revisar.',409);
 if(!response.ok)throw uncertain();
 try{return await response.json();}catch{throw uncertain();}
}

const invalidBody=()=>new WorldAccessError('Revisa los datos del formulario.',400);
function parse<T>(shape:(body:any)=>T,body:unknown):T{
 try{return shape(body);}catch{throw invalidBody();}
}
function verified<T>(check:()=>T,apply:boolean):T{
 try{return check();}
 catch{throw new WorldAccessError(apply?'OpenMU no confirmó el resultado. Pulsa Comprobar resultado o revisa la lista antes de repetir.':'OpenMU devolvió una revisión inesperada. Actualiza y vuelve a revisar.',503);}
}

export async function studioAdminsRead(request:Request,kind:keyof typeof reads,params:URLSearchParams,fetcher:typeof fetch=fetch){
 if([...params.keys()].length)throw new WorldAccessError('Consulta no válida.',400);
 const value=await call(request,'GET',kind,null,false,fetcher);
 return verified(()=>reads[kind](value),false);
}

export async function studioAdminUserChange(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=parse(adminUserCommand,body);
 const data=await call(request,'POST','users/change',command,command.apply,fetcher);
 return verified(()=>command.apply?verifyUserApplied(command,data):verifyUserReview(command,data),command.apply);
}

export async function studioApiKeyChange(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=parse(apiKeyCommand,body);
 const data=await call(request,'POST','api-keys/change',command,command.apply,fetcher);
 return verified(()=>command.apply?verifyApiKeyApplied(command,data):verifyApiKeyReview(command,data),command.apply);
}

export async function studioOwnPassword(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=parse(ownPasswordCommand,body);
 const data=await call(request,'POST','me/password',command,command.apply,fetcher);
 return verified(()=>command.apply?verifyOwnPasswordApplied(data):verifyOwnPasswordReview(data),command.apply);
}

export async function studioAdminStatus(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=parse(statusCommand,body);
 const data=await call(request,'POST','status',command,false,fetcher);
 return verified(()=>verifyStatus(command.operationId,data),false);
}

const posts:Record<string,(request:Request,body:unknown,fetcher?:typeof fetch)=>Promise<any>>={
 'users/change':studioAdminUserChange,'api-keys/change':studioApiKeyChange,'me/password':studioOwnPassword,status:studioAdminStatus,
};

/**
 * Routes /api/studio-admins/*; returns null for other paths. Call it after Studio's session and
 * mutation-origin checks. Bodies are never logged: they can carry passwords.
 */
type Applied=(path:string,result:any)=>Record<string,unknown>|null|Promise<Record<string,unknown>|null>;
/** onApplied runs after OpenMU confirmed a user change, so Studio can end that user's sessions too. */
export async function handleStudioAdmins(request:Request,url:URL,ctx:{json:Json,fetcher?:typeof fetch,onApplied?:Applied}):Promise<Response|null>{
 if(!url.pathname.startsWith('/api/studio-admins/'))return null;
 const path=url.pathname.slice('/api/studio-admins/'.length),fetcher=ctx.fetcher??fetch;
 try{
  if(request.method==='GET'&&Object.hasOwn(reads,path))return ctx.json(await studioAdminsRead(request,path as keyof typeof reads,url.searchParams,fetcher));
  if(request.method==='POST'&&Object.hasOwn(posts,path)){
   if(url.search)throw new WorldAccessError('Consulta no válida.',400);
   let body:unknown;
   try{body=await request.json();}catch{throw invalidBody();}
   const result=await posts[path](request,body,fetcher);
   const extra=result?.status==='applied'&&(path==='users/change'||path==='me/password')&&ctx.onApplied?await Promise.resolve().then(()=>ctx.onApplied!(path,result)).catch(()=>null):null;
   return ctx.json(extra?{...result,...extra}:result);
  }
  return ctx.json({error:'Ruta no disponible.'},404);
 }catch(error){
  if(error instanceof WorldAccessError)return ctx.json({error:error.message},error.status);
  return ctx.json({error:'No se pudo completar la solicitud.'},503);
 }
}
