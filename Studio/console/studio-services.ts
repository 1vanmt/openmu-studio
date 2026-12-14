// Connect Server / Chat Server power and the announcement to every running channel. Studio forwards each request to
// OpenMU's api/studio-services with the signed-in Administrator's cookie; OpenMU reviews, binds and audits every change.
// Studio never offers OpenMU's "restart all": it would also start the other configured channels (only Server 0 runs here).
import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {
 announceAllCommand,checkServices,servicePowerCommand,
 verifyAnnounceAllApplied,verifyAnnounceAllReview,verifyServicePowerApplied,verifyServicePowerReview,
} from './public/studio/services-model.js';

type Json=(value:unknown,status?:number)=>Response;
type Serialize=(command:{operationId:string,apply:boolean},dispatch:()=>Promise<unknown>)=>Promise<unknown>;
const control=/[\u0000-\u001f\u007f-\u009f]/gu;

async function refusal(response:Response){
 try{
  const value:any=await response.json();
  if(typeof value?.error==='string'&&value.error.trim())return value.error.replace(control,' ').trim().slice(0,300);
 }catch{}
 return null;
}

async function call(request:Request,method:'GET'|'POST',path:string,body:unknown,apply:boolean,fetcher:typeof fetch){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.',403);
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 const uncertain=()=>new WorldAccessError(apply
  ?'OpenMU no confirmó el resultado. Pulsa Comprobar resultado o actualiza antes de repetir.'
  :'No se pudo consultar OpenMU. Vuelve a actualizar.',503);
 let response:Response;
 try{
  response=await fetcher(openMuUrl(host)+'/api/studio-services/'+path,{
   method,headers:method==='GET'?{Cookie:cookie}:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   ...(method==='POST'?{body:JSON.stringify(body)}:{}),redirect:'manual',signal:AbortSignal.timeout(45000),cache:'no-store',
  });
 }catch{throw uncertain();}
 if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
 if(response.status===400)throw new WorldAccessError(await refusal(response)??'OpenMU rechazó los datos.',400);
 if(response.status===409)throw new WorldAccessError(await refusal(response)??'El estado cambió desde la revisión. Actualiza y vuelve a revisar.',409);
 if(!response.ok)throw uncertain();
 try{return await response.json();}catch{throw uncertain();}
}

function parse<T>(shape:(body:any)=>T,body:unknown):T{
 try{return shape(body);}catch{throw new WorldAccessError('Revisa el servicio, el texto y su confirmación.',400);}
}
function verified<T>(check:()=>T,apply:boolean):T{
 try{return check();}
 catch{throw new WorldAccessError(apply?'OpenMU no confirmó el resultado. Pulsa Comprobar resultado o actualiza antes de repetir.':'OpenMU devolvió una revisión inesperada. Actualiza y vuelve a revisar.',503);}
}

export async function studioServicesRead(request:Request,params:URLSearchParams,fetcher:typeof fetch=fetch){
 if([...params.keys()].length)throw new WorldAccessError('Consulta no válida.',400);
 const value=await call(request,'GET','services',null,false,fetcher);
 return verified(()=>checkServices(value),false);
}

export async function studioServicePower(request:Request,command:ReturnType<typeof servicePowerCommand>,fetcher:typeof fetch=fetch){
 const data=await call(request,'POST','power',command,command.apply,fetcher);
 return verified(()=>command.apply?verifyServicePowerApplied(command,data):verifyServicePowerReview(command,data),command.apply);
}

// The server IDs of recent announcement reviews by operation, so the applied answer is checked against the review.
// Bounded; after a Studio restart the answer is still checked, only without the reviewed set.
const reviewedChannels=new Map<string,number[]>();
const REVIEWED_KEPT=50;

export async function studioAnnounceAll(request:Request,command:ReturnType<typeof announceAllCommand>,fetcher:typeof fetch=fetch){
 const key=command.operationId.toLowerCase();
 const data=await call(request,'POST','announce-all',command,command.apply,fetcher);
 if(command.apply){
  const reviewed=reviewedChannels.get(key)??null;
  reviewedChannels.delete(key);
  return verified(()=>verifyAnnounceAllApplied(command,data,reviewed),true);
 }
 const review=verified(()=>verifyAnnounceAllReview(command,data),false);
 reviewedChannels.delete(key);
 reviewedChannels.set(key,review.channels.map(row=>row.serverId));
 while(reviewedChannels.size>REVIEWED_KEPT)reviewedChannels.delete(reviewedChannels.keys().next().value!);
 return review;
}

/**
 * Routes /api/studio-services/*; returns null for other paths. Writes go through `serialize`, the same journal and dispatch
 * marker as the channel actions, so "Comprobar resultado" (studio-accounts/status) finds a lost answer.
 */
export async function handleStudioServices(request:Request,url:URL,{json,previewMode,serialize,fetcher=fetch}:{json:Json,previewMode:boolean,serialize:Serialize,fetcher?:typeof fetch}):Promise<Response|null>{
 if(!url.pathname.startsWith('/api/studio-services/'))return null;
 const path=url.pathname.slice('/api/studio-services/'.length);
 if(path==='services'){
  if(request.method!=='GET')return json({error:'Método no permitido.'},405);
  return json(await studioServicesRead(request,url.searchParams,fetcher));
 }
 if(path!=='power'&&path!=='announce-all')return json({error:'Ruta no disponible.'},404);
 if(request.method!=='POST')return json({error:'Método no permitido.'},405);
 if(previewMode)return json({error:'Esta versión de prueba permite consultar. Los cambios se hacen en el panel principal.'},403);
 if(url.search)throw new WorldAccessError('Consulta no válida.',400);
 let body:unknown;
 try{body=await request.json();}catch{throw new WorldAccessError('Revisa el servicio, el texto y su confirmación.',400);}
 if(path==='power'){
  const command=parse(servicePowerCommand,body);
  return json(await serialize(command,()=>studioServicePower(request,command,fetcher)));
 }
 const command=parse(announceAllCommand,body);
 return json(await serialize(command,()=>studioAnnounceAll(request,command,fetcher)));
}
