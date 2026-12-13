import {open,readFile,unlink} from 'node:fs/promises';
import {adminCookie,WorldAccessError} from './world-bridge';
import {BAN_HOURS} from './temporary-bans';
import {banReason} from './ban-reasons';
import {openMuUrl} from './openmu-endpoint';

const guid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const validName=(value:unknown)=>typeof value==='string'&&/^[A-Za-z0-9]{3,10}$/.test(value);
export const validEMail=(value:unknown)=>typeof value==='string'&&value.length>=3&&value.length<=254&&/^[\x21-\x7e]+@[\x21-\x7e]+$/.test(value)&&(value.match(/@/g)??[]).length===1;
const validStateChange=(before:unknown,after:unknown)=>
 (before==='Normal'&&(after==='Banned'||after==='TemporarilyBanned'))||((before==='Banned'||before==='TemporarilyBanned')&&after==='Normal');

export function accountChange(body:any){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['action','loginName','accountId','serverId','apply','confirmationToken','password','operationId','generation','expectedState','targetState','banHours','reason','eMail','securityCode'].includes(key)))
  throw new WorldAccessError('Formulario de cuenta inválido.',400);
 const {action,loginName,accountId=null,serverId=null,apply,confirmationToken=null,password=null,operationId,generation=null,expectedState=null,targetState=null,banHours=null,reason:rawReason=null,eMail=null,securityCode=null}=body;
 // An optional note on a ban; Studio keeps it and never sends it to OpenMU.
 let reason:string|null;
 try{reason=banReason(rawReason);}catch(error){throw new WorldAccessError((error as Error).message,400);}
 if(reason!==null&&!(action==='state'&&(targetState==='Banned'||targetState==='TemporarilyBanned')))throw new WorldAccessError('Formulario de cuenta inválido.',400);
 if(!['create','password','disconnect','stopOffline','state'].includes(action)||!validName(loginName)||typeof apply!=='boolean'||!guid(operationId)
  ||(action==='create'?accountId!==null:!guid(accountId))
  ||(['disconnect','stopOffline'].includes(action)?(!Number.isInteger(serverId)||serverId<0||serverId>255):serverId!==null)
  ||(apply?!/^[a-f0-9]{64}$/i.test(typeof confirmationToken==='string'?confirmationToken:''):confirmationToken!==null)
  ||(['disconnect','stopOffline'].includes(action)?!guid(generation):generation!==null)
  ||(action==='state'?!validStateChange(expectedState,targetState):expectedState!==null||targetState!==null)
  ||(action==='state'&&targetState==='TemporarilyBanned'?!BAN_HOURS.includes(banHours):banHours!==null)
  ||(apply&&['create','password'].includes(action)?(typeof password!=='string'||!/^[\x20-\x7e]{3,10}$/.test(password)):password!==null)
  // A new account may get its e-mail and Security Code in the same review, like in OpenMU's own creation form.
  ||(action==='create'?!(eMail===null||validEMail(eMail))||!(securityCode===null||typeof securityCode==='string'&&/^[\x21-\x7e]{3,10}$/.test(securityCode)):eMail!==null||securityCode!==null))
  throw new WorldAccessError('Revisa el nombre, el destino y los datos de la cuenta.',400);
 return {action,loginName,accountId:accountId?.toLowerCase()??null,serverId,apply,confirmationToken,password,operationId:operationId.toLowerCase(),...(generation?{generation:generation.toLowerCase()}:{}),...(action==='state'?{expectedState,targetState}:{}),...(banHours!==null?{banHours}:{}),...(reason!==null?{reason}:{}),...(eMail!==null?{eMail}:{}),...(securityCode!==null?{securityCode}:{})};
}

