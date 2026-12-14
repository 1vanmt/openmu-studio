import {WorldAccessError,adminCookie} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {cashShopProductBody,cashShopProductCommand,verifyCashShopProductChange} from './public/studio/cash-shop-product-model.js';

const uncertain=()=>new WorldAccessError('OpenMU no pudo confirmar el producto de Cash Shop. Comprueba Auditoría antes de repetir. / OpenMU could not confirm the Cash Shop product. Check Audit before repeating.',503);

/** Forwards one reviewed product addition or deletion to OpenMU's fixed loopback route and verifies the exact result. */
export async function studioCashShopProduct(request:Request,value:unknown,fetcher:typeof fetch=fetch){
 const command=cashShopProductCommand(value);
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 let result:unknown;
 try{
  const response=await fetcher(openMuUrl(host)+'/api/studio-cash-shop/product',{method:'POST',
   headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},body:JSON.stringify(cashShopProductBody(command)),
   redirect:'manual',signal:AbortSignal.timeout(30000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);
  if(response.status===409){
   const reason=await response.json().catch(()=>null) as any;
   throw new WorldAccessError(typeof reason?.error==='string'&&reason.error.length<=300?reason.error:'El paquete cambió. Actualiza el catálogo.',409);
  }
  if(response.status===400)throw new WorldAccessError('OpenMU rechazó los valores del producto. / OpenMU rejected the product values.',400);
  if(!response.ok)throw uncertain();
  result=await response.json();
 }catch(error){
  if(error instanceof WorldAccessError)throw error;
  throw uncertain();
 }
 try{return verifyCashShopProductChange(result,command);}catch{throw uncertain();}
}
