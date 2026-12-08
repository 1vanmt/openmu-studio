// Why an account was banned, as the admin wrote it. OpenMU stores only the account state, so Studio
// keeps the note next to it and shows it on the account card until the account is unbanned.
import {readFileSync,renameSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

// state is the ban the note belongs to, so a note never shows on a different, later ban.
export type BanReason={reason:string,at:string,by:string,state:'Banned'|'TemporarilyBanned'};
const banStates=['Banned','TemporarilyBanned'];
export const MAX_BAN_REASON=120;
const MAX_ROWS=5000;
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A trimmed one-line note, or null when empty. Throws on control characters or a note that is too long. */
export function banReason(value:unknown):string|null{
 if(value===undefined||value===null)return null;
 if(typeof value!=='string')throw new Error('El motivo del bloqueo no es válido.');
 const text=value.replace(/\s+/g,' ').trim();
 if(!text)return null;
 if(text.length>MAX_BAN_REASON||/[\u0000-\u001f\u007f-\u009f]/.test(text))throw new Error(`Escribe un motivo de hasta ${MAX_BAN_REASON} caracteres.`);
 return text;
}

export function createBanReasons(file:URL|null,{now=()=>new Date()}:{now?:()=>Date}={}){
 const rows=new Map<string,BanReason>();
 const path=file?fileURLToPath(file):null;
 if(path){
  try{
   const saved=JSON.parse(readFileSync(path,'utf8'));
   if(saved?.version===1&&saved.reasons&&typeof saved.reasons==='object')
    for(const [id,row] of Object.entries<any>(saved.reasons))
     if(guid.test(id)&&typeof row?.reason==='string'&&typeof row.at==='string'&&typeof row.by==='string'&&banStates.includes(row.state)){try{const reason=banReason(row.reason);if(reason)rows.set(id,{reason,at:row.at,by:row.by.slice(0,100),state:row.state});}catch{}}
  }catch{/* no file yet */}
 }
 function save(){
  if(!path)return;
  try{
   mkdirSync(dirname(path),{recursive:true});
   const temporary=path+'.tmp',data=JSON.stringify({version:1,reasons:Object.fromEntries(rows)});
   writeFileSync(temporary,data,'utf8');
   try{renameSync(temporary,path);}catch{writeFileSync(path,data,'utf8');rmSync(temporary,{force:true});}
  }catch(error){console.warn('Motivos de bloqueo: no se pudieron guardar ('+String((error as any)?.code??error)+').');}
 }
 return {
  set(accountId:string,reason:string|null,by:string,state:string='Banned'){
   const id=accountId.toLowerCase();if(!guid.test(id))return;
   if(!reason||!banStates.includes(state)){if(rows.delete(id))save();return;}
   rows.delete(id);rows.set(id,{reason,at:now().toISOString(),by:by.slice(0,100),state:state as BanReason['state']});
   while(rows.size>MAX_ROWS)rows.delete(rows.keys().next().value!);
   save();
  },
  get:(accountId:string)=>rows.get(accountId.toLowerCase())??null,
  delete(accountId:string){if(rows.delete(accountId.toLowerCase()))save();},
 };
}
