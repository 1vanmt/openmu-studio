// Pure helpers for the Studio home dashboard. They never trust a response shape blindly.
const finite=value=>typeof value==='number'&&Number.isFinite(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value:null;

export function rateLabel(value){
 return finite(value)&&value>0?'x'+(Number.isInteger(value)?value:Number(value.toFixed(2))):'—';
}

export function worldSummary(profile){
 const live=record(record(profile)?.live);
 if(!live||live.status!=='available')return null;
 return {
  experience:rateLabel(live.experienceRate),
  master:rateLabel(live.masterExperienceRate),
  maximumLevel:finite(live.maximumLevel)?live.maximumLevel:null,
  maximumMasterLevel:finite(live.maximumMasterLevel)?live.maximumMasterLevel:null,
  party:finite(live.maximumPartySize)?live.maximumPartySize:null,
 };
}

export function pageTotal(page){
 const value=record(page);
 return value&&Number.isInteger(value.total)&&value.total>=0?value.total:null;
}

// Accounts registered on the same local calendar day as `now`, newest first. OpenMU lists accounts by login name and cannot
// sort or filter by registration date, so the caller reads every page it can afford; `complete:false` means some accounts
// were never read and the counts are a lower bound.
export function recentAccounts(items,now=new Date(),limit=6,{complete=true}={}){
 if(!Array.isArray(items))return {today:0,latest:[]};
 const rows=items.filter(row=>typeof row?.loginName==='string'&&Number.isFinite(Date.parse(row?.registrationDate)))
  .map(row=>({loginName:row.loginName,id:typeof row.id==='string'?row.id:null,state:typeof row.state==='string'?row.state:'',registeredAt:new Date(row.registrationDate)}))
  .sort((a,b)=>b.registeredAt-a.registeredAt);
 const sameDay=date=>date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth()&&date.getDate()===now.getDate();
 return {today:rows.filter(row=>sameDay(row.registeredAt)).length,latest:rows.slice(0,limit),...(complete?{}:{complete:false})};
}

export function serviceSummary(maintenance){
 const services=Array.isArray(record(maintenance)?.services)?maintenance.services:[];
 const known=services.filter(row=>['running','stopped','unknown'].includes(row?.status));
 return {running:known.filter(row=>row.status==='running').length,total:known.length,services:known,
  backup:Array.isArray(maintenance?.backups)&&maintenance.backups[0]?.createdAt?maintenance.backups[0]:null};
}

/** Samples further apart than this are separate segments: Studio or OpenMU was not running in between. */
export const CHART_GAP_MS=15*60_000;

/** Points of the online-players line for a viewBox of width × height; the newest point is at the right edge. A gap in the samples breaks the line. */
export function onlineChart(history,{now=new Date(),width=320,height=72}={}){
 const value=record(history),hours=Number.isInteger(value?.hours)&&value.hours>0?value.hours:24;
 const points=Array.isArray(value?.points)?value.points.filter(row=>Number.isSafeInteger(row?.online)&&row.online>=0&&Number.isFinite(Date.parse(row?.at))):[];
 const end=now.getTime(),start=end-hours*3600_000,peak=Math.max(1,...points.map(row=>row.online));
 const inside=points.filter(row=>Date.parse(row.at)>=start).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));
 const coordinates=inside.map(row=>{
  const x=(Date.parse(row.at)-start)/(end-start)*width,y=height-row.online/peak*(height-4)-2;
  return [Math.round(x*10)/10,Math.round(y*10)/10];
 });
 const segments=[];
 inside.forEach((row,index)=>{
  if(index===0||Date.parse(row.at)-Date.parse(inside[index-1].at)>CHART_GAP_MS)segments.push([]);
  segments.at(-1).push(coordinates[index]);
 });
 // A lone sample is drawn as a dot (zero-length line with round caps), never joined to the next segment.
 const path=segments.map(segment=>segment.length>1?'M'+segment.map(point=>point.join(' ')).join(' L'):'M'+segment[0].join(' ')+' h0').join(' ');
 return {hours,peak:points.length?Math.max(...points.map(row=>row.online)):null,latest:points.at(-1)?.online??null,samples:coordinates.length,
  gaps:Math.max(0,segments.length-1),path:coordinates.length>1?path:''};
}

/** Banned accounts, temporary ones first with their end time from Studio's ledger. */
export function bannedAccounts(permanent,temporary,ledger){
 const found=(Array.isArray(record(ledger)?.items)?ledger.items:[]).filter(row=>typeof row?.accountId==='string'&&Number.isFinite(Date.parse(row?.until)));
 const ends=new Map(found.map(row=>[row.accountId.toLowerCase(),row.until])),pending=new Set(found.filter(row=>row.confirmed===false).map(row=>row.accountId.toLowerCase()));
 const rows=(page,kind)=>(Array.isArray(record(page)?.items)?page.items:[]).filter(row=>typeof row?.loginName==='string'&&typeof row?.id==='string')
  .map(row=>({loginName:row.loginName,id:row.id,kind,until:kind==='temporary'?ends.get(row.id.toLowerCase())??null:null,pending:kind==='temporary'&&pending.has(row.id.toLowerCase())}));
 const list=[...rows(temporary,'temporary').sort((a,b)=>(a.until?Date.parse(a.until):Infinity)-(b.until?Date.parse(b.until):Infinity)),...rows(permanent,'permanent')];
 return {total:(pageTotal(permanent)??0)+(pageTotal(temporary)??0),list};
}

/** OpenMU reports services without a real connection limit (for example Discord) as the largest 32-bit integer. */
export const UNLIMITED_CONNECTIONS=2147483647;

export function channelSummary(page){
 const rows=Array.isArray(record(page)?.items)?page.items:[];
 // Two rows that share an id and disagree cannot be trusted: drop every row of that id.
 const seen=new Map();
 for(const row of rows)if(Number.isInteger(row?.id)){const key=JSON.stringify([row.state,row.description,row.currentConnections,row.maximumConnections]);seen.set(row.id,seen.has(row.id)&&seen.get(row.id)!==key?null:key);}
 return rows.filter(row=>Number.isInteger(row?.id)&&typeof row?.state==='string'&&seen.get(row.id)!==null)
  .map(row=>({id:row.id,description:typeof row.description==='string'?row.description:'Server '+row.id,state:row.state,
   connections:Number.isSafeInteger(row.currentConnections)?row.currentConnections:null,maximum:Number.isSafeInteger(row.maximumConnections)&&row.maximumConnections>0&&row.maximumConnections<UNLIMITED_CONNECTIONS?row.maximumConnections:null}));
}
