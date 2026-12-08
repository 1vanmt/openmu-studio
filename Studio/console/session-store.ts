// Studio sessions that survive a restart. The file keeps only a SHA-256 of each session id, so
// reading it does not give anyone a working cookie. Expired rows are dropped on load and save.
import {createHash,randomBytes} from 'node:crypto';
import {readFileSync,renameSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export type StudioSession={expires:number,user:string};
export const SESSION_HOURS=8;
const MAX_SESSIONS=200;
const validRow=(value:any):value is StudioSession=>!!value&&typeof value==='object'&&Number.isFinite(value.expires)
 &&typeof value.user==='string'&&value.user.length>0&&value.user.length<=100;

export function createSessionStore(file:URL|null,{now=()=>Date.now(),generation=''}:{now?:()=>number,generation?:string}={}){
 // The generation comes from the local access: when it changes, no saved hash matches any more.
 const digest=(id:string)=>createHash('sha256').update('studio-session-v1\0'+generation+'\0'+id).digest('hex');
 const rows=new Map<string,StudioSession>();
 const path=file?fileURLToPath(file):null;
 if(path){
  try{
   const saved=JSON.parse(readFileSync(path,'utf8'));
   if(saved?.version===1&&saved.sessions&&typeof saved.sessions==='object')
    for(const [key,value] of Object.entries(saved.sessions))if(/^[a-f0-9]{64}$/.test(key)&&validRow(value)&&value.expires>now())rows.set(key,{expires:value.expires,user:value.user});
  }catch{/* no file yet or unreadable: start with no sessions */}
 }
 function save(){
  if(!path)return;
  const time=now();for(const [key,value] of rows)if(value.expires<=time)rows.delete(key);
  try{
   mkdirSync(dirname(path),{recursive:true});
   const temporary=path+'.tmp',data=JSON.stringify({version:1,sessions:Object.fromEntries(rows)});
   writeFileSync(temporary,data,{encoding:'utf8',mode:0o600});
   // Windows refuses the rename while another program (antivirus, backup) holds the file. Retry, then
   // write in place: a logout must reach the file, or the session would come back after a restart.
   let moved=false;
   for(let i=0;i<5&&!moved;i++){try{renameSync(temporary,path);moved=true;}catch{Bun.sleepSync(20);}}
   if(!moved){writeFileSync(path,data,{encoding:'utf8',mode:0o600});rmSync(temporary,{force:true});}
  }catch(error){console.warn('Sesiones de Studio: no se pudieron guardar ('+String((error as any)?.code??error)+'). Borra state/studio-sessions.json para cerrar todas las sesiones.');}
 }
 return {
  /** Opens a session and returns the cookie id (only its hash is stored). */
  create(user:string):string{
   const id=randomBytes(32).toString('hex');
   rows.set(digest(id),{expires:now()+SESSION_HOURS*3600000,user});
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
  get size(){return rows.size;},
 };
}
