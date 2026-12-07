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
