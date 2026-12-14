import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {accountAdminCommand,accountAdminQuery,verifyAccountAdminChange,verifyAccountAdminRead} from './public/studio/account-admin-model.js';

type Serialize=<T>(command:{apply:boolean,operationId:string},dispatch:()=>Promise<T>)=>Promise<T>;

const login=()=>new WorldAccessError('Inicia sesión como Administrator en OpenMU. / Sign in to OpenMU as Administrator.',428);
const unavailable=()=>new WorldAccessError('No se pudo consultar la cuenta en OpenMU. Actualiza e inténtalo de nuevo. / Could not read the account from OpenMU. Refresh and try again.',503);
const unconfirmed=(apply:boolean)=>new WorldAccessError(apply
 ?'OpenMU no confirmó el cambio. Comprueba el resultado antes de repetirlo. / OpenMU did not confirm the change. Check the outcome before repeating it.'
 :'OpenMU no pudo preparar la revisión. Actualiza y vuelve a revisar. / OpenMU could not prepare the review. Refresh and review again.',503);
// OpenMU's own validation messages are short English sentences; they are shown as they are, bounded.
const upstreamMessage=async(response:Response)=>{
 try{const body:any=await response.json();const text=typeof body?.error==='string'?body.error:'';return /^[\x20-\x7e -ɏ–—’]{1,300}$/.test(text)?text:'';}catch{return '';}
};

function target(request:Request){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido. / Host not allowed.',403);
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw login();}
 return {host,cookie};
}

export async function studioAccountAdminRead(request:Request,params:URLSearchParams,fetcher:typeof fetch=fetch){
 let loginName:string;
 try{loginName=accountAdminQuery(params);}catch(error){throw new WorldAccessError((error as Error).message,400);}
 const {host,cookie}=target(request);
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-account-admin/account');
  url.search=new URLSearchParams({loginName}).toString();
  const response=await fetcher(url,{headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw login();
  if(response.status===404)throw new WorldAccessError('La cuenta ya no existe. / The account no longer exists.',404);
  if(response.status===400){const text=await upstreamMessage(response);throw new WorldAccessError(text?'OpenMU: '+text:'OpenMU rechazó la consulta. / OpenMU refused the request.',400);}
  if(!response.ok)throw unavailable();
  try{return verifyAccountAdminRead(await response.json(),loginName);}catch{throw unavailable();}
 }catch(error){if(error instanceof WorldAccessError)throw error;throw unavailable();}
}

export async function studioAccountAdminChange(request:Request,value:unknown,fetcher:typeof fetch=fetch){
 let command:any;
 try{command=accountAdminCommand(value);}catch(error){throw new WorldAccessError((error as Error).message,400);}
 const {host,cookie}=target(request);
 try{
  const response=await fetcher(openMuUrl(host)+'/api/studio-account-admin/change',{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(45000),cache:'no-store',
  });
  if([301,302,303,307,308,401,403].includes(response.status))throw login();
  if(response.status===400){const text=await upstreamMessage(response);throw new WorldAccessError(text?'OpenMU: '+text:'OpenMU rechazó los datos. / OpenMU refused the values.',400);}
  if(response.status===409){const text=await upstreamMessage(response);throw new WorldAccessError('La cuenta está conectada o cambió desde la lectura. Desconéctala, actualiza y vuelve a revisar. / The account is online or changed since it was read. Disconnect it, refresh and review again.'+(text?' (OpenMU: '+text+')':''),409);}
  if(!response.ok)throw unconfirmed(command.apply);
  try{return verifyAccountAdminChange(await response.json(),command);}catch{throw unconfirmed(command.apply);}
 }catch(error){if(error instanceof WorldAccessError)throw error;throw unconfirmed(command.apply);}
}

/** Routes Studio's account administration; writes go through the shared account dispatch marker. */
export async function handleStudioAccountAdmin(request:Request,url:URL,{json,previewMode,serialize,fetcher=fetch}:{json:(value:unknown,status?:number)=>Response,previewMode:boolean,serialize:Serialize,fetcher?:typeof fetch}){
 if(url.pathname==='/api/studio-account-admin/account'){
  if(request.method!=='GET')return json({error:'Método no disponible. / Method not allowed.',errorEn:'Method not allowed.'},405);
  return json(await studioAccountAdminRead(request,url.searchParams,fetcher));
 }
 if(url.pathname==='/api/studio-account-admin/change'){
  if(request.method!=='POST')return json({error:'Método no disponible. / Method not allowed.',errorEn:'Method not allowed.'},405);
  if(previewMode)return json({error:'Esta versión de prueba permite consultar. Los cambios se hacen en el panel principal. / This preview is read-only. Make changes in the main panel.',errorEn:'This preview is read-only. Make changes in the main panel.'},403);
  if(url.search)throw new WorldAccessError('La revisión requiere una ruta exacta. / The review needs the exact route.',400);
  let command:any;
  try{command=accountAdminCommand(await request.json());}catch(error){throw new WorldAccessError((error as Error).message,400);}
  return json(await serialize(command,()=>studioAccountAdminChange(request,command,fetcher)));
 }
 return null;
}
