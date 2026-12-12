// Launcher start/stop results and automatic temporary-ban lifts are written to logs/console-actions.jsonl but live nowhere else.
// This reads a bounded tail of that file and keeps only a fixed set of fields, so nothing else in the log (paths, tokens) is ever exposed.
import {open} from 'node:fs/promises';

export type SystemActivity={kind:'launcher',when:string,action:'start'|'stop'|'restart',outcome:string,user:string}
 |{kind:'ban-lift',when:string,loginName:string,accountId:string|null,until:string|null};

const TAIL_BYTES=256*1024,MAX_ROWS=30;
const OUTCOMES=['started','stopped','restarted','failed','timeout','still_running','ports_busy'];
const time=(value:unknown)=>typeof value==='string'&&value.length<=40&&Number.isFinite(Date.parse(value))?value:null;
const short=(value:unknown,max:number)=>typeof value==='string'&&value.length>0&&value.length<=max?value:null;

/** One log line as an activity row, or null for any other kind of line (Studio operations are shown by the journal). */
export function systemActivityRow(line:any):SystemActivity|null{
 if(!line||typeof line!=='object')return null;
 const when=time(line.time);
 if(!when)return null;
 if(line.scope==='server'&&['start','stop','restart'].includes(line.action)&&OUTCOMES.includes(line.status)){
  return {kind:'launcher',when,action:line.action,outcome:line.status,user:short(line.user,64)??'—'};
 }
 // The ban-lift entry has no journal id: journal operations are written to the same file with an id and are listed elsewhere.
 if(line.scope==='accounts'&&line.id===undefined&&typeof line.title==='string'&&line.title.startsWith('Fin del bloqueo temporal')&&line.status==='aplicado'){
  const loginName=short(line.target?.loginName,10);
  if(!loginName||!/^[A-Za-z0-9]{1,10}$/.test(loginName))return null;
  return {kind:'ban-lift',when,loginName,accountId:short(line.target?.accountId,64),until:time(line.until)};
 }
 return null;
}

/** The newest rows first, from the last 256 KB of the file. A missing or unreadable file is an empty list. */
export async function readSystemActivity(file:URL|string,limit=MAX_ROWS):Promise<SystemActivity[]>{
 let handle;
 try{
  handle=await open(file,'r');
  const {size}=await handle.stat();
  const start=Math.max(0,size-TAIL_BYTES),buffer=Buffer.alloc(size-start);
  await handle.read(buffer,0,buffer.length,start);
  let lines=buffer.toString('utf8').split('\n');
  if(start>0)lines=lines.slice(1);
  const rows:SystemActivity[]=[];
  for(const line of lines){
   if(!line.trim())continue;
   let parsed:any;try{parsed=JSON.parse(line);}catch{continue;}
   const row=systemActivityRow(parsed);if(row)rows.push(row);
  }
  return rows.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when)).slice(0,Math.min(limit,MAX_ROWS));
 }catch{return [];}
 finally{await handle?.close().catch(()=>{});}
}
