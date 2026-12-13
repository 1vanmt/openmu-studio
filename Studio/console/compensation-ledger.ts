// Server-side record of compensation deliveries, so a second browser (or a cleared localStorage) cannot
// pay the same reward to the same target twice. Keyed by campaign id (the reward) + target (character or account).
// A claim is written BEFORE sending; it is released only when the send certainly did not happen.
import {readFileSync,renameSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

export const LEDGER_BLOCK_MS=24*3600_000;
export const LEDGER_KEEP_MS=7*24*3600_000;
export const LEDGER_MAX_ENTRIES=5000;
export type LedgerState='claimed'|'delivered';
export type LedgerEntry={campaign:string,target:string,state:LedgerState,at:number};
const CAMPAIGN=/^(zen:[0-9]{1,10}|coins:(wcoinc|wcoinp|goblinpoints):[0-9]{1,10}|item:[0-9a-f-]{8,40}:[0-9]{1,2})$/;
const TARGET=/^(character|account):[a-z0-9]{3,10}$/;
export const validCampaign=(value:unknown):value is string=>typeof value==='string'&&CAMPAIGN.test(value);
export const validTarget=(value:unknown):value is string=>typeof value==='string'&&TARGET.test(value);

export class LedgerRefusal extends Error{constructor(message:string,readonly status:number,readonly at?:number){super(message);}}

export function createCompensationLedger(file:URL|null,now=()=>Date.now()){
 const path=file?fileURLToPath(file):null,rows=new Map<string,LedgerEntry>();
 const key=(campaign:string,target:string)=>campaign+'|'+target;
 if(path){
  try{
   const saved=JSON.parse(readFileSync(path,'utf8'));
   if(saved?.version===1&&Array.isArray(saved.entries))for(const row of saved.entries)
    if(validCampaign(row?.campaign)&&validTarget(row?.target)&&['claimed','delivered'].includes(row?.state)&&Number.isFinite(row?.at)&&row.at>now()-LEDGER_KEEP_MS)
     rows.set(key(row.campaign,row.target),{campaign:row.campaign,target:row.target,state:row.state,at:row.at});
  }catch{/* no file yet: start empty */}
 }
 function save(){
  const time=now();
  for(const [id,row] of rows)if(row.at<=time-LEDGER_KEEP_MS)rows.delete(id);
  // Bounded: drop the oldest delivered rows first, never a claim that may still be in flight.
  if(rows.size>LEDGER_MAX_ENTRIES)for(const [id,row] of [...rows].sort((a,b)=>(a[1].state===b[1].state?0:a[1].state==='delivered'?-1:1)||a[1].at-b[1].at).slice(0,rows.size-LEDGER_MAX_ENTRIES))rows.delete(id);
  if(!path)return;
  mkdirSync(dirname(path),{recursive:true});
  const temporary=path+'.tmp',data=JSON.stringify({version:1,entries:[...rows.values()]});
  writeFileSync(temporary,data,{encoding:'utf8',mode:0o600});
  let moved=false;
  for(let i=0;i<5&&!moved;i++){try{renameSync(temporary,path);moved=true;}catch{Bun.sleepSync(20);}}
  if(!moved){writeFileSync(path,data,{encoding:'utf8',mode:0o600});rmSync(temporary,{force:true});}
 }
 const blocking=(row?:LedgerEntry)=>!!row&&row.at>now()-LEDGER_BLOCK_MS;
 return {
  /** Rows of one campaign that still block a second delivery. */
  list(campaign:string):LedgerEntry[]{return [...rows.values()].filter(row=>row.campaign===campaign&&blocking(row)).slice(0,500).map(row=>({...row}));},
  /** Writes the claim before anything is sent. A blocking row for the same target is refused. */
  claim(campaign:string,target:string){
   const existing=rows.get(key(campaign,target));
   if(blocking(existing))throw new LedgerRefusal('Esta entrega ya se registró para este destino. Comprueba Historial antes de repetir. / This delivery is already recorded for this target. Check History before repeating.',409,existing!.at);
   rows.set(key(campaign,target),{campaign,target,state:'claimed',at:now()});save();
  },
  confirm(campaign:string,target:string){
   const existing=rows.get(key(campaign,target));
   if(!existing)throw new LedgerRefusal('No hay una reserva para confirmar. / There is no claim to confirm.',404);
   rows.set(key(campaign,target),{...existing,state:'delivered',at:now()});save();
  },
  /** Only a claim that certainly did not reach OpenMU can be released. */
  release(campaign:string,target:string){
   const existing=rows.get(key(campaign,target));
   if(existing?.state==='claimed'){rows.delete(key(campaign,target));save();}
  },
 };
}
export type CompensationLedger=ReturnType<typeof createCompensationLedger>;

const BODY=['campaign','target'];
/** Routes /api/studio-compensation/*; returns null for any other path. Writes need an Administrator (checked by requireAdmin). */
export async function handleCompensationLedger(request:Request,url:URL,ctx:{ledger:CompensationLedger,json:(value:unknown,status?:number)=>Response,previewMode?:boolean,requireAdmin:()=>Promise<void>}):Promise<Response|null>{
 const PREFIX='/api/studio-compensation/';
 if(!url.pathname.startsWith(PREFIX))return null;
 const action=url.pathname.slice(PREFIX.length);
 try{
  if(request.method==='GET'&&action==='ledger'){
   const campaign=url.searchParams.get('campaign');
   if(!validCampaign(campaign))return ctx.json({error:'Campaña no válida. / Invalid campaign.'},400);
   return ctx.json({entries:ctx.ledger.list(campaign).map(({target,state,at})=>({target,state,at}))});
  }
  if(request.method!=='POST'||!['claim','confirm','release'].includes(action))return ctx.json({error:'Operación no disponible.'},404);
  if(ctx.previewMode)return ctx.json({error:'Esta versión de prueba permite consultar.'},403);
  const body:any=await request.json().catch(()=>null);
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==BODY.length||!BODY.every(k=>Object.hasOwn(body,k))||!validCampaign(body.campaign)||!validTarget(body.target))return ctx.json({error:'Solicitud no válida. / Invalid request.'},400);
  await ctx.requireAdmin();
  if(action==='claim')ctx.ledger.claim(body.campaign,body.target);
  else if(action==='confirm')ctx.ledger.confirm(body.campaign,body.target);
  else{ctx.ledger.release(body.campaign,body.target);console.info('Compensation ledger: claim released by an Administrator for',body.campaign,body.target);}
  return ctx.json({ok:true});
 }catch(error){
  if(error instanceof LedgerRefusal)return ctx.json({error:error.message,...(error.at?{at:error.at}:{})},error.status);
  const status=Number((error as any)?.status);
  if(status===428||status===403||status===401)return ctx.json({error:(error as Error).message},status);
  return ctx.json({error:'No se pudo registrar la entrega. / The delivery could not be recorded.'},503);
 }
}
