import {checkGuildNoticeEditor} from './guild-notice-model.js';

const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const whole=value=>Number.isSafeInteger(value)&&value>=0;
const text=value=>typeof value==='string'&&value.length<=1000;
const nullableText=value=>value===null||text(value);
const guild=value=>value&&id(value.id)&&text(value.name)&&Number.isSafeInteger(value.score)&&whole(value.memberCount);
const exactIds=rows=>new Set(rows.map(row=>row.id.toLowerCase())).size===rows.length;
export const gameNames=Object.freeze({
 DevilSquare:'Devil Square',BloodCastle:'Blood Castle',ChaosCastle:'Chaos Castle',IllusionTemple:'Illusion Temple',
 Doppelganger:'Doppelganger',Kanturu:'Kanturu',ImperialGuardian:'Imperial Guardian',
});
const knownGame=value=>typeof value==='string'&&Object.hasOwn(gameNames,value);
const score=value=>typeof value==='string'&&/^-?(?:0|[1-9][0-9]{0,18})$/.test(value)
 &&BigInt(value)>=-9223372036854775808n&&BigInt(value)<=9223372036854775807n;
const invalid=()=>{throw new Error('Invalid Studio Community payload.');};
export const GUILD_PAGE_SIZE=25;
export const GUILD_MAX_OFFSET=100000;
export const guildRoles=Object.freeze(['GuildMaster','AssistantMaster','BattleMaster','NormalMember']);

export function checkGuildPage(value,offset){
 if(!value||value.offset!==offset||value.limit!==GUILD_PAGE_SIZE||!whole(value.total)||!Array.isArray(value.items)||value.items.length>GUILD_PAGE_SIZE
  ||!value.items.every(row=>guild(row)&&nullableText(row.alliance)&&nullableText(row.hostility))||!exactIds(value.items))invalid();
 return value;
}

export function checkGuildDetail(value,expectedId){
 if(!guild(value)||value.id!==expectedId||!nullableText(value.alliance)||!nullableText(value.hostility)||!nullableText(value.notice)
  ||!Array.isArray(value.members)||value.members.length!==Math.min(100,value.memberCount)
  ||!value.members.every(row=>row&&id(row.id)&&nullableText(row.name)&&text(row.status))||!exactIds(value.members))invalid();
 if(value.noticeEditor!==undefined)checkGuildNoticeEditor(value.noticeEditor,value);
 return value;
}

export function checkAlliance(value,expectedId){
 if(value?.guildId!==expectedId||!whole(value.total)||!Array.isArray(value.guilds)
  ||value.guilds.length!==Math.min(100,value.total)||!value.guilds.every(guild)||!exactIds(value.guilds))invalid();
 if(value.total===0){
  if(value.master!==null)invalid();
 }else{
  const first=value.guilds[0];
  if(!guild(value.master)||!['id','name','score','memberCount'].every(key=>value.master[key]===first[key])
   ||(value.total===value.guilds.length&&!value.guilds.some(row=>row.id===expectedId)))invalid();
 }
 return value;
}

export function visibleGuildMembers(members,query,status,language){
 const search=query.trim().toLowerCase();
 const collator=new Intl.Collator(language,{sensitivity:'base',numeric:true});
 const roleOrder=role=>guildRoles.includes(role)?guildRoles.indexOf(role):guildRoles.length;
 return members.filter(row=>(!status||row.status===status)&&(!search||row.name?.toLowerCase().includes(search)))
  .sort((a,b)=>roleOrder(a.status)-roleOrder(b.status)
   ||Number(a.name===null)-Number(b.name===null)
   ||collator.compare(a.name??'',b.name??'')||a.id.localeCompare(b.id));
}

export function checkRankings(value,game,period){
 if(!value||value.period!==period||!Array.isArray(value.availableTypes)||!value.availableTypes.every(knownGame)
  ||new Set(value.availableTypes).size!==value.availableTypes.length||!Array.isArray(value.entries)||value.entries.length>100)invalid();
 if(value.availableTypes.length===0){
  if(value.miniGameType!==null||value.entries.length>0||game!==null)invalid();
 }else if((game===null?value.miniGameType!==value.availableTypes[0]:value.miniGameType!==game)
  ||!value.availableTypes.includes(value.miniGameType))invalid();
 if(!value.entries.every((row,index)=>row&&row.rank===index+1&&text(row.characterName)&&text(row.className)
  &&score(row.totalScore)&&Number.isSafeInteger(row.bestScore)&&whole(row.gameCount)
  &&(index===0||BigInt(value.entries[index-1].totalScore)>=BigInt(row.totalScore))))invalid();
 return value;
}
