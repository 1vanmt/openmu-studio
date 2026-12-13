// Read-only census of every saved character: who holds which Item, possible duplicates, and economy totals.
// It reads accounts page by page and each character once; nothing is written to OpenMU.
import {readFile,writeFile,rename,mkdir,rm} from 'node:fs/promises';
import {dirname} from 'node:path';

type Call=(tool:string,args:Record<string,unknown>)=>Promise<any>;

// OpenMU allows 60 MCP requests a minute per API key, shared with the panel: the census uses at most 20.
export const CENSUS_LIMITS={accounts:5000,characters:20000,concurrency:1,pageSize:100,intervalMs:3000,retryMs:20_000,retries:3};
/** Jewels counted by the economy view (group/number). */
export const ECONOMY_JEWELS:[string,number,number][]=[
 ['Jewel of Bless',14,13],['Jewel of Soul',14,14],['Jewel of Chaos',12,15],['Jewel of Life',14,16],
 ['Jewel of Creation',14,22],['Jewel of Guardian',14,31],['Jewel of Harmony',14,42],
];

export type Holding={id:string,definitionId:string,group:number,number:number,name:string,accountName:string,characterName:string|null,
 place:'Equipment'|'Inventory'|'Vault',slot:number,level:number,excellentOptions:number,ancient:boolean,sockets:number,harmony:boolean,fingerprint:string};
/** zen is the total: characterZen (Inventory of every character) plus vaultZen (each account Vault once). */
export type Census={at:string,durationMs:number,accounts:number,characters:number,zen:number,characterZen:number,vaultZen:number,partial:string[],holdings:Holding[],
 /** Reads that failed because OpenMU was busy, restarting or unreachable: worth retrying soon. Permanent failures are not counted. */
 transientFailures?:number};

/** Short Spanish reason for a failed read; never the raw technical (English) message. `transient` means a retry is likely to work. */
export function readFailure(error:unknown):{text:string,transient:boolean}{
 const message=String((error as any)?.message??error);
 if(/\b429\b/.test(message))return {text:'OpenMU limitó las consultas',transient:true};
 if(/ECONNREFUSED|fetch failed|Unable to connect|ConnectionRefused|ConnectionClosed|socket|ECONNRESET/i.test(message))return {text:'OpenMU no respondía (¿se estaba reiniciando?)',transient:true};
 if(/TimeoutError|timed out|timeout/i.test(message))return {text:'OpenMU tardó demasiado en responder',transient:true};
 if(/\bOpenMU 5\d\d\b|\b5\d\d\b/.test(message))return {text:'OpenMU tuvo un error interno',transient:true};
 if(/\b40[13]\b/.test(message))return {text:'la clave de Studio no tiene permiso',transient:false};
 if(/not found|\b404\b/i.test(message))return {text:'ya no existe',transient:false};
 return {text:'OpenMU devolvió una respuesta que Studio no pudo usar',transient:false};
}

const neutral=(value:any)=>typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??String(value?.value??'').split('||')[0];
const list=(value:any)=>Array.isArray(value)?value:[];

/** One saved Item as a holding row. Rare Items (Excellent, Ancient, Socket, Harmony) carry a fingerprint for duplicate checks. */
export function holding(item:any,accountName:string,characterName:string|null,place:Holding['place']):Holding|null{
 if(typeof item?.id!=='string'||typeof item?.definitionId!=='string')return null;
 const current=item.currentOptions??{},advanced=item.advancedOptions??{};
 const excellentOptions=Number.isInteger(current.excellentOptions)?current.excellentOptions:0;
 const ancient=list(advanced.ancientSets).length>0,sockets=list(advanced.socketOptions).length,harmony=list(advanced.harmonyOptions).length>0;
 const rare=excellentOptions>0||ancient||sockets>0||harmony;
 const fingerprint=rare?JSON.stringify([item.definitionId,item.level??0,current.skill===true,current.luck===true,current.optionLevel??0,excellentOptions,
  list(advanced.ancientSets).map((s:any)=>s?.id??s).sort(),list(advanced.ancientBonusOptions).map((s:any)=>s?.id??s).sort(),
  list(advanced.harmonyOptions).map((s:any)=>[s?.id??s,s?.level??null]),list(advanced.socketOptions).map((s:any)=>s?.id??s)]):'';
 return {id:item.id.toLowerCase(),definitionId:item.definitionId.toLowerCase(),group:Number(item.group),number:Number(item.number),name:neutral(item.name)||'',accountName,characterName,
  place,slot:Number.isInteger(item.itemSlot)?item.itemSlot:-1,level:Number.isInteger(item.level)?item.level:0,excellentOptions,ancient,sockets,harmony,fingerprint};
}

