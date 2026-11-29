const guid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash=/^[0-9a-f]{64}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const digest=value=>typeof value==='string'&&hash.test(value);
const shape=(row,keys)=>row!==null&&typeof row==='object'&&!Array.isArray(row)
 &&Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));
const ranks=['NormalMember','AssistantMaster','GuildMaster','BattleMaster','Undefined'];
const unavailable=['membership','online','guildLoaded','rank','limits'];
const invalid=()=>{throw Error('Los datos de la revisión del cargo de Guild son inválidos.');};
const name=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
const transitions=Object.freeze({
 NormalMember:Object.freeze(['AssistantMaster','BattleMaster']),
 AssistantMaster:Object.freeze(['NormalMember']),
 BattleMaster:Object.freeze(['NormalMember']),
});
export const rankDestinations=rank=>Object.hasOwn(transitions,rank)?transitions[rank]:[];
const state=value=>shape(value,['guildId','guildName','characterId','characterName','rank'])
 &&id(value.guildId)&&id(value.characterId)&&name(value.guildName,8)&&name(value.characterName,40)&&ranks.includes(value.rank);
export const sameGuildRank=(left,right)=>left.guildId===right.guildId&&left.guildName===right.guildName
 &&left.characterId===right.characterId&&left.characterName===right.characterName&&left.rank===right.rank;

export function checkGuildRankEditor(value,guild,member){
 if(!shape(value,['state','fingerprint','destinations','unavailable'])||!state(value.state)
  ||!sameGuildRank(value.state,{guildId:guild.id,guildName:guild.name,characterId:member.id,characterName:member.name,rank:member.status})
  ||!Array.isArray(value.destinations)||new Set(value.destinations).size!==value.destinations.length
  ||(value.unavailable===null
   ?!digest(value.fingerprint)||value.destinations.length===0||value.destinations.some(rank=>!rankDestinations(value.state.rank).includes(rank))
   :!unavailable.includes(value.unavailable)||value.destinations.length!==0||(value.fingerprint!==null&&!digest(value.fingerprint))))invalid();
 return value;
}

export function guildRankCommand(value){
 const keys=['guildId','characterId','operationId','fingerprint','rank','apply'];
 if(value?.apply===true)keys.push('confirmationToken');
 if(!shape(value,keys)||!id(value.guildId)||!id(value.characterId)||!id(value.operationId)||!digest(value.fingerprint)
  ||typeof value.apply!=='boolean'||value.apply&&!digest(value.confirmationToken)||rankDestinations(value.rank).length===0)invalid();
 return {...value,guildId:value.guildId.toLowerCase(),characterId:value.characterId.toLowerCase(),
  operationId:value.operationId.toLowerCase(),fingerprint:value.fingerprint.toUpperCase()};
}

export function verifyGuildRankChange(result,command){
 const change=result?.change;
 if(!shape(change,['guildId','characterId','operationId','before','after'])||change.guildId!==command.guildId
  ||change.characterId!==command.characterId||change.operationId!==command.operationId||!state(change.before)||!state(change.after)
  ||change.before.guildId!==command.guildId||change.before.characterId!==command.characterId
  ||!sameGuildRank({...change.before,rank:command.rank},change.after)||!rankDestinations(change.before.rank).includes(command.rank))invalid();
 if(command.apply ? result.status!=='applied'
  : result.restartRequired!==false||!digest(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt)))invalid();
 return result;
}