export async function studioAccountChange(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=accountChange(body),host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU para gestionar cuentas.',428);}
 const uncertain=()=>new WorldAccessError(command.apply?'OpenMU no confirmó el resultado. Comprueba Audit History antes de repetir la acción.':'OpenMU no pudo preparar la revisión. Actualiza e inténtalo de nuevo.',503);
 try{
  const response=await fetcher(openMuUrl(host)+'/api/studio-accounts/change',{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify({...command,banHours:undefined,reason:undefined}),redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'
  });
  if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
  if(response.status===409)throw new WorldAccessError('La cuenta o sesión cambió, está activa o ya no se puede gestionar. Actualiza y vuelve a revisar.',409);
  if(response.status===400)throw new WorldAccessError('OpenMU rechazó los datos de la cuenta.',400);
  if(!response.ok)throw uncertain();
  const data:any=await response.json(),identity=command.apply?data:data?.change;
  if(identity?.action!==command.action||identity.loginName!==command.loginName||identity.serverId!==command.serverId
   ||(command.action==='create'&&command.apply?!guid(identity.accountId):identity.accountId!==command.accountId))throw uncertain();
  if(['disconnect','stopOffline'].includes(command.action)&&identity.generation!==command.generation)throw uncertain();
  if(command.action==='stopOffline'&&(typeof identity.characterName!=='string'||!identity.characterName||identity.characterName.length>32))throw uncertain();
  if(command.action==='state'&&(identity.beforeState!==command.expectedState||identity.afterState!==command.targetState))throw uncertain();
  if(command.action==='create'&&!command.apply&&(identity.eMail!==(command.eMail??'')||identity.securityCode!==(command.securityCode?'set':'none')))throw uncertain();
  const detail=command.action==='stopOffline'?{generation:identity.generation,characterName:identity.characterName}
   :command.action==='disconnect'?{generation:identity.generation}
   :command.action==='state'?{beforeState:identity.beforeState,afterState:identity.afterState}:{};
  if(command.apply){
   if(data.status!=='applied')throw uncertain();
   return {status:'applied',action:identity.action,loginName:identity.loginName,accountId:identity.accountId,serverId:identity.serverId,...detail};
  }
  if(typeof data.confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(data.confirmationToken)||!(Date.parse(data.expiresAt)>Date.now()))throw uncertain();
  return {action:identity.action,loginName:identity.loginName,accountId:identity.accountId,serverId:identity.serverId,...detail,confirmationToken:data.confirmationToken,expiresAt:data.expiresAt};
 }catch(error){if(error instanceof WorldAccessError)throw error;throw uncertain();}
}

/** The single dispatch marker contains only the nonsecret ID of the OpenMU audit attempt. */
export function accountDispatch(marker:URL){
 async function pending(){
  let raw;
  try{raw=await readFile(marker,'utf8');}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}
  if(!guid(raw))throw new WorldAccessError('El registro de Cuentas necesita revisión.',503);
  return raw.toLowerCase();
 }
 async function remove(){await unlink(marker);}
 return {
  current:pending,
  /** Removes the marker only when it still names the reviewed attempt. */
  async clear(expected:string){if(await pending()!==expected.toLowerCase())throw new WorldAccessError('El marcador cambió desde la revisión.',409);await remove();},
  async assertClear(){if(await pending())throw new WorldAccessError('Comprueba la acción de Cuentas pendiente antes de editar en Studio.',409);},
  async run<T>(operationId:string,action:()=>Promise<T>){
   if(!guid(operationId))throw new WorldAccessError('La revisión de cuenta es inválida.',400);
   let file;
   try{file=await open(marker,'wx',0o600);}catch(error){
    if((error as NodeJS.ErrnoException).code==='EEXIST')throw new WorldAccessError('Hay una acción de cuenta pendiente de comprobar.',409);
    throw error;
   }
   try{await file.writeFile(operationId.toLowerCase());await file.sync();}finally{await file.close();}
   let result;
   try{result=await action();}
   catch(error){if(error instanceof WorldAccessError&&[400,409,428].includes(error.status))await remove();throw error;}
   await remove();
   return result;
  },
  async status(request:Request,fetcher:typeof fetch=fetch,closeUnsent=false){
   const operationId=await pending();
   if(!operationId)return {pending:false,outcome:null};
   const host=request.headers.get('host')?.split(':')[0];
   if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
   let cookie:string;
   try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU para comprobar la operación.',428);}
   try{
    const response=await fetcher(openMuUrl(host)+'/api/studio-accounts/status',{
     method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},body:JSON.stringify({operationId,...(closeUnsent?{closeUnsent}: {})}),
     redirect:'manual',signal:AbortSignal.timeout(10000),cache:'no-store'
    });
    if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
    if(!response.ok)throw new Error('Audit unavailable');
    const result:any=await response.json();
    if(result?.operationId!==operationId||!['Unknown','Pending','Succeeded','Failed','Refused'].includes(result.outcome))throw new Error('Invalid audit receipt');
    const finished=['Succeeded','Failed','Refused'].includes(result.outcome);
    if(finished)await remove();
    return {pending:!finished,outcome:result.outcome,operationId};
   }catch(error){if(error instanceof WorldAccessError)throw error;throw new WorldAccessError('No se pudo comprobar Audit History. La acción sigue pendiente.',503);}
  }
 };
}