async function pool<T,R>(rows:T[],size:number,work:(row:T)=>Promise<R>){
 const out:R[]=new Array(rows.length);let next=0;
 await Promise.all(Array.from({length:Math.min(size,rows.length)},async()=>{while(next<rows.length){const i=next++;out[i]=await work(rows[i]);}}));
 return out;
}

/** Reads every account and character. Accounts or characters that fail to read are listed in `partial`, never guessed. */
export async function runCensus(rawCall:Call,{now=()=>Date.now(),sleep=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms))}:{now?:()=>number,sleep?:(ms:number)=>Promise<void>}={}):Promise<Census>{
 const started=now(),partial:string[]=[],accounts:string[]=[];let transientFailures=0;let firstTotal:number|null=null,lastTotal:number|null=null;
 // Paced and retried on 429 so a census never takes the panel's whole request budget.
 let last=-Infinity;
 const call:Call=async(tool,args)=>{
  for(let attempt=0;;attempt++){
   const wait=last+CENSUS_LIMITS.intervalMs-now();if(wait>0)await sleep(wait);
   last=now();
   try{return await rawCall(tool,args);}
   catch(error:any){if(attempt>=CENSUS_LIMITS.retries||!/\b429\b/.test(String(error?.message??error)))throw error;await sleep(CENSUS_LIMITS.retryMs);}
  }
 };
 for(let offset=0;offset<CENSUS_LIMITS.accounts;offset+=CENSUS_LIMITS.pageSize){
  const page=await call('accounts_search',{text:'',offset,limit:CENSUS_LIMITS.pageSize});
  const rows=list(page?.items).map((row:any)=>row?.loginName).filter((name:any)=>typeof name==='string'&&name);
  // Pages can shift while accounts are created or deleted: never read an account twice.
  for(const name of rows)if(!accounts.includes(name))accounts.push(name);
  if(offset===0&&Number.isInteger(page?.total))firstTotal=page.total;
  lastTotal=Number.isInteger(page?.total)?page.total:lastTotal;
  if(rows.length<CENSUS_LIMITS.pageSize||!Number.isInteger(page?.total)||accounts.length>=page.total)break;
 }
 if(accounts.length>=CENSUS_LIMITS.accounts)partial.push(`Solo se leyeron las primeras ${CENSUS_LIMITS.accounts} cuentas.`);
 if(firstTotal!==null&&lastTotal!==null&&firstTotal!==lastTotal)partial.push('Se crearon o borraron cuentas durante el censo; puede faltar alguna.');
 const pairs:[string,string][]=[],seenCharacters=new Set<string>();let capped=false;
 const details=await pool(accounts,CENSUS_LIMITS.concurrency,async name=>{try{return await call('accounts_get',{loginName:name});}catch(error:any){const why=readFailure(error);if(why.transient)transientFailures++;partial.push(`Cuenta ${name}: no se pudo leer (${why.text}).`);return null;}});
 details.forEach((detail,i)=>{for(const c of list(detail?.characters)){
  if(typeof c?.name!=='string'||!c.name||seenCharacters.has(c.name.toLowerCase()))continue;
  if(pairs.length>=CENSUS_LIMITS.characters){capped=true;continue;}
  seenCharacters.add(c.name.toLowerCase());pairs.push([accounts[i],c.name]);
 }});
 if(capped)partial.push(`Solo se leyeron los primeros ${CENSUS_LIMITS.characters} personajes.`);
 const holdings:Holding[]=[],vaults=new Set<string>(),unknownVaults=new Set<string>();let characterZen=0,vaultZen=0,characters=0,vaultMoneyMissing=false;
 await pool(pairs,CENSUS_LIMITS.concurrency,async([accountName,characterName])=>{
  let saved:any;
  try{saved=await call('characters_get',{characterName});}catch(error:any){const why=readFailure(error);if(why.transient)transientFailures++;partial.push(`Personaje ${characterName}: no se pudo leer (${why.text}).`);return;}
  characters++;
  if(Number.isSafeInteger(saved?.money)&&saved.money>0)characterZen+=saved.money;
  for(const item of list(saved?.inventory)){const row=holding(item,accountName,characterName,item?.equipped===true?'Equipment':'Inventory');if(row)holdings.push(row);}
  // The Vault belongs to the account: count it once, from the first character that shows it.
  const vaultId=saved?.storageIdentity?.vaultId;
  if(Array.isArray(saved?.vault)&&typeof vaultId!=='string'&&!unknownVaults.has(accountName)&&unknownVaults.add(accountName))partial.push(`Vault de ${accountName}: OpenMU no indicó su identidad; no se contó.`);
  if(Array.isArray(saved?.vault)&&typeof vaultId==='string'&&!vaults.has(vaultId)){
   vaults.add(vaultId);
   // Vault Zen belongs to the account as well: counted with its Items, once per Vault.
   if(Number.isSafeInteger(saved?.vaultMoney)&&saved.vaultMoney>=0)vaultZen+=saved.vaultMoney;
   else if(saved?.vaultMoney!==null)vaultMoneyMissing=true;
   for(const item of saved.vault){const row=holding(item,accountName,null,'Vault');if(row)holdings.push(row);}
  }
 });
 if(vaultMoneyMissing)partial.push('OpenMU no devolvió el Zen de algún Vault; el total no lo incluye. Actualiza OpenMU.');
 return {at:new Date(started).toISOString(),durationMs:now()-started,accounts:accounts.length,characters,zen:characterZen+vaultZen,characterZen,vaultZen,partial,holdings,...(transientFailures?{transientFailures}:{})};
}

