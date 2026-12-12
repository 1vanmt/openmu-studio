// Temporary bans that end on their own.
// OpenMU stores only the TemporarilyBanned state, so Studio keeps the end time in a small ledger
// (Studio/state, outside Git, no secrets). When a ban ends Studio lifts it with its own API key if that key
// may use accounts_set_state; otherwise with the reviewed account change of the next Administrator who opens Studio.
// The ledger entry is written before the ban is sent, so a crash never leaves a ban Studio forgot to end.
import {readFile,rename,writeFile} from 'node:fs/promises';

export type TemporaryBan={loginName:string,accountId:string,until:string,operationId:string,createdAt:string,confirmed:boolean,lastError?:string};
/** What the list endpoint shows: `confirmed` is false while the ban is only reserved and OpenMU has not been checked. */
export const publicBan=(row:TemporaryBan)=>({loginName:row.loginName,accountId:row.accountId,until:row.until,createdAt:row.createdAt,confirmed:row.confirmed===true,lastError:row.lastError??null});
type Call=(tool:string,args:Record<string,unknown>)=>Promise<any>;
export type Lift=(ban:TemporaryBan)=>Promise<void>;
type Log=(entry:Record<string,unknown>)=>Promise<void>;

export const BAN_HOURS=[1,6,24,72,168,720];
const guid=(value:unknown)=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const valid=(row:any):row is TemporaryBan=>typeof row?.loginName==='string'&&/^[A-Za-z0-9]{3,10}$/.test(row.loginName)&&guid(row.accountId)&&guid(row.operationId)
 &&Number.isFinite(Date.parse(row.until))&&Number.isFinite(Date.parse(row.createdAt))&&typeof row.confirmed==='boolean';

export function createTemporaryBans(file:URL,{now=()=>new Date()}:{now?:()=>Date}={}){
 let queue:Promise<unknown>=Promise.resolve(),sweeping=false;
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
 const forget=(operationId:string)=>serial(async()=>{const rows=await load(),kept=rows.filter(row=>row.operationId!==operationId);if(kept.length!==rows.length)await save(kept);});
 const note=(operationId:string,message:string)=>serial(async()=>{const rows=await load(),row=rows.find(entry=>entry.operationId===operationId);if(row&&row.lastError!==message){row.lastError=message;await save(rows);}});
 return {
  list:()=>serial(load),
  /** Records the end time before OpenMU applies the ban. */
  reserve:(entry:{loginName:string,accountId:string,operationId:string,hours:number,until?:string})=>serial(async()=>{
   if(!BAN_HOURS.includes(entry.hours))throw new Error('Duración no permitida.');
   const rows=(await load()).filter(row=>row.accountId!==entry.accountId.toLowerCase());
   const start=now();
   rows.push({loginName:entry.loginName,accountId:entry.accountId.toLowerCase(),operationId:entry.operationId.toLowerCase(),
    until:entry.until&&Number.isFinite(Date.parse(entry.until))?new Date(entry.until).toISOString():new Date(start.getTime()+entry.hours*3600_000).toISOString(),createdAt:start.toISOString(),confirmed:false});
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
  /**
   * Lifts every expired ban that is still in place and forgets bans someone already lifted by hand.
   * OpenMU is never called while the ledger queue is held: the lift may wait for the operation journal,
   * and requests hold the journal while they wait for the ledger.
   */
  sweep:async(call:Call,lift:Lift,log:Log)=>{
   if(sweeping)return {lifted:0,forgotten:0,pending:0,skipped:true};
   sweeping=true;
   try{
    const rows=await serial(load),moment=now().getTime();
    let lifted=0,forgotten=0,pending=0;
    for(const row of rows){
     const expired=Date.parse(row.until)<=moment;
     if(!expired&&!row.confirmed)continue;
     try{
      const account=await call('accounts_get',{loginName:row.loginName});
      if(String(account?.id).toLowerCase()!==row.accountId)throw new Error('La cuenta ya no coincide.');
      if(account.state==='TemporarilyBanned'){
       if(!expired)continue;
       // The row may have been dropped (a manual unban) while OpenMU answered.
       if(!(await serial(load)).some(entry=>entry.operationId===row.operationId))continue;
       await lift(row);
       const after=await call('accounts_get',{loginName:row.loginName});
       if(after?.state!=='Normal')throw new Error('OpenMU no confirmó la reactivación.');
       await log({title:'Fin del bloqueo temporal de '+row.loginName,scope:'accounts',target:{loginName:row.loginName,accountId:row.accountId},status:'aplicado',operationId:row.operationId,until:row.until});
       lifted++;
      }else forgotten++;
      // Any other state means the ban already ended (by Studio or by hand); a later ban is not Studio's to lift.
      await forget(row.operationId);
     }catch(error){
      if(expired)pending++;
      await note(row.operationId,String((error as Error)?.message??error).slice(0,200));
     }
    }
    return {lifted,forgotten,pending};
   }finally{sweeping=false;}
  },
 };
}

/** Lifts a ban with Studio's own API key (needs accounts_set_state). OpenMU changes nothing unless the account is still TemporarilyBanned. */
export function liftWithApiKey(call:Call):Lift{
 return async ban=>{await call('accounts_set_state',{loginName:ban.loginName,state:'Normal',expectedState:'TemporarilyBanned',reason:'Studio: venció el bloqueo temporal '+ban.operationId});};
}
