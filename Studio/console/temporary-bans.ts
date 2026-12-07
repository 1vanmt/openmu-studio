// Temporary bans that end on their own.
// OpenMU stores only the TemporarilyBanned state, so Studio keeps the end time in a small ledger
// (Studio/state, outside Git, no secrets). When a ban ends Studio lifts it with its own API key if that key
// may use accounts_set_state; otherwise with the reviewed account change of the next Administrator who opens Studio.
// The ledger entry is written before the ban is sent, so a crash never leaves a ban Studio forgot to end.
import {readFile,rename,writeFile} from 'node:fs/promises';

export type TemporaryBan={loginName:string,accountId:string,until:string,operationId:string,createdAt:string,confirmed:boolean,lastError?:string};
type Call=(tool:string,args:Record<string,unknown>)=>Promise<any>;
export type Lift=(ban:TemporaryBan)=>Promise<void>;
type Log=(entry:Record<string,unknown>)=>Promise<void>;

export const BAN_HOURS=[1,6,24,72,168,720];
const guid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const valid=(row:any):row is TemporaryBan=>typeof row?.loginName==='string'&&/^[A-Za-z0-9]{3,10}$/.test(row.loginName)&&guid(row.accountId)&&guid(row.operationId)
 &&Number.isFinite(Date.parse(row.until))&&Number.isFinite(Date.parse(row.createdAt))&&typeof row.confirmed==='boolean';

export function createTemporaryBans(file:URL,{now=()=>new Date()}:{now?:()=>Date}={}){
 let queue:Promise<unknown>=Promise.resolve();
 // Every read-modify-write runs in order, so the sweeper and a request never overwrite each other.
 function serial<T>(work:()=>Promise<T>):Promise<T>{const next=queue.then(work,work);queue=next.catch(()=>{});return next;}
 async function load():Promise<TemporaryBan[]>{
  let raw:string;
  try{raw=await readFile(file,'utf8');}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];throw error;}
  const rows=JSON.parse(raw);
  if(!Array.isArray(rows)||!rows.every(valid))throw new Error('El registro de bloqueos temporales necesita revisión.');
  return rows;
 }
 async function save(rows:TemporaryBan[]){
  const temporary=new URL(file.href+'.tmp');
  await writeFile(temporary,JSON.stringify(rows,null,1),{mode:0o600});
  await rename(temporary,file);
 }
 return {
  list:()=>serial(load),
  /** Records the end time before OpenMU applies the ban. */
  reserve:(entry:{loginName:string,accountId:string,operationId:string,hours:number})=>serial(async()=>{
   if(!BAN_HOURS.includes(entry.hours))throw new Error('Duración no permitida.');
   const rows=(await load()).filter(row=>row.accountId!==entry.accountId.toLowerCase());
   const start=now();
   rows.push({loginName:entry.loginName,accountId:entry.accountId.toLowerCase(),operationId:entry.operationId.toLowerCase(),
    until:new Date(start.getTime()+entry.hours*3600_000).toISOString(),createdAt:start.toISOString(),confirmed:false});
   await save(rows);
  }),
  confirm:(operationId:string)=>serial(async()=>{
   const rows=await load(),row=rows.find(entry=>entry.operationId===operationId.toLowerCase());
   if(row){row.confirmed=true;await save(rows);}
  }),
  /** Forgets one ban: the review was refused, or an administrator lifted it by hand. */
  drop:(match:{operationId?:string,accountId?:string})=>serial(async()=>{
   const rows=await load(),kept=rows.filter(entry=>!(match.operationId&&entry.operationId===match.operationId.toLowerCase()||match.accountId&&entry.accountId===match.accountId.toLowerCase()));
   if(kept.length!==rows.length)await save(kept);
  }),
  forAccount:(accountId:unknown)=>serial(async()=>typeof accountId==='string'?(await load()).find(entry=>entry.accountId===accountId.toLowerCase())??null:null),
  expired:()=>serial(async()=>(await load()).filter(row=>Date.parse(row.until)<=now().getTime())),
  /** Lifts every expired ban that is still in place; keeps failures for the next pass. */
  sweep:(call:Call,lift:Lift,log:Log)=>serial(async()=>{
   const rows=await load(),moment=now().getTime(),kept:TemporaryBan[]=[];
   let changed=false;
   for(const row of rows){
    if(Date.parse(row.until)>moment){kept.push(row);continue;}
    try{
     const account=await call('accounts_get',{loginName:row.loginName});
     if(String(account?.id).toLowerCase()!==row.accountId)throw new Error('La cuenta ya no coincide.');
     if(account.state==='TemporarilyBanned'){
      await lift(row);
      const after=await call('accounts_get',{loginName:row.loginName});
      if(after?.state!=='Normal')throw new Error('OpenMU no confirmó la reactivación.');
      await log({title:'Fin del bloqueo temporal de '+row.loginName,scope:'accounts',target:{loginName:row.loginName,accountId:row.accountId},status:'aplicado',operationId:row.operationId,until:row.until});
     }
     // Any other state means someone already changed the account by hand; Studio leaves it alone.
     changed=true;
    }catch(error){
     const message=String((error as Error)?.message??error).slice(0,200);
     if(row.lastError!==message){row.lastError=message;changed=true;}
     kept.push(row);
    }
   }
   if(changed)await save(kept);
   return {lifted:rows.length-kept.length,pending:kept.filter(row=>Date.parse(row.until)<=moment).length};
  }),
 };
}

/** Lifts a ban with Studio's own API key; works only when that key may use accounts_set_state. */
export function liftWithApiKey(call:Call):Lift{
 return async ban=>{await call('accounts_set_state',{loginName:ban.loginName,state:'Normal',reason:'Studio: venció el bloqueo temporal '+ban.operationId});};
}