const bounded=(value:unknown,max:number)=>typeof value==='string'&&value.length>0&&value.length<=max;
const date=(value:unknown)=>typeof value==='string'&&Number.isFinite(Date.parse(value));
const serverNumber=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=255;
const integerOrNone=(value:unknown,maximum:number)=>value===null||typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=maximum;
const sessionKinds=['playing','selecting','unavailable'];
const channelStates=['Started','Starting','Stopped','Stopping','Timeout'];
const rowsFor={
 'connected-sessions':(row:any)=>{
  if(!bounded(row?.account,128)||!serverNumber(row.serverId)||!sessionKinds.includes(row.kind)||!(row.character===null||bounded(row.character,32))
   ||!integerOrNone(row.map,65535)||!integerOrNone(row.level,65535)
   ||(row.kind==='playing'?row.character===null:row.character!==null||row.map!==null||row.level!==null)
   ||(row.kind!=='unavailable'&&validName(row.account)?!guid(row.accountId)||!guid(row.generation):row.accountId!==null||row.generation!==null))throw Error();
  return {account:row.account,serverId:row.serverId,kind:row.kind,accountId:row.accountId,generation:row.generation,character:row.character,map:row.map,level:row.level};
 },
 channels:(row:any)=>{
  // Structure is strict: a row that is not shaped like a channel is dropped. Capability flags that contradict the live
  // numbers (for example canRestart with players connected, when OpenMU read CurrentConnections twice) never fail the page:
  // the flag is switched off and the row is marked.
  if(!serverNumber(row?.id)||!bounded(row.description,200)||!channelStates.includes(row.state)
   ||!integerOrNone(row.currentConnections,2147483647)||row.currentConnections===null
   ||!integerOrNone(row.maximumConnections,2147483647)||row.maximumConnections===null
   ||!(row.instanceId===null||guid(row.instanceId))||typeof row.canAnnounce!=='boolean'||(row.canRestart!==undefined&&typeof row.canRestart!=='boolean')||(row.canReload!==undefined&&typeof row.canReload!=='boolean')||(row.canReloadConfiguration!==undefined&&typeof row.canReloadConfiguration!=='boolean')
   ||(row.powerRevision!==undefined&&!(row.powerRevision===null||guid(row.powerRevision)))
   ||(row.canStart!==undefined&&typeof row.canStart!=='boolean')||(row.canStop!==undefined&&typeof row.canStop!=='boolean')
   ||!(row.listeners===null||Array.isArray(row.listeners)&&row.listeners.length<=25
    &&row.listeners.every((entry:any)=>Number.isInteger(entry?.port)&&entry.port>=1&&entry.port<=65535&&typeof entry.bound==='boolean')
    &&new Set(row.listeners.map((entry:any)=>entry.port)).size===row.listeners.length))throw Error();
  const listeners=row.listeners as {port:number,bound:boolean}[]|null;
  const announce=row.state==='Started'&&row.instanceId!==null&&listeners?.some(entry=>entry.bound)===true;
  const idle=announce&&row.currentConnections===0&&listeners!.every(entry=>entry.bound);
  const startable=row.state==='Stopped'&&row.currentConnections===0&&row.instanceId===null&&guid(row.powerRevision)&&!!listeners?.length&&listeners.every(entry=>!entry.bound);
  const canAnnounce=row.canAnnounce===true&&announce;
  const canRestart=row.canRestart===true&&canAnnounce&&idle,canReload=row.canReload===true&&canAnnounce&&idle,canReloadConfiguration=row.canReloadConfiguration===true&&canAnnounce&&idle;
  const canStop=row.canStop===true&&canAnnounce&&idle&&row.powerRevision===row.instanceId,canStart=row.canStart===true&&startable;
  const inconsistent=canAnnounce!==row.canAnnounce||canRestart!==(row.canRestart===true)||canReload!==(row.canReload===true)||canReloadConfiguration!==(row.canReloadConfiguration===true)
   ||canStop!==(row.canStop===true)||canStart!==(row.canStart===true);
  return {id:row.id,description:row.description,state:row.state,currentConnections:row.currentConnections,maximumConnections:row.maximumConnections,
   instanceId:row.instanceId,canAnnounce,...(row.canRestart===undefined?{}:{canRestart}),...(row.canReload===undefined?{}:{canReload}),...(row.canReloadConfiguration===undefined?{}:{canReloadConfiguration}),
   ...(row.powerRevision===undefined?{}:{powerRevision:row.powerRevision,canStart,canStop}),listeners:listeners?.map(entry=>({port:entry.port,bound:entry.bound}))??null,
   ...(inconsistent?{inconsistent:true}:{})};
 },
 'offline-sessions':(row:any)=>{
  if(!guid(row?.accountId)||!bounded(row.loginName,10)||!bounded(row.characterName,32)||!guid(row.generation)||!date(row.startedAt)||!Number.isInteger(row.serverId)||row.serverId<0||row.serverId>255)throw Error();
  return {accountId:row.accountId,loginName:row.loginName,characterName:row.characterName,generation:row.generation,startedAt:row.startedAt,serverId:row.serverId};
 },
 audit:(row:any)=>{
  // Only the identity and the dates must be valid. Overlong text is cut and the row is marked, so one odd entry never hides the page.
  if(!guid(row?.id)||!date(row.startedAt)||!(row.completedAt===null||date(row.completedAt))||!['Pending','Succeeded','Failed','Refused','Recorded'].includes(row.outcome))throw Error();
  let truncated=false;
  const cut=(value:unknown,max:number)=>{
   const text=typeof value==='string'&&value.length>0?value:'—';
   if(text.length<=max)return text;
   truncated=true;return text.slice(0,max-1)+'…';
  };
  const principalName=cut(row.principalName,256),frontend=cut(row.frontend,64),operation=cut(row.operation,160);
  return {id:row.id,startedAt:row.startedAt,completedAt:row.completedAt,principalName,frontend,operation,outcome:row.outcome,...(truncated?{truncated:true}:{})};
 }
};
async function studioAccountGet<T>(request:Request,path:string,params:URLSearchParams,fetcher:typeof fetch,project:(value:any)=>T){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-accounts/'+path);
  url.search=params.toString();
  const response=await fetcher(url,{headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(15000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
  if(path==='audit/detail'&&response.status===404)throw new WorldAccessError('El registro ya no está disponible.',404);
  if(!response.ok)throw Error();
  return project(await response.json());
 }catch(error){if(error instanceof WorldAccessError)throw error;throw new WorldAccessError('No se pudo consultar OpenMU. Vuelve a actualizar.',503);}
}
export async function studioAccountRead(request:Request,kind:keyof typeof rowsFor,params:URLSearchParams,fetcher:typeof fetch=fetch){
 const raw=params.get('offset')??'0';
 const keys=kind==='channels'?[]:kind==='audit'?['offset','operation','outcome','startedFrom','startedBefore']:['offset'];
 if([...params.keys()].some(key=>!keys.includes(key)||params.getAll(key).length!==1)||!/^\d{1,6}$/.test(raw)||Number(raw)>100000)
  throw new WorldAccessError('Página no válida.',400);
 const paging={offset:Number(raw),limit:kind==='channels'?100:25};
 const query=kind==='channels'?new URLSearchParams():new URLSearchParams({offset:String(paging.offset),limit:String(paging.limit)});
 const operation=params.get('operation'),outcome=params.get('outcome');
 const from=params.get('startedFrom'),until=params.get('startedBefore');
 function timestamp(value:string|null){
  if(value===null)return null;
  if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}\.[0-9]{3}Z$/.test(value))throw new WorldAccessError('Fecha de auditoría no válida.',400);
  const parsed=new Date(value);
  if(!Number.isFinite(+parsed)||parsed.toISOString()!==value||parsed.getUTCFullYear()<1)throw new WorldAccessError('Fecha de auditoría no válida.',400);
  return +parsed;
 }
 const first=timestamp(from),last=timestamp(until);
 if(operation!==null&&!/^[A-Za-z0-9_.-]{1,160}$/.test(operation)
  ||outcome!==null&&!['Pending','Succeeded','Failed','Refused','Recorded'].includes(outcome)
  ||first!==null&&last!==null&&first>=last)throw new WorldAccessError('Filtro de auditoría no válido.',400);
 for(const key of keys.slice(1)){const value=params.get(key);if(value!==null)query.set(key,value);}
 return studioAccountGet(request,kind,query,fetcher,value=>{
  if(value?.offset!==paging.offset||value.limit!==paging.limit||!Number.isSafeInteger(value.total)||value.total<0||!Array.isArray(value.items)
   ||value.items.length!==Math.max(0,Math.min(value.total-paging.offset,paging.limit)))throw Error();
  // Channels and audit rows are shown one by one: a row that cannot be read is counted in `skipped`, the rest still appear.
  let skipped=0;
  const tolerant=kind==='channels'||kind==='audit';
  const items:any[]=[];
  for(const raw of value.items){
   try{items.push(rowsFor[kind](raw));}catch(error){if(!tolerant)throw error;skipped++;}
  }
  if(kind==='audit'&&items.some((row:any)=>!row.truncated&&(operation!==null&&row.operation!==operation)||(outcome!==null&&row.outcome!==outcome)
   ||(first!==null&&Date.parse(row.startedAt)<first)||(last!==null&&Date.parse(row.startedAt)>=last)))throw Error();
  if(kind==='channels'){
   const seen=new Set<number>();
   for(let index=items.length-1;index>=0;index--){if(seen.has(items[index].id)){items.splice(index,1);skipped++;}else seen.add(items[index].id);}
  }
  const unique=kind==='connected-sessions'?new Set<string>(items.map((row:any)=>row.account.toLowerCase())):null;
  if(unique&&unique.size!==items.length)throw Error();
  return {...paging,total:value.total,items,...(skipped?{skipped}:{})};
 });
}

