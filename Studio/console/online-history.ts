// Players online over time for the Home page. Studio samples the count every few minutes and keeps
// seven days in Studio/state (outside Git). The samples are counts only: no account or character names.
import {readFile,rename,writeFile} from 'node:fs/promises';

export type OnlineSample={at:string,online:number};
const KEEP_MS=7*24*3600_000,SPACING_MS=4*60_000;
const valid=(row:any):row is OnlineSample=>typeof row?.at==='string'&&Number.isFinite(Date.parse(row.at))&&Number.isSafeInteger(row.online)&&row.online>=0;

export function createOnlineHistory(file:URL,{now=()=>new Date()}:{now?:()=>Date}={}){
 let queue:Promise<unknown>=Promise.resolve();
 function serial<T>(work:()=>Promise<T>):Promise<T>{const next=queue.then(work,work);queue=next.catch(()=>{});return next;}
 async function load():Promise<OnlineSample[]>{
  try{const rows=JSON.parse(await readFile(file,'utf8'));if(Array.isArray(rows))return rows.filter(valid);}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];}
  // Keep an unreadable file aside instead of overwriting it with the next sample.
  await rename(file,new URL(file.href+'.corrupt')).catch(()=>{});
  console.warn('Historial de jugadores en línea ilegible; se guardó aparte como .corrupt.');
  return [];
 }
 return {
  /** Adds one sample unless the last one is too recent; drops samples older than seven days. */
  record:(online:number)=>serial(async()=>{
   if(!Number.isSafeInteger(online)||online<0)throw new Error('Cuenta de jugadores no válida.');
   const moment=now().getTime(),rows=(await load()).filter(row=>moment-Date.parse(row.at)<=KEEP_MS);
   const last=rows.at(-1);
   if(last&&moment-Date.parse(last.at)<SPACING_MS)return false;
   rows.push({at:new Date(moment).toISOString(),online});
   const temporary=new URL(file.href+'.tmp');
   await writeFile(temporary,JSON.stringify(rows));
   await rename(temporary,file);
   return true;
  }),
  read:(hours:number)=>serial(async()=>{
   const span=Math.max(1,Math.min(168,Math.floor(hours)||24))*3600_000,moment=now().getTime();
   const points=(await load()).filter(row=>moment-Date.parse(row.at)<=span);
   return {hours:span/3600_000,points,peak:points.reduce((max,row)=>Math.max(max,row.online),0)};
  }),
 };
}
