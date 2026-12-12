// Global search for the Ctrl K dialog: accounts, characters and Item definitions in one bounded read.
// Every lookup is read-only and capped so one keystroke never fans out to more than a few calls.

type Call=(tool:string,args:Record<string,unknown>)=>Promise<any>;
type CatalogItem={name:string,group:number,number:number};

// OpenMU matches the text against login names, e-mails and character names but returns only accounts, so characters are found by
// reading the matching accounts. One search fetches FETCH_LIMIT accounts and reads at most READ_BUDGET of them (the request budget
// is shared with the panel); accounts that matched only through a character name are read first, because their character is the hit.
const ACCOUNT_LIMIT=8,CHARACTER_LIMIT=12,ITEM_LIMIT=8,FETCH_LIMIT=30,READ_BUDGET=8;
export const folded=(value:unknown)=>String(value??'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
const neutral=(value:any)=>typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??String(value?.value??'').split('||')[0];
const level=(character:any)=>character?.attributes?.find?.((entry:any)=>entry?.name==='Level')?.value;

export function searchQuery(value:unknown){
 const query=String(value??'').trim().slice(0,60);
 return query.length>=2?query:'';
}

/** Ranks names that start with the query before names that only contain it. */
function ranked<T>(rows:T[],name:(row:T)=>string,query:string,limit:number){
 const needle=folded(query);
 return rows.map(row=>({row,at:folded(name(row)).indexOf(needle)})).filter(entry=>entry.at>=0)
  .sort((a,b)=>(a.at===0?0:1)-(b.at===0?0:1)||name(a.row).length-name(b.row).length||name(a.row).localeCompare(name(b.row)))
  .slice(0,limit).map(entry=>entry.row);
}

export async function globalSearch(value:unknown,call:Call,items:()=>Promise<CatalogItem[]>){
 const query=searchQuery(value);
 if(!query)return {query,accounts:[],characters:[],items:[],accountsTotal:0};
 const [found,catalog]=await Promise.all([
  call('accounts_search',{text:query,offset:0,limit:FETCH_LIMIT}),
  items().then(rows=>({rows,failed:false}),()=>({rows:[] as CatalogItem[],failed:true})),
 ]);
 const matched=(Array.isArray(found?.items)?found.items:[]).filter((row:any)=>typeof row?.loginName==='string'&&row.loginName)
  .map((row:any)=>({loginName:row.loginName,id:typeof row.id==='string'?row.id:null,state:typeof row.state==='string'?row.state:'',
   byCharacter:!folded(row.loginName).includes(folded(query))&&!folded(row.eMail??row.email).includes(folded(query))}));
 const accounts=matched.slice(0,ACCOUNT_LIMIT).map(({byCharacter,...account})=>account);
 const order=[...matched.filter(row=>row.byCharacter),...matched.filter(row=>!row.byCharacter)];
 const reading=order.slice(0,READ_BUDGET);
 const details=await Promise.all(reading.map(async(account:any)=>{try{return await call('accounts_get',{loginName:account.loginName});}catch{return null;}}));
 const characters:any[]=[];
 details.forEach((detail,index)=>{
  for(const character of Array.isArray(detail?.characters)?detail.characters:[]){
   if(typeof character?.name!=='string'||!character.name)continue;
   characters.push({name:character.name,accountName:reading[index].loginName,className:neutral(character.characterClass)||'',level:Number.isInteger(level(character))?level(character):null,online:detail?.online===true});
  }
 });
 const total=Number.isInteger(found?.total)?found.total:matched.length;
 return {
  query,
  accounts,
  accountsTotal:total,
  // false when some matching accounts were not read (more than the budget, or a read failed): the character list may be incomplete.
  charactersComplete:total<=matched.length&&order.length<=READ_BUDGET&&details.every(detail=>detail!==null),
  itemsUnavailable:catalog.failed,
  characters:ranked(characters,row=>row.name,query,CHARACTER_LIMIT),
  items:ranked(catalog.rows.filter(item=>typeof item?.name==='string'&&item.name),item=>item.name,query,ITEM_LIMIT)
   .map(item=>({name:item.name,code:item.group+'/'+item.number})),
 };
}