/** Details larger than 16 KB are replaced by a marker instead of failing the whole entry. */
const auditProjection=(value:any)=>{
 if(value===null||value===undefined)return null;
 if(typeof value!=='object'||Array.isArray(value))return {truncated:true,reason:'unsupported'};
 const size=JSON.stringify(value).length;
 return size<=16384?value:{truncated:true,characters:size};
};
export async function studioAuditDetail(request:Request,params:URLSearchParams,fetcher:typeof fetch=fetch){
 const id=params.get('id');
 if(!id||!guid(id)||[...params.keys()].length!==1)throw new WorldAccessError('Elige un registro de Auditoría válido.',400);
 return studioAccountGet(request,'audit/detail',params,fetcher,value=>{
  const entry=rowsFor.audit(value?.entry);
  const details=value.details;
  if(entry.id.toLowerCase()!==id.toLowerCase())throw Error();
  // The real outcome of an attempt that finished after it had been closed manually (older OpenMU builds omit it).
  const late=value.lateCompletion??null;
  if(late!==null&&(!guid(late?.id)||!['Succeeded','Failed','Refused'].includes(late.outcome)||!(late.completedAt===null||date(late.completedAt))))throw Error();
  return {entry,details:details===null||details===undefined?null:{arguments:auditProjection(details.arguments),result:auditProjection(details.result)},lateCompletion:late===null?null:{id:late.id,outcome:late.outcome,completedAt:late.completedAt}};
 });
}

