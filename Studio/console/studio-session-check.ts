// Every Studio session belongs to an OpenMU Administrator. Studio's own writes to the game use its API key,
// so the Studio cookie alone would keep working after OpenMU deletes, demotes or resets that user. Before
// each write, and at most every minute for reads, Studio asks OpenMU (api/studio-session, with the browser's
// admin cookie) who the session is, and ends it when OpenMU answers with another user, another security
// stamp, or a refusal. Studio stores only the user id and a fingerprint of the stamp, never a password.
import {adminCookie} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {validPrincipal,type StudioPrincipal,type StudioSession} from './session-store';
import type {OpenMuSignIn,SecondFactor} from './openmu-sign-in';

export type OpenMuSessionCheck={kind:'valid',principal:StudioPrincipal}|{kind:'signedOut'|'forbidden'|'unavailable'|'unsupported'};
export type SessionCheck=(cookieHeader:string|null)=>Promise<OpenMuSessionCheck>;
export const READ_RECHECK_MS=60_000;
const control=/[\u0000-\u001f\u007f-\u009f]/u;

/** Only the OpenMU admin cookie is forwarded. Without one, OpenMU is still asked, to tell "signed out" from "down". */
export async function checkOpenMuSession(cookieHeader:string|null,{fetcher=fetch,timeoutMs=8000}:{fetcher?:typeof fetch,timeoutMs?:number}={}):Promise<OpenMuSessionCheck>{
 let cookie:string|null=null;
 try{cookie=adminCookie(cookieHeader);}catch{cookie=null;}
 let response:Response;
 try{
  response=await fetcher(openMuUrl()+'/api/studio-session',{method:'GET',headers:cookie?{Cookie:cookie}:{},redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(timeoutMs)});
 }catch{return {kind:'unavailable'};}
 if(response.status===403)return {kind:cookie?'forbidden':'signedOut'};
 if([301,302,303,307,308,401].includes(response.status))return {kind:'signedOut'};
 if(response.status===404||response.status===405)return {kind:'unsupported'};
 if(response.status!==200)return {kind:'unavailable'};
 let value:any;
 try{value=await response.json();}catch{return {kind:'unavailable'};}
 const principal={userId:typeof value?.userId==='string'?value.userId.toLowerCase():'',loginName:value?.loginName,stamp:value?.stamp};
 if(value?.administrator!==true||!validPrincipal(principal)||control.test(principal.loginName))return {kind:'unavailable'};
 return {kind:'valid',principal};
}

/** Builds the Cookie header a browser would send after these Set-Cookie headers (for the check right after a sign-in). */
export function cookieHeaderFrom(setCookies:string[]):string{
 return setCookies.map(header=>header.split(';',1)[0].trim()).filter(Boolean).join('; ');
}

export const sameLogin=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();

/** Whether the principal OpenMU returned may hold this session: the same user and stamp, or for a local session not bound yet, the configured Administrator. */
export function principalMatches(row:Pick<StudioSession,'user'|'principal'>,principal:StudioPrincipal):boolean{
 return row.principal?row.principal.userId===principal.userId&&row.principal.stamp===principal.stamp:sameLogin(row.user,principal.loginName);
}

export type SessionDecision=
 |{ok:true,principal?:StudioPrincipal}
 |{ok:false,revoke:boolean,status:number,code:'sessionEnded'|'openMuReconnect'|'openMuUnavailable'|'openMuOutdated',error:string};

const ended=():SessionDecision=>({ok:false,revoke:true,status:401,code:'sessionEnded',
 error:'Tu sesión de Studio terminó: OpenMU ya no reconoce a ese Administrator (usuario, rol, contraseña o doble factor cambiados). Vuelve a entrar.'});

/**
 * Decides whether a request may use this Studio session.
 * - Writes always ask OpenMU; reads ask when the last successful check is older than a minute.
 * - A refusal, another user or another stamp ends the session.
 * - When OpenMU cannot tell (signed out, down, outdated), writes wait; reads continue only while OpenMU is down,
 *   and for the local emergency access, which must work without OpenMU.
 * - emergencyWrite lets the local access start OpenMU while it is down (nothing else can change the game then).
 */
export async function verifyStudioSession(row:StudioSession,{write,emergencyWrite=false,cookieHeader,now,check,readRecheckMs=READ_RECHECK_MS}:
 {write:boolean,emergencyWrite?:boolean,cookieHeader:string|null,now:number,check:SessionCheck,readRecheckMs?:number}):Promise<SessionDecision>{
 if(!write&&row.principal&&row.checkedAt!==undefined&&now-row.checkedAt<readRecheckMs)return {ok:true};
 const result=await check(cookieHeader);
 if(result.kind==='valid')return principalMatches(row,result.principal)?{ok:true,principal:result.principal}:ended();
 if(result.kind==='forbidden')return ended();
 if(row.via==='local'&&(!write||emergencyWrite&&result.kind==='unavailable'))return {ok:true};
 if(!write&&result.kind==='unavailable')return {ok:true};
 if(result.kind==='signedOut')return {ok:false,revoke:false,status:428,code:'openMuReconnect',
  error:'Conecta de nuevo tu sesión de OpenMU como Administrator: Studio la comprueba antes de cada cambio.'};
 if(result.kind==='unsupported')return {ok:false,revoke:false,status:503,code:'openMuOutdated',
  error:'Esta versión de OpenMU no permite comprobar la sesión de Studio. Actualiza OpenMU con el parche de Studio.'};
 return {ok:false,revoke:false,status:503,code:'openMuUnavailable',error:'OpenMU no responde, así que Studio no puede comprobar tu sesión. Vuelve a intentarlo cuando OpenMU esté activo.'};
}

export type PasswordSignIn=(loginName:string,password:string,options?:{secondFactor?:SecondFactor|null})=>Promise<OpenMuSignIn>;

/**
 * The local emergency access signs in to OpenMU with the password saved in state/local.json. When OpenMU
 * refuses it (usually because the password was changed in OpenMU), Studio pauses 15 minutes after the first
 * refusal and stops after the second, until Studio restarts with an updated file: each try counts toward
 * OpenMU's lockout of that user.
 */
export function createLocalSignIn(signIn:PasswordSignIn,{now=()=>Date.now(),pauseMs=15*60_000,maxMisses=2,warn=(text:string)=>console.warn(text)}:
 {now?:()=>number,pauseMs?:number,maxMisses?:number,warn?:(text:string)=>void}={}){
 const state={misses:0,pausedUntil:0,stale:false};
 return {
  async signIn(loginName:string,password:string,secondFactor:SecondFactor|null=null):Promise<OpenMuSignIn>{
   if(state.stale||state.pausedUntil>now())return {status:'staleLocalPassword',cookies:[]};
   const result=await signIn(loginName,password,{secondFactor});
   if(result.status==='mismatch'||result.status==='lockedOut'){
    state.misses++;
    if(state.misses>=maxMisses)state.stale=true;else state.pausedUntil=now()+pauseMs;
    warn(`Studio: OpenMU rechazó la contraseña de state/local.json (${state.misses}/${maxMisses}). `+(state.stale?'No se volverá a probar hasta reiniciar Studio con el archivo actualizado.':'Se vuelve a probar en 15 minutos.'));
    return {status:result.status==='lockedOut'?'lockedOut':'staleLocalPassword',cookies:[]};
   }
   if(result.status==='connected'){state.misses=0;state.pausedUntil=0;}
   return result;
  },
  /** The saved password is known to be old (it was changed through Studio): do not try it again. */
  markStale(){state.stale=true;},
  get stale(){return state.stale||state.pausedUntil>now();},
 };
}
