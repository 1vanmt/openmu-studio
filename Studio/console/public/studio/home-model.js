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

// Accounts registered on the same local calendar day as `now`, newest first.
export function recentAccounts(items,now=new Date(),limit=6){
 if(!Array.isArray(items))return {today:0,latest:[]};
 const rows=items.filter(row=>typeof row?.loginName==='string'&&Number.isFinite(Date.parse(row?.registrationDate)))
  .map(row=>({loginName:row.loginName,id:typeof row.id==='string'?row.id:null,state:typeof row.state==='string'?row.state:'',registeredAt:new Date(row.registrationDate)}))
  .sort((a,b)=>b.registeredAt-a.registeredAt);
 const sameDay=date=>date.getFullYear()===now.getFullYear()&&date.getMonth()===now.getMonth()&&date.getDate()===now.getDate();
 return {today:rows.filter(row=>sameDay(row.registeredAt)).length,latest:rows.slice(0,limit)};
}

export function serviceSummary(maintenance){
 const services=Array.isArray(record(maintenance)?.services)?maintenance.services:[];
 const known=services.filter(row=>['running','stopped','unknown'].includes(row?.status));
 return {running:known.filter(row=>row.status==='running').length,total:known.length,services:known,
  backup:Array.isArray(maintenance?.backups)&&maintenance.backups[0]?.createdAt?maintenance.backups[0]:null};
}

/** Points of the online-players line for a viewBox of width × height; the newest point is at the right edge. */
export function onlineChart(history,{now=new Date(),width=320,height=72}={}){
 const value=record(history),hours=Number.isInteger(value?.hours)&&value.hours>0?value.hours:24;
 const points=Array.isArray(value?.points)?value.points.filter(row=>Number.isSafeInteger(row?.online)&&row.online>=0&&Number.isFinite(Date.parse(row?.at))):[];
 const end=now.getTime(),start=end-hours*3600_000,peak=Math.max(1,...points.map(row=>row.online));
 const coordinates=points.filter(row=>Date.parse(row.at)>=start).map(row=>{
  const x=(Date.parse(row.at)-start)/(end-start)*width,y=height-row.online/peak*(height-4)-2;
  return [Math.round(x*10)/10,Math.round(y*10)/10];
 });
 return {hours,peak:points.length?Math.max(...points.map(row=>row.online)):null,latest:points.at(-1)?.online??null,samples:coordinates.length,
  path:coordinates.length>1?'M'+coordinates.map(point=>point.join(' ')).join(' L'):''};
}

/** Banned accounts, temporary ones first with their end time from Studio's ledger. */
export function bannedAccounts(permanent,temporary,ledger){
 const ends=new Map((Array.isArray(record(ledger)?.items)?ledger.items:[]).filter(row=>typeof row?.accountId==='string'&&Number.isFinite(Date.parse(row?.until))).map(row=>[row.accountId.toLowerCase(),row.until]));
 const rows=(page,kind)=>(Array.isArray(record(page)?.items)?page.items:[]).filter(row=>typeof row?.loginName==='string'&&typeof row?.id==='string')
  .map(row=>({loginName:row.loginName,id:row.id,kind,until:kind==='temporary'?ends.get(row.id.toLowerCase())??null:null}));
 const list=[...rows(temporary,'temporary').sort((a,b)=>(a.until?Date.parse(a.until):Infinity)-(b.until?Date.parse(b.until):Infinity)),...rows(permanent,'permanent')];
 return {total:(pageTotal(permanent)??0)+(pageTotal(temporary)??0),list};
}

export function channelSummary(page){
 const rows=Array.isArray(record(page)?.items)?page.items:[];
 return rows.filter(row=>Number.isInteger(row?.id)&&typeof row?.state==='string')
  .map(row=>({id:row.id,description:typeof row.description==='string'?row.description:'Server '+row.id,state:row.state,
   connections:Number.isSafeInteger(row.currentConnections)?row.currentConnections:null,maximum:Number.isSafeInteger(row.maximumConnections)?row.maximumConnections:null}));
}
