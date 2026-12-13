// Why an account was banned, as the admin wrote it. OpenMU stores only the account state, so Studio
// keeps the note next to it and shows it on the account card until the account is unbanned.
import {readFileSync,renameSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

// state is the ban the note belongs to, so a note never shows on a different, later ban.
// operationId is the Audit History id of the ban that wrote the note (null for notes saved before it was recorded).
export type BanReason={reason:string,at:string,by:string,state:'Banned'|'TemporarilyBanned',operationId:string|null};
// A staged change: a ban with its note, or an unban (reason null, state Normal) that clears the old note.
type Staged={accountId:string,reason:string|null,by:string,state:BanReason['state']|'Normal'};
const banStates=['Banned','TemporarilyBanned'];
export const MAX_BAN_REASON=120;
const MAX_ROWS=5000,MAX_STAGED=20;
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

/**
 * The note to show for an account in this state. A temporary ban shows only the note written for that very ban
 * (same Audit History id); a note for another kind of ban is never shown.
 */
export function noteForAccount(note:BanReason|null,state:unknown,ban:{operationId?:string}|null):BanReason|null{
 if(!note||note.state!==state)return null;
 if(note.state==='TemporarilyBanned'&&(!ban||(note.operationId&&ban.operationId?.toLowerCase()!==note.operationId)))return null;
 return note;
}

export function createBanReasons(file:URL|null,{now=()=>new Date()}:{now?:()=>Date}={}){
 const rows=new Map<string,BanReason>(),staged=new Map<string,Staged>();
 const path=file?fileURLToPath(file):null;
 if(path){
  try{
   const saved=JSON.parse(readFileSync(path,'utf8'));
   if(saved?.version===1&&saved.reasons&&typeof saved.reasons==='object')
    for(const [id,row] of Object.entries<any>(saved.reasons))
     if(guid.test(id)&&typeof row?.reason==='string'&&typeof row.at==='string'&&typeof row.by==='string'&&banStates.includes(row.state)){try{const reason=banReason(row.reason);if(reason)rows.set(id,{reason,at:row.at,by:row.by.slice(0,100),state:row.state,operationId:guid.test(row.operationId)?row.operationId:null});}catch{}}
   if(saved?.version===1&&saved.staged&&typeof saved.staged==='object')
    for(const [operationId,row] of Object.entries<any>(saved.staged))
     if(guid.test(operationId)&&guid.test(row?.accountId)&&typeof row.by==='string'&&[...banStates,'Normal'].includes(row.state)){{let reason:string|null=null;try{reason=banReason(row.reason);}catch{}staged.set(operationId,{accountId:row.accountId,reason:row.state==='Normal'?null:reason,by:row.by.slice(0,100),state:row.state});}}
  }catch{/* no file yet */}
 }
 function save(){
  if(!path)return;
  try{
   mkdirSync(dirname(path),{recursive:true});
   const temporary=path+'.tmp',data=JSON.stringify({version:1,reasons:Object.fromEntries(rows),staged:Object.fromEntries(staged)});
   writeFileSync(temporary,data,'utf8');
   try{renameSync(temporary,path);}catch{writeFileSync(path,data,'utf8');rmSync(temporary,{force:true});}
  }catch(error){console.warn('Motivos de bloqueo: no se pudieron guardar ('+String((error as any)?.code??error)+').');}
 }
 return {
  set(accountId:string,reason:string|null,by:string,state:string='Banned',operationId:string|null=null){
   const id=accountId.toLowerCase();if(!guid.test(id))return;
   if(!reason||!banStates.includes(state)){if(rows.delete(id))save();return;}
   rows.delete(id);rows.set(id,{reason,at:now().toISOString(),by:by.slice(0,100),state:state as BanReason['state'],operationId:operationId&&guid.test(operationId.toLowerCase())?operationId.toLowerCase():null});
   while(rows.size>MAX_ROWS)rows.delete(rows.keys().next().value!);
   save();
  },
  /**
   * Keeps the note of a ban that is about to be applied. If OpenMU's answer is lost, the note waits here until
   * the outcome is confirmed in Audit History (commit) or the operation is known to have failed (discard).
   */
  stage(operationId:string,accountId:string,reason:string|null,by:string,state:string){
   const key=operationId.toLowerCase(),id=accountId.toLowerCase();
   if(!guid.test(key)||!guid.test(id)||![...banStates,'Normal'].includes(state))return;
   staged.delete(key);staged.set(key,{accountId:id,reason:state==='Normal'?null:reason,by:by.slice(0,100),state:state as Staged['state']});
   while(staged.size>MAX_STAGED)staged.delete(staged.keys().next().value!);
   save();
  },
  /** Applies the staged change once OpenMU confirms that exact operation. Returns whether there was one. */
  commit(operationId:string){
   const key=operationId.toLowerCase(),entry=staged.get(key);
   if(!entry)return false;
   staged.delete(key);
   this.set(entry.accountId,entry.reason,entry.by,entry.state,key);
   return true;
  },
  discard(operationId:string){if(staged.delete(operationId.toLowerCase()))save();},
  get:(accountId:string)=>rows.get(accountId.toLowerCase())??null,
  delete(accountId:string){if(rows.delete(accountId.toLowerCase()))save();},
  /** Deletes the note only if it was written before `cutoff` (the moment a read of the account began): a stale read must not erase a newer ban's note. */
  deleteBefore(accountId:string,cutoff:Date){
   const key=accountId.toLowerCase(),row=rows.get(key);
   if(row&&Date.parse(row.at)<cutoff.getTime()){rows.delete(key);save();return true;}
   return false;
  },
 };
}