/** Holders of one Item definition, with exact-copy (same id) and identical rare Item warnings. */
export function itemHolders(census:Census,definitionId:string){
 const rows=census.holdings.filter(row=>row.definitionId===definitionId);
 const byId=new Map<string,Holding[]>(),byPrint=new Map<string,Holding[]>();
 for(const row of rows){
  byId.set(row.id,[...(byId.get(row.id)??[]),row]);
  if(row.fingerprint)byPrint.set(row.fingerprint,[...(byPrint.get(row.fingerprint)??[]),row]);
 }
 const sameId=[...byId.values()].filter(group=>group.length>1);
 // Identical rare Items in different places are suspicious, not proof: the same drop can roll the same Options.
 const identical=[...byPrint.values()].filter(group=>new Set(group.map(row=>row.characterName??'vault:'+row.accountName)).size>1);
 const owners=new Set(rows.map(row=>row.accountName));
 return {at:census.at,partial:census.partial,total:rows.length,accounts:owners.size,
  holders:rows.sort((a,b)=>a.accountName.localeCompare(b.accountName)||String(a.characterName).localeCompare(String(b.characterName))||a.slot-b.slot),
  sameId,identical};
}

/**
 * The census reads characters over minutes, so an Item that moved between two reads looks like a copy.
 * Before reporting the same id in two places, read those holders again (at most `limit` reads).
 */