const noticeTypes=['GoldenCenter','BlueNormal'];

export function channelAnnouncement(body:any){
 const keys=['serverId','instanceId','message','messageType','operationId','apply','confirmationToken'];
 const error=new WorldAccessError('Revisa el canal, el texto y su confirmación.',400);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!keys.includes(key)))throw error;
 const {serverId,instanceId,message,messageType,operationId,apply,confirmationToken=null}=body;
 if(!serverNumber(serverId)||!guid(instanceId)||typeof message!=='string'||message.length>512||!message.trim()
  ||/[\u0000-\u001f\u007f-\u009f]/.test(message)||!noticeTypes.includes(messageType)||!guid(operationId)||typeof apply!=='boolean'
  ||(apply?typeof confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(confirmationToken):confirmationToken!==null))throw error;
 return {serverId,instanceId:instanceId.toLowerCase(),message,messageType,operationId:operationId.toLowerCase(),apply,confirmationToken};
}

export async function studioChannelAnnouncement(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 const command=channelAnnouncement(body),host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 const cookie=adminCookie(request.headers.get('cookie'));
 const uncertain=()=>new WorldAccessError(command.apply?'OpenMU no confirmó el anuncio. Comprueba el resultado en Audit History antes de repetir.':'OpenMU no pudo preparar el anuncio. Actualiza el canal y vuelve a revisar.',503);
 try{
  const upstream=await fetcher(openMuUrl(host)+'/api/studio-accounts/announce',{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'
  });
  if([301,302,303,307,308,401,403].includes(upstream.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
  if(upstream.status===409)throw new WorldAccessError('El canal o la revisión cambió. Actualiza y vuelve a revisar.',409);
  if(upstream.status===400)throw new WorldAccessError('OpenMU rechazó los datos del anuncio.',400);
  if(!upstream.ok)throw uncertain();
  const response:any=await upstream.json();
  const value=command.apply?response?.channel:response?.change;
  if(value?.serverId!==command.serverId||value.instanceId!==command.instanceId||value.message!==command.message||value.messageType!==command.messageType
   ||!bounded(value.description,200))throw uncertain();
  if(command.apply){
   if(response.status!=='applied')throw uncertain();
   return {status:'applied',serverId:value.serverId,instanceId:value.instanceId,description:value.description};
  }
  if(typeof response.confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(response.confirmationToken)||!(Date.parse(response.expiresAt)>Date.now()))throw uncertain();
  return {serverId:value.serverId,instanceId:value.instanceId,description:value.description,message:value.message,messageType:value.messageType,confirmationToken:response.confirmationToken,expiresAt:response.expiresAt};
 }catch(error){if(error instanceof WorldAccessError)throw error;throw uncertain();}
}

export function channelRestart(body:any){
 const {serverId,instanceId,operationId,apply,confirmationToken=null}=body??{};
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!['serverId','instanceId','operationId','apply','confirmationToken'].includes(key))
  ||!serverNumber(serverId)||!guid(instanceId)||!guid(operationId)||typeof apply!=='boolean'
  ||(apply?typeof confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(confirmationToken):confirmationToken!==null))
  throw new WorldAccessError('Revisa el canal y su confirmación.',400);
 return {serverId,instanceId:instanceId.toLowerCase(),operationId:operationId.toLowerCase(),apply,confirmationToken};
}

