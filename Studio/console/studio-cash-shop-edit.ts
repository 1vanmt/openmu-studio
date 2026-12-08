import {WorldAccessError,adminCookie} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';

const validGuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const validDigest=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
const validSequence=(value:unknown)=>typeof value==='number'&&Number.isInteger(value)&&value>=0&&value<=2147483647;
const invalid=()=>new WorldAccessError('Los datos del editor de Cash Shop no coinciden.',400);
const uncertain=()=>new WorldAccessError('OpenMU no pudo confirmar Cash Shop. Comprueba Auditoría antes de repetir.',503);

function exactTarget(value:any){
 const {catalogId,packageId,productId=null}=value;
 if(!validGuid(catalogId)||!validGuid(packageId)||(productId!==null&&!validGuid(productId)))throw invalid();
 return {catalogId:catalogId.toLowerCase(),packageId:packageId.toLowerCase(),productId:productId?.toLowerCase()??null};
}

export function cashShopEditCommand(value:unknown){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!['catalogId','packageId','productId','operationId','fingerprint','isForSale','price','apply','confirmationToken'].includes(key)))throw invalid();
 const raw=value as Record<string,unknown>;
 const {operationId,fingerprint,isForSale,price,apply,confirmationToken=null}=raw;
 if(!validGuid(operationId)||!validDigest(fingerprint)||typeof isForSale!=='boolean'||typeof apply!=='boolean'
  ||!(price===null||validSequence(price))||(apply?!validDigest(confirmationToken):confirmationToken!==null))throw invalid();
 return {...exactTarget(raw),operationId:operationId.toLowerCase(),fingerprint:fingerprint.toUpperCase(),isForSale,price,apply,confirmationToken};
}

function exactState(value:any,target:ReturnType<typeof exactTarget>){
 if(!value||value.catalogId!==target.catalogId||value.packageId!==target.packageId||value.productId!==target.productId
  ||typeof value.name!=='string'||value.name.length>256||!validSequence(value.packageSequence)
  ||!['WCoinC','WCoinP','GoblinPoints'].includes(value.coinType)||typeof value.isBundle!=='boolean'||typeof value.isForSale!=='boolean'
  ||(value.productId===null?(value.priceSequence!==null||value.productSequence!==null):value.isBundle||!validSequence(value.priceSequence)||!validSequence(value.productSequence))
  ||(value.isBundle||value.productId!==null?typeof value.price!=='number'||!Number.isInteger(value.price)||value.price< -2147483648||value.price>2147483647:value.price!==null)
  ||!validDigest(value.fingerprint))throw uncertain();
 return {...target,packageSequence:value.packageSequence,name:value.name,coinType:value.coinType,isBundle:value.isBundle,priceSequence:value.priceSequence,
  productSequence:value.productSequence,price:value.price,isForSale:value.isForSale,fingerprint:value.fingerprint.toUpperCase()};
}

export async function studioCashShopEdit(request:Request,body:URLSearchParams|unknown,fetcher:typeof fetch=fetch){
 const reading=body instanceof URLSearchParams;
 const params=reading?body as URLSearchParams:null;
 if(params&&[...params.keys()].some(key=>!['catalogId','packageId','productId'].includes(key)||params.getAll(key).length!==1))throw invalid();
 const command=reading?null:cashShopEditCommand(body);
 const target=params?exactTarget({catalogId:params.get('catalogId'),packageId:params.get('packageId'),productId:params.get('productId')}):exactTarget(command);
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-cash-shop/edit');
  if(reading)url.search=new URLSearchParams({catalogId:target.catalogId,packageId:target.packageId,...(target.productId?{productId:target.productId}:{})}).toString();
  const response=await fetcher(url,{method:reading?'GET':'POST',headers:reading?{Cookie:cookie}:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:reading?undefined:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(30000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);
  if(response.status===409)throw new WorldAccessError('La entrada cambió o es ambigua. Actualiza el catálogo antes de volver a revisar.',409);
  if(response.status===400)throw new WorldAccessError('El cambio está incompleto, ya se revisó o no permite entregar el Item.',400);
  if(!response.ok)throw uncertain();
  const result=await response.json() as any;
  if(!command)return exactState(result,target);
  const before=exactState(result?.change?.before,target),after=exactState(result?.change?.after,target);
  if(before.fingerprint!==command.fingerprint||after.fingerprint===before.fingerprint||after.price!==command.price||after.isForSale!==command.isForSale
   ||['packageSequence','name','coinType','isBundle','priceSequence','productSequence'].some(key=>before[key]!==after[key]))throw uncertain();
  if(command.apply){
   if(result.status!=='applied')throw uncertain();
   return {status:'applied',before,after};
  }
  if(!validDigest(result?.confirmationToken)||typeof result.expiresAt!=='string'||!(Date.parse(result.expiresAt)>Date.now()))throw uncertain();
  return {before,after,confirmationToken:result.confirmationToken,expiresAt:result.expiresAt};
 }catch(error){
  if(error instanceof WorldAccessError)throw error;
  throw uncertain();
 }
}
