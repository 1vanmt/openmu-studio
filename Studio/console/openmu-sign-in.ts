// Signs the Studio user in to the OpenMU admin panel with one password, so World, Shops and
// the other Administrator tools work without a second login page. OpenMU must offer its
// loopback-only endpoint (OpenMU/studio-openmu.patch); older builds answer 404 and Studio
// falls back to the separate OpenMU login.
import {openMuPort,openMuUrl} from './openmu-endpoint';

// twoFactor: an older OpenMU that cannot take the code here. twoFactorCode: send the authenticator or recovery
// code with the password again. twoFactorInvalid: that code was wrong. twoFactorSetup: OpenMU requires a second
// factor that this user has not set up yet (its own login page leads through the setup).
// staleLocalPassword: Studio stopped trying the password saved in state/local.json after OpenMU refused it.
export type OpenMuSignInStatus='connected'|'mismatch'|'twoFactor'|'twoFactorCode'|'twoFactorInvalid'|'twoFactorSetup'|'notAdministrator'|'lockedOut'|'unsupported'|'unavailable'|'staleLocalPassword';
export type OpenMuSignIn={status:OpenMuSignInStatus,cookies:string[]};
export type SecondFactor={code:string,recovery:boolean};

/** The code as the user typed it: spaces and dashes are dropped, like OpenMU's login page does. Null when absent or malformed. */
export function secondFactorFrom(body:any):SecondFactor|null{
 if(body?.code===undefined||body?.code===null||body?.code==='')return null;
 if(typeof body.code!=='string')return null;
 const code=body.code.replace(/[\s-]/g,'');
 if(!/^[A-Za-z0-9]{6,32}$/.test(code))return null;
 return {code,recovery:body.recovery===true};
}

const endpoint=openMuUrl()+'/auth/local-password';
const baseAdminCookie='OpenMU.AdminPanel.Auth';

export function adminCookieName(suffix=process.env.OPENMU_ADMIN_COOKIE_SUFFIX??''):string{
 if(suffix&&!/^[A-Za-z0-9]{1,24}$/.test(suffix))throw new Error('OPENMU_ADMIN_COOKIE_SUFFIX no es válido.');
 return suffix?baseAdminCookie+'.'+suffix:baseAdminCookie;
}

/** Keep only the admin cookie (and its chunks); drop Domain so it stays host-only. */
export function adminSetCookies(headers:string[],name=adminCookieName()):string[]{
 const allowed=new RegExp('^'+name.replaceAll('.','\\.')+'(C[1-9][0-9]*)?$');
 return headers.filter(header=>{const cookie=header.split(';',1)[0],i=cookie.indexOf('=');return i>0&&allowed.test(cookie.slice(0,i).trim());})
  .map(header=>header.split(';').map(part=>part.trim()).filter(part=>part&&!/^domain=/i.test(part)).join('; '));
}

/** True when the browser already sends an OpenMU admin cookie (a session Studio must not replace). */
export function hasAdminCookie(cookieHeader:string|null):boolean{
 let name:string;try{name=adminCookieName();}catch{return false;}
 return (cookieHeader??'').split(';').some(part=>{const cookie=part.trim();return cookie.startsWith(name+'=')&&cookie.length>name.length+1;});
}

