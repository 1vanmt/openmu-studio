// Studio sessions that survive a restart. The file keeps only a SHA-256 of each session id, so
// reading it does not give anyone a working cookie. Expired rows are dropped on load and save.
// Each session is bound to the OpenMU Administrator it was opened for (user id and a fingerprint of the
// security stamp, never a password), so Studio can end it when OpenMU no longer accepts that user.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,renameSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export type StudioPrincipal={userId:string,loginName:string,stamp:string};
export type StudioSessionVia='local'|'openmu';
/** checkedAt is the last successful check against OpenMU; it is kept in memory only, so a restart checks again. */
export type StudioSession={expires:number,user:string,via:StudioSessionVia,principal:StudioPrincipal|null,checkedAt?:number};
export const SESSION_HOURS=8;
const MAX_SESSIONS=200;
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const validPrincipal=(value:any):value is StudioPrincipal=>!!value&&typeof value==='object'&&typeof value.userId==='string'&&guid.test(value.userId)
 &&typeof value.loginName==='string'&&value.loginName.length>0&&value.loginName.length<=100&&typeof value.stamp==='string'&&/^[a-f0-9]{64}$/.test(value.stamp);
const validRow=(value:any):value is StudioSession=>!!value&&typeof value==='object'&&Number.isFinite(value.expires)
 &&typeof value.user==='string'&&value.user.length>0&&value.user.length<=100&&(value.via==='local'||value.via==='openmu')
 &&(value.principal===null||validPrincipal(value.principal))&&(value.via==='local'||value.principal!==null);
const sameLogin=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase();

export function createSessionStore(file:URL|null,{now=()=>Date.now(),generation=''}:{now?:()=>number,generation?:string}={}){
 // The generation comes from the local access: when it changes, no saved hash matches any more.
 // v2 rows carry the OpenMU principal; v1 sessions (without it) are not read again, so they all end once.
 const digest=(id:string)=>createHash('sha256').update('studio-session-v2\0'+generation+'\0'+id).digest('hex');
 const rows=new Map<string,StudioSession>();
 const path=file?fileURLToPath(file):null;
 if(path){
  try{
   const saved=JSON.parse(readFileSync(path,'utf8'));
   if(saved?.version===2&&saved.sessions&&typeof saved.sessions==='object')
    for(const [key,value] of Object.entries(saved.sessions))if(/^[a-f0-9]{64}$/.test(key)&&validRow(value)&&value.expires>now())
     rows.set(key,{expires:value.expires,user:value.user,via:value.via,principal:value.principal&&{userId:value.principal.userId,loginName:value.principal.loginName,stamp:value.principal.stamp}});
  }catch{/* no file yet or unreadable: start with no sessions */}
 }
 function save(){
  if(!path)return;
  const time=now();for(const [key,value] of rows)if(value.expires<=time)rows.delete(key);
  try{
   mkdirSync(dirname(path),{recursive:true});
   const temporary=path+'.tmp',data=JSON.stringify({version:2,sessions:Object.fromEntries([...rows].map(([key,{expires,user,via,principal}])=>[key,{expires,user,via,principal}]))});
   writeFileSync(temporary,data,{encoding:'utf8',mode:0o600});
   // Windows refuses the rename while another program (antivirus, backup) holds the file. Retry, then
   // write in place: a logout must reach the file, or the session would come back after a restart.
   let moved=false;
   for(let i=0;i<5&&!moved;i++){try{renameSync(temporary,path);moved=true;}catch{Bun.sleepSync(20);}}
   if(!moved){writeFileSync(path,data,{encoding:'utf8',mode:0o600});rmSync(temporary,{force:true});}
  }catch(error){console.warn('Sesiones de Studio: no se pudieron guardar ('+String((error as any)?.code??error)+'). Borra state/studio-sessions.json para cerrar todas las sesiones.');}
 }
 return {
  /** Opens a session and returns the cookie id (only its hash is stored). An OpenMU sign-in needs its principal. */
  create(user:string,{via,principal=null}:{via:StudioSessionVia,principal?:StudioPrincipal|null}):string{
   if(via==='openmu'&&!validPrincipal(principal))throw new Error('Una sesión de OpenMU necesita su usuario verificado.');
   if(principal&&!validPrincipal(principal))throw new Error('Usuario de OpenMU no válido.');
   const id=randomBytes(32).toString('hex');
   rows.set(digest(id),{expires:now()+SESSION_HOURS*3600000,user,via,principal:principal&&{...principal},...(principal?{checkedAt:now()}:{})});
   // Keep the newest sessions only, so repeated sign-ins cannot grow the file without bound.
   if(rows.size>MAX_SESSIONS)for(const key of [...rows.entries()].sort((a,b)=>a[1].expires-b[1].expires).slice(0,rows.size-MAX_SESSIONS).map(([key])=>key))rows.delete(key);
   save();return id;
  },
  get(id:string):StudioSession|null{
   if(!/^[a-f0-9]{64}$/.test(id))return null;
   const key=digest(id),row=rows.get(key);
   if(!row)return null;
   if(row.expires<now()){rows.delete(key);save();return null;}
   return row;
  },
  delete(id:string){if(/^[a-f0-9]{64}$/.test(id)&&rows.delete(digest(id)))save();},
  /** Records a successful check against OpenMU, binding a local session to its Administrator the first time. */
  confirm(id:string,principal:StudioPrincipal,time=now()){
   if(!/^[a-f0-9]{64}$/.test(id)||!validPrincipal(principal))return;
   const row=rows.get(digest(id));if(!row)return;
   const bind=!row.principal;
   if(row.principal&&(row.principal.userId!==principal.userId||row.principal.stamp!==principal.stamp))return;
   row.principal={...principal};row.checkedAt=time;
   if(bind)save();
  },
  /** Ends every session of an OpenMU user (by id, or by login name for a local session not bound yet). */
  revokeUser({userId,loginName}:{userId?:string|null,loginName?:string|null}):number{
   let ended=0;
   for(const [key,row] of rows){
    const match=row.principal?(!!userId&&row.principal.userId===userId.toLowerCase())||(!!loginName&&sameLogin(row.principal.loginName,loginName))
     :!!loginName&&sameLogin(row.user,loginName);
    if(match){rows.delete(key);ended++;}
   }
   if(ended)save();
   return ended;
  },
  get size(){return rows.size;},
 };
}
