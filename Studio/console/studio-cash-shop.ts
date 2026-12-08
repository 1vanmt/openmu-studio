import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';

type View='catalog'|'balances';
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const controls=/[\u0000-\u001f\u007f-\u009f]/u;
const loginNeeded=()=>new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);
const unavailable=()=>new WorldAccessError('No se pudo consultar Cash Shop en OpenMU.',503);

export function cashShopQuery(view:View,params:URLSearchParams){
 const allowed=view==='catalog'?['offset','text','onSale']:['loginName','accountId'];
 const invalid=()=>new WorldAccessError('Los datos de la consulta de Cash Shop son inválidos.',400);
 for(const key of params.keys())if(!allowed.includes(key)||params.getAll(key).length!==1)throw invalid();

 if(view==='balances'){
  const loginName=params.get('loginName'),accountId=params.get('accountId');
  if(!loginName?.trim()||loginName.length>64||controls.test(loginName)||!accountId||!guid.test(accountId)||accountId===zero)throw invalid();
  return new URLSearchParams({loginName,accountId:accountId.toLowerCase()});
 }

 const offset=params.get('offset')??'0',text=params.get('text')?.trim()??'',onSale=params.get('onSale');
 if(!/^(?:0|[1-9][0-9]{0,5})$/.test(offset)||Number(offset)>100000||text.length>100||controls.test(text)
  ||(onSale!==null&&onSale!=='true'&&onSale!=='false'))throw invalid();
 return new URLSearchParams({offset,...(text?{text}:{}),...(onSale===null?{}:{onSale})});
}

export async function studioCashShopRead(request:Request,view:View,params:URLSearchParams,fetcher:typeof fetch=fetch){
 const query=cashShopQuery(view,params);
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw loginNeeded();}
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-cash-shop/'+view);
  url.search=query.toString();
  const response=await fetcher(url,{headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw loginNeeded();
  if(view==='balances'&&response.status===404)throw new WorldAccessError('La cuenta seleccionada ya no coincide.',404);
  if(response.status===400)throw new WorldAccessError('OpenMU rechazó los datos de la consulta.',400);
  if(!response.ok)throw unavailable();
  const result=await response.json() as Record<string,unknown>;
  if(!result||typeof result!=='object'||Array.isArray(result))throw unavailable();
  if(view==='balances'&&(result.loginName!==query.get('loginName')||result.accountId!==query.get('accountId')||!Array.isArray(result.grants)))throw unavailable();
  if(view==='catalog'&&(result.offset!==Number(query.get('offset'))||!Array.isArray(result.packages)))throw unavailable();
  return result;
 }catch(error){
  if(error instanceof WorldAccessError)throw error;
  throw unavailable();
 }
}