export async function recheckSameId(result:ReturnType<typeof itemHolders>,call:Call,limit=10){
 if(!result.sameId.length)return {...result,moved:[] as Holding[][]};
 const reads=new Map<string,any>(),confirmed:Holding[][]=[],moved:Holding[][]=[];
 const read=async(row:Holding)=>{
  const key=row.characterName??'vault:'+row.accountName;
  if(!reads.has(key)){
   if(reads.size>=limit)return null;
   let saved:any=null;
   try{
    if(row.characterName)saved=await call('characters_get',{characterName:row.characterName});
    else{const account=await call('accounts_get',{loginName:row.accountName});const first=list(account?.characters)[0]?.name;saved=first?await call('characters_get',{characterName:first}):null;}
   }catch{}
   reads.set(key,saved);
  }
  return reads.get(key);
 };
 for(const group of result.sameId){
  let still=0,unknown=false;
  for(const row of group){
   const saved=await read(row);if(!saved){unknown=true;continue;}
   const items=row.place==='Vault'?list(saved.vault):list(saved.inventory);
   if(items.some((item:any)=>String(item?.id).toLowerCase()===row.id))still++;
  }
  (still>=2||unknown?confirmed:moved).push(group);
 }
 return {...result,sameId:confirmed,moved};
}

/** Packed Jewels (group 12) hold (level + 1) × 10 single Jewels, as OpenMU's unpacking does. */
export const PACKED_JEWELS:Record<string,number>={'Jewel of Bless':30,'Jewel of Soul':31,'Jewel of Chaos':141,'Jewel of Life':136,'Jewel of Creation':137,'Jewel of Guardian':138,'Jewel of Harmony':140};
export const packedPieces=(level:number)=>(Math.min(Math.max(Math.trunc(level)||0,0),2)+1)*10;

export function economySample(census:Census){
 const jewels:Record<string,number>={};
 for(const [name,group,number] of ECONOMY_JEWELS)jewels[name]=census.holdings.filter(row=>row.group===group&&row.number===number).length+census.holdings.filter(row=>row.group===12&&row.number===PACKED_JEWELS[name]).reduce((sum,row)=>sum+packedPieces(row.level),0);
 return {at:census.at,accounts:census.accounts,characters:census.characters,zen:census.zen,characterZen:census.characterZen,vaultZen:census.vaultZen,jewels,jewelBundles:true,partial:census.partial.length>0};
}

/** Economy samples kept on disk; at most one per hour and 90 days. */
export function createEconomyHistory(path:string){
 let queue=Promise.resolve();
 async function load(){
  try{const data=JSON.parse(await readFile(path,'utf8'));return Array.isArray(data?.samples)?data.samples:[];}
  catch(error:any){if(error?.code==='ENOENT')return [];try{await rename(path,path+'.corrupt');}catch{}return [];}
 }
 return {
  read:load,
  append(sample:ReturnType<typeof economySample>){
   const run=queue.then(async()=>{
    const at=Date.parse(sample.at),keep=(await load()).filter((row:any)=>Date.parse(row?.at)>at-90*86400_000);
    const last=keep.at(-1);if(last&&at-Date.parse(last.at)<3600_000)keep.pop();
    keep.push(sample);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path+'.tmp',JSON.stringify({schemaVersion:1,samples:keep}));await rename(path+'.tmp',path);
   });
   queue=run.catch(()=>{});return run;
  },
 };
}

