// Pure helpers for the Economy page: totals over time and the holders of one Item.
export const JEWELS=['Jewel of Bless','Jewel of Soul','Jewel of Chaos','Jewel of Life','Jewel of Creation','Jewel of Guardian','Jewel of Harmony'];

// Incomplete censuses would show false drops, so trends and charts leave them out.
const valid=samples=>(Array.isArray(samples)?samples:[]).filter(row=>row?.partial!==true&&Number.isFinite(Date.parse(row?.at))&&Number.isSafeInteger(row?.zen)&&row.zen>=0)
 .sort((a,b)=>Date.parse(a.at)-Date.parse(b.at));

/**
 * Total Zen (characters plus each Vault once). Samples from before Vault Zen was counted only hold
 * character Zen, so once a sample includes the Vault, the older ones are left out instead of showing a false jump.
 */
export function totalZenReader(samples){
 const latest=valid(samples).at(-1);
 return Number.isSafeInteger(latest?.vaultZen)?row=>Number.isSafeInteger(row?.vaultZen)?row.zen:undefined:row=>row?.zen;
}
/**
 * Jewel count for one Jewel. Samples from before Packed Jewels were counted held singles only, so once the
 * latest sample counts bundles, older samples are left out instead of showing a false jump.
 */
export function jewelReader(samples,name){
 const latest=valid(samples).at(-1);
 return latest?.jewelBundles===true?row=>row?.jewelBundles===true?row.jewels?.[name]:undefined:row=>row?.jewels?.[name];
}
export const vaultZen=row=>Number.isSafeInteger(row?.vaultZen)&&row.vaultZen>=0?row.vaultZen:undefined;

/** Latest value and the change against the first sample inside the window (days) that has a value. */
export function trend(samples,read,{days=7,now=new Date()}={}){
 const rows=valid(samples).filter(row=>Number.isSafeInteger(read(row))),latest=rows.at(-1);
 if(!latest)return {latest:null,change:null,since:null};
 const start=now.getTime()-days*86400_000,first=rows.find(row=>Date.parse(row.at)>=start);
 const value=read(latest),base=first&&first!==latest?read(first):null;
 return {latest:Number.isSafeInteger(value)?value:null,change:Number.isSafeInteger(value)&&Number.isSafeInteger(base)?value-base:null,since:first&&first!==latest?first.at:null};
}

/** SVG points for one series over the last `days`; the newest sample is at the right edge. */
export function seriesChart(samples,read,{days=30,now=new Date(),width=320,height=72}={}){
 const end=now.getTime(),windowStart=end-days*86400_000;
 const rows=valid(samples).filter(row=>Date.parse(row.at)>=windowStart&&Number.isSafeInteger(read(row)));
 if(!rows.length)return {points:'',samples:0,min:null,max:null};
 // A young history fills the width instead of hugging the right edge.
 const start=Math.min(Date.parse(rows[0].at),end-3600_000);
 const values=rows.map(read),min=Math.min(...values),max=Math.max(...values),span=Math.max(1,max-min);
 const points=rows.map(row=>{const x=(Date.parse(row.at)-start)/(end-start)*width,y=height-2-(read(row)-min)/span*(height-4);return x.toFixed(1)+','+y.toFixed(1);}).join(' ');
 return {points,samples:rows.length,min,max};
}

const PLACE={Equipment:['Equipment','Equipment'],Inventory:['Inventory','Inventory'],Vault:['Vault','Vault']};
/** Table rows for the holders of one Item, with the duplicate markers the server found. */
export function holderRows(result){
 const sameId=new Set((result?.sameId??[]).flat().map(row=>row.id));
 const identical=new Set((result?.identical??[]).flat().map(row=>row.id+'|'+row.accountName+'|'+(row.characterName??'')));
 return (Array.isArray(result?.holders)?result.holders:[]).map(row=>({
  account:row.accountName,character:row.characterName,place:PLACE[row.place]?.[0]??row.place,level:row.level,
  traits:[row.excellentOptions?'Excellent':'',row.ancient?'Ancient':'',row.sockets?`Socket ×${row.sockets}`:'',row.harmony?'Harmony':''].filter(Boolean),
  flag:sameId.has(row.id)?'same':identical.has(row.id+'|'+row.accountName+'|'+(row.characterName??''))?'identical':'',
 }));
}

export function formatAmount(value,language='es'){
 if(!Number.isSafeInteger(value))return '—';
 return value.toLocaleString(language==='en'?'en':'es');
}
export function formatChange(value,language='es'){
 if(!Number.isSafeInteger(value)||value===0)return value===0?'=':'';
 return (value>0?'+':'−')+formatAmount(Math.abs(value),language);
}