export function studioChannelRestart(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 return studioChannelLifecycle(request,body,'restart',fetcher);
}

export function studioChannelReload(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 return studioChannelLifecycle(request,body,'reload',fetcher);
}

export function studioChannelReloadConfiguration(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 return studioChannelLifecycle(request,body,'reload-configuration',fetcher);
}

export function studioChannelStart(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 return studioChannelLifecycle(request,body,'start',fetcher);
}

export function studioChannelStop(request:Request,body:unknown,fetcher:typeof fetch=fetch){
 return studioChannelLifecycle(request,body,'stop',fetcher);
}

async function studioChannelLifecycle(request:Request,body:unknown,action:'restart'|'reload'|'reload-configuration'|'start'|'stop',fetcher:typeof fetch){
 const command=channelRestart(body),host=request.headers.get('host')?.split(':')[0];
 const power=action==='start'||action==='stop';
 const configurationReload=action==='reload'||action==='reload-configuration';
 const targetState=action==='start'?'Started':'Stopped';
 const {instanceId,...requestFields}=command;
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 const cookie=adminCookie(request.headers.get('cookie'));
 const label={'reload-configuration':'la recarga de configuración',reload:'la recarga de condiciones de Drops',restart:'el reinicio',start:'el inicio',stop:'la detención'}[action];
 const uncertain=()=>new WorldAccessError(command.apply?'OpenMU no confirmó '+label+'. Comprueba Audit History.':'OpenMU no pudo preparar '+label+'. Actualiza la lista de canales.',503);
 try{
  const upstream=await fetcher(openMuUrl(host)+'/api/studio-accounts/'+action,{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(power?{...requestFields,revision:instanceId}:command),redirect:'manual',signal:AbortSignal.timeout(45000),cache:'no-store'
  });
  if([301,302,303,307,308,401,403].includes(upstream.status))throw new WorldAccessError('Abre OpenMU e inicia sesión como Administrator.',428);
  if(upstream.status===409)throw new WorldAccessError('El canal está ocupado o cambió desde la revisión. Actualiza la lista.',409);
  if(upstream.status===400)throw new WorldAccessError('OpenMU rechazó los datos de la operación.',400);
  if(!upstream.ok)throw uncertain();
  const response:any=await upstream.json();
  const value=command.apply?response?.channel:response?.change;
  if(value?.serverId!==command.serverId||(power?value.revision!==instanceId||value.targetState!==targetState:value.instanceId!==instanceId)||!bounded(value.description,200))throw uncertain();
  if(configurationReload&&!guid(value.configurationId))throw uncertain();
  const channel={serverId:value.serverId,instanceId,description:value.description,...(configurationReload?{configurationId:value.configurationId.toLowerCase()}:{})};
  if(command.apply){
   const newInstanceId=power?response.newRevision:response.newInstanceId;
   if(response.status!=='applied'||!guid(newInstanceId)||newInstanceId.toLowerCase()===instanceId)throw uncertain();
   return {status:'applied',...channel,newInstanceId};
  }
  if(typeof response.confirmationToken!=='string'||!/^[a-f0-9]{64}$/i.test(response.confirmationToken)||!(Date.parse(response.expiresAt)>Date.now()))throw uncertain();
  return {...channel,confirmationToken:response.confirmationToken,expiresAt:response.expiresAt};
 }catch(error){if(error instanceof WorldAccessError)throw error;throw uncertain();}
}