/** Census persistence: the last census survives a Studio restart. Larger than the cap it is not written (the next run rebuilds it). */
export const CENSUS_FILE_LIMIT=16*1024*1024;
const text=(value:unknown,max=200)=>typeof value==='string'&&value.length<=max;
const count=(value:unknown)=>Number.isSafeInteger(value)&&(value as number)>=0;
function validHolding(row:any){
 return row&&typeof row==='object'&&text(row.id,64)&&text(row.definitionId,64)&&Number.isInteger(row.group)&&Number.isInteger(row.number)&&text(row.name)&&text(row.accountName,32)
  &&(row.characterName===null||text(row.characterName,32))&&['Equipment','Inventory','Vault'].includes(row.place)&&Number.isInteger(row.slot)&&Number.isInteger(row.level)
  &&Number.isInteger(row.excellentOptions)&&typeof row.ancient==='boolean'&&Number.isInteger(row.sockets)&&typeof row.harmony==='boolean'&&text(row.fingerprint,2000);
}
export function validCensus(value:any):value is Census{
 return !!value&&typeof value==='object'&&text(value.at,40)&&Number.isFinite(Date.parse(value.at))&&count(value.durationMs)&&count(value.accounts)&&count(value.characters)
  &&count(value.zen)&&count(value.characterZen)&&count(value.vaultZen)&&Array.isArray(value.partial)&&value.partial.length<=5000&&value.partial.every((row:unknown)=>text(row,400))
  &&Array.isArray(value.holdings)&&value.holdings.length<=200000&&value.holdings.every(validHolding)&&(value.transientFailures===undefined||count(value.transientFailures));
}
export async function loadCensus(path:string):Promise<Census|null>{
 let raw:string;
 try{raw=await readFile(path,'utf8');}catch(error:any){if(error?.code!=='ENOENT')console.warn('Censo guardado ilegible; se ignora.');return null;}
 try{const data=JSON.parse(raw);if(data?.schemaVersion===1&&validCensus(data.census))return data.census;}catch{}
 try{await rename(path,path+'.corrupt');}catch{}
 console.warn('Censo guardado no válido; se guardó aparte como .corrupt.');
 return null;
}
export async function saveCensus(path:string,census:Census){
 const body=JSON.stringify({schemaVersion:1,census});
 if(body.length>CENSUS_FILE_LIMIT){
  // Do not leave an older census on disk: after a restart it would be shown as the latest one.
  await rm(path,{force:true}).catch(()=>{});
  console.warn('Censo demasiado grande para guardarlo; se quit� el censo guardado anterior.');
  return false;
 }
 await mkdir(dirname(path),{recursive:true});
 await writeFile(path+'.tmp',body);await rename(path+'.tmp',path);
 return true;
}

/** Retry policy: complete censuses repeat every 6 hours; one cut short by a restarting OpenMU is retried after 10 minutes, at most 3 retries in a row. */
export const CENSUS_SCHEDULE={firstMs:30_000,intervalMs:6*3600_000,retryMs:10*60_000,maxRetries:3};
/** A census worth retrying soon: some reads failed for reasons that usually pass (OpenMU busy, restarting, slow). */
export const needsRetry=(census:Census|null)=>!census||census.partial.length>0&&(census.transientFailures??0)>0;
/** Milliseconds until the next run. `failures` is how many runs in a row ended incomplete or failed; `failed` is whether the last run threw. */
export function censusDelay(census:Census|null,failures:number,now:number,failed=false){
 const s=CENSUS_SCHEDULE;
 const finished=census?Date.parse(census.at)+census.durationMs:null;
 if(finished===null)return failures===0?s.firstMs:failures<=s.maxRetries?s.retryMs:s.intervalMs;
 if((failed||needsRetry(census))&&failures<=s.maxRetries)return failed?s.retryMs:Math.max(s.firstMs,finished+s.retryMs-now);
 return Math.max(s.firstMs,finished+s.intervalMs-now);
}

/** Runs the census when due and schedules the next run; `after` is called whenever a run ends (scheduled or manual). */
export function createCensusScheduler({run,current,now=()=>Date.now(),timers=globalThis}:{run:()=>Promise<unknown>,current:()=>Census|null,now?:()=>number,timers?:{setTimeout:(fn:()=>void,ms:number)=>any,clearTimeout:(handle:any)=>void}}){
 let handle:any=null,failures=0,failed=false;
 const arm=()=>{
  timers.clearTimeout(handle);
  handle=timers.setTimeout(()=>{run().catch(()=>{});},censusDelay(current(),failures,now(),failed));
 };
 return {
  start:arm,
  after(ok:boolean){
   failed=!ok;
   failures=!ok||needsRetry(current())?failures+1:0;
   arm();
  },
  stop(){timers.clearTimeout(handle);},
  get failures(){return failures;},
 };
}