/** Expire chunks the browser holds that the new cookie no longer uses, or world-bridge rejects the set. */
export function staleChunkCookies(cookieHeader:string|null,fresh:string[]):string[]{
 let name:string;try{name=adminCookieName();}catch{return [];}
 const kept=new Set(fresh.map(cookie=>cookie.split('=',1)[0]));
 const chunk=new RegExp('^'+name.replaceAll('.','\\.')+'C[1-9][0-9]*$');
 return (cookieHeader??'').split(';').map(part=>part.trim().split('=',1)[0]).filter(cookie=>chunk.test(cookie)&&!kept.has(cookie))
  .map(cookie=>cookie+'=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
}

/** Expire the admin cookie together with the Studio session. */
export function clearAdminCookies(cookieHeader:string|null,name?:string):string[]{
 if(name===undefined){try{name=adminCookieName();}catch{return [];}}
 const allowed=new RegExp('^'+name.replaceAll('.','\\.')+'(C[1-9][0-9]*)?$');
 const names=new Set([name]);
 for(const part of (cookieHeader??'').split(';')){const cookie=part.trim(),i=cookie.indexOf('=');if(i>0&&allowed.test(cookie.slice(0,i)))names.add(cookie.slice(0,i));}
 return [...names].map(cookie=>cookie+'=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
}

export async function openMuPasswordSignIn(loginName:string,password:string,{fetcher=fetch,timeoutMs=8000,secondFactor=null}:{fetcher?:typeof fetch,timeoutMs?:number,secondFactor?:SecondFactor|null}={}):Promise<OpenMuSignIn>{
 if(!loginName||!password||loginName.length>100||password.length>512)return {status:'mismatch',cookies:[]};
 let response:Response;
 try{
  const body=secondFactor?{loginName,password,twoFactorCode:secondFactor.code,isRecoveryCode:secondFactor.recovery}:{loginName,password};
  response=await fetcher(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),redirect:'manual',signal:AbortSignal.timeout(timeoutMs)});
 }catch{return {status:'unavailable',cookies:[]};}
 if(response.status===401||response.status===409){
  // OpenMU builds with the second factor step say which one it is; older builds send no body.
  let answer:unknown=null;
  try{answer=(await response.json() as any)?.secondFactor;}catch{}
  if(response.status===401)return {status:answer==='invalid'?'twoFactorInvalid':'mismatch',cookies:[]};
  return {status:answer==='required'?'twoFactorCode':answer==='setup'?'twoFactorSetup':'twoFactor',cookies:[]};
 }
 if(response.status===204){
  let cookies:string[];
  try{cookies=adminSetCookies(response.headers.getSetCookie?.()??[]);}catch{return {status:'unavailable',cookies:[]};}
  return cookies.length?{status:'connected',cookies}:{status:'unavailable',cookies:[]};
 }
 return {status:response.status===401?'mismatch':response.status===409?'twoFactor':response.status===403?'notAdministrator':response.status===423?'lockedOut':response.status===404||response.status===405?'unsupported':'unavailable',cookies:[]};
}

export const openMuSignInMessage:Record<OpenMuSignInStatus,string>={
 connected:'Sesión de OpenMU conectada.',
 mismatch:'OpenMU no aceptó ese usuario y contraseña. Usa un usuario Administrator de OpenMU.',
 twoFactor:'Tu usuario de OpenMU necesita doble factor: entra o configúralo desde la página de OpenMU.',
 twoFactorCode:'Escribe el código de tu app de autenticación (o un código de recuperación).',
 twoFactorInvalid:'OpenMU no aceptó ese código. Escribe el código actual de tu app de autenticación.',
 twoFactorSetup:'OpenMU exige doble factor y tu usuario todavía no lo tiene: configúralo desde la página de OpenMU.',
 notAdministrator:'Ese usuario de OpenMU no es Administrator. Studio necesita un Administrator para estas herramientas.',
 lockedOut:'OpenMU bloqueó temporalmente ese usuario por intentos fallidos. Espera unos minutos.',
 unsupported:'Esta versión de OpenMU no permite el acceso único. Entra desde la página de OpenMU.',
 unavailable:`OpenMU no responde en 127.0.0.1:${openMuPort}. Inícialo y vuelve a intentar.`,
 staleLocalPassword:'OpenMU no acepta la contraseña de AdminPassword guardada en state/local.json. Si cambiaste tu contraseña de OpenMU, actualiza ese archivo y reinicia Studio. Hasta entonces Studio no vuelve a probarla, para no bloquear tu usuario.',
};
