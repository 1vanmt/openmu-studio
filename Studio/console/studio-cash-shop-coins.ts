import {WorldAccessError,adminCookie} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';

// Reviewed WCoin and Goblin Points changes of one exact account. OpenMU binds the
// single-use review to the balance it read (live for an online account, saved otherwise).
export const COIN_TYPES=['WCoinC','WCoinP','GoblinPoints'] as const;
export const MAX_COINS=2147483647;
const KEYS=['loginName','accountId','coinType','amount','operationId','reason','apply','confirmationToken'];
const controls=/[\u0000-\u001f\u007f-\u009f]/u;
const validGuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const validDigest=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{64}$/i.test(value);
const balance=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0&&value<=MAX_COINS;
const invalid=()=>new WorldAccessError('Los datos del ajuste de monedas no son válidos.',400);
const uncertain=()=>new WorldAccessError('OpenMU no pudo confirmar el ajuste de monedas. Comprueba Auditoría antes de repetir.',503);

export type CoinCommand={loginName:string,accountId:string,coinType:typeof COIN_TYPES[number],amount:number,operationId:string,reason:string|null,apply:boolean,confirmationToken:string|null};

export function cashShopCoinCommand(value:unknown):CoinCommand{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!KEYS.includes(key)))throw invalid();
 const {loginName,accountId,coinType,amount,operationId,reason=null,apply,confirmationToken=null}=value as Record<string,unknown>;
 if(typeof loginName!=='string'||!loginName.trim()||loginName.length>64||controls.test(loginName)||!validGuid(accountId)||!validGuid(operationId)
  ||!COIN_TYPES.includes(coinType as any)||typeof amount!=='number'||!Number.isSafeInteger(amount)||amount===0||Math.abs(amount)>MAX_COINS
  ||!(reason===null||typeof reason==='string'&&reason.length<=200&&!controls.test(reason))||typeof apply!=='boolean'
  ||(apply?!validDigest(confirmationToken):confirmationToken!==null))throw invalid();
 const note=typeof reason==='string'&&reason.trim()?reason.trim():null;
 return {loginName,accountId:accountId.toLowerCase(),coinType:coinType as CoinCommand['coinType'],amount,operationId:operationId.toLowerCase(),reason:note,apply,confirmationToken:confirmationToken as string|null};
}

function exactState(value:any,command:CoinCommand){
 if(!value||value.accountId!==command.accountId||value.loginName!==command.loginName||value.coinType!==command.coinType||typeof value.online!=='boolean'
  ||(value.online?!(Number.isInteger(value.serverId)&&value.serverId>=0&&value.serverId<=255):value.serverId!==null)||!balance(value.balance))throw uncertain();
 return {accountId:value.accountId,loginName:value.loginName,coinType:value.coinType,online:value.online,serverId:value.serverId,balance:value.balance};
}

/** Checks OpenMU's answer: the same account and coin, one balance moved by exactly the requested amount. */
export function verifyCoinChange(result:any,command:CoinCommand){
 const before=exactState(result?.change?.before,command),after=exactState(result?.change?.after,command);
 if(after.balance!==before.balance+command.amount||after.online!==before.online||after.serverId!==before.serverId)throw uncertain();
 return {before,after};
}

export async function studioCashShopCoins(request:Request,command:CoinCommand,fetcher:typeof fetch=fetch){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);}
 try{
  const response=await fetcher(new URL(openMuUrl(host)+'/api/studio-cash-shop/coins'),{method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(30000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);
  if(response.status===400||response.status===409){
   const error=await response.json().catch(()=>null) as {error?:unknown}|null;
   const detail=typeof error?.error==='string'&&error.error.length<=240?' ('+error.error+')':'';
   throw new WorldAccessError((response.status===409?'El saldo o la cuenta cambió desde la revisión, o la revisión ya se usó. No se aplicó nada; vuelve a revisarlo.':'OpenMU rechazó el ajuste: revisa la cuenta, la cantidad y los límites.')+detail,response.status);
  }
  if(!response.ok)throw uncertain();
  const result=await response.json() as any;
  const {before,after}=verifyCoinChange(result,command);
  if(command.apply){
   if(result.status!=='applied')throw uncertain();
   // saved:false means the game server holds the new balance in memory but could not save it yet; older OpenMU omits it.
   return {status:'applied',before,after,historyRecorded:result.historyRecorded===true,saved:result.saved!==false};
  }
  if(!validDigest(result?.confirmationToken)||typeof result.expiresAt!=='string'||!(Date.parse(result.expiresAt)>Date.now()))throw uncertain();
  return {before,after,confirmationToken:result.confirmationToken,expiresAt:result.expiresAt};
 }catch(error){
  if(error instanceof WorldAccessError)throw error;
  throw uncertain();
 }
}
