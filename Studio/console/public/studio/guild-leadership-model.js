import {rankDestinations} from './guild-rank-model.js';

const guid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash=/^[0-9a-f]{64}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const digest=value=>typeof value==='string'&&hash.test(value);
const shape=(row,keys)=>row!==null&&typeof row==='object'&&!Array.isArray(row)
 &&Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));
const name=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
const reasons=['guildLoaded','online','level','limits'];
const invalid=()=>{throw Error('Los datos de la transferencia de Guild Master son inválidos.');};
const memberKeys=['characterId','characterName','rank'];
const stateKeys=['guildId','guildName','formerMaster','successor','successorLevel'];
const transferable=rank=>rankDestinations(rank).length>0;
const member=value=>shape(value,memberKeys)&&id(value.characterId)&&name(value.characterName,40)
 &&(value.rank==='GuildMaster'||transferable(value.rank));
const state=value=>shape(value,stateKeys)&&id(value.guildId)&&name(value.guildName,8)
 &&member(value.formerMaster)&&member(value.successor)&&value.formerMaster.characterId!==value.successor.characterId
 &&Number.isInteger(value.successorLevel)&&value.successorLevel>=0;
const sameMember=(left,right)=>memberKeys.every(key=>left[key]===right[key]);

export function guildMasterForTransfer(guild){
 const masters=guild.members.filter(row=>row.status==='GuildMaster');
 return masters.length===1&&masters[0].name?masters[0]:null;
}

export function sameGuildLeadership(left,right){
 return left.guildId===right.guildId&&left.guildName===right.guildName&&left.successorLevel===right.successorLevel
  &&sameMember(left.formerMaster,right.formerMaster)&&sameMember(left.successor,right.successor);
}

export function checkGuildLeadershipEditor(value,guild,successor){
 const master=guildMasterForTransfer(guild);
 if(!master||!shape(value,['state','fingerprint','unavailable'])||!state(value.state)
  ||!sameGuildLeadership(value.state,{
   guildId:guild.id,guildName:guild.name,successorLevel:value.state.successorLevel,
   formerMaster:{characterId:master.id,characterName:master.name,rank:'GuildMaster'},
   successor:{characterId:successor.id,characterName:successor.name,rank:successor.status},
  })||!transferable(value.state.successor.rank)
  ||(value.unavailable===null
   ?!digest(value.fingerprint)||value.state.successorLevel<100
   :!reasons.includes(value.unavailable)||value.fingerprint!==null))invalid();
 return value;
}

export function guildLeadershipCommand(value){
 const keys=['guildId','successorId','operationId','fingerprint','apply'];
 if(value?.apply===true)keys.push('confirmationToken');
 if(!shape(value,keys)||!id(value.guildId)||!id(value.successorId)||!id(value.operationId)||!digest(value.fingerprint)
  ||typeof value.apply!=='boolean'||value.apply&&!digest(value.confirmationToken))invalid();
 return {...value,guildId:value.guildId.toLowerCase(),successorId:value.successorId.toLowerCase(),
  operationId:value.operationId.toLowerCase(),fingerprint:value.fingerprint.toUpperCase()};
}

export function verifyGuildLeadershipChange(result,command){
 const change=result?.change;
 if(!shape(change,['guildId','successorId','operationId','before','after'])||!id(change.operationId)||change.guildId!==command.guildId
  ||change.successorId!==command.successorId||change.operationId!==command.operationId||!state(change.before)||!state(change.after)
  ||change.before.guildId!==command.guildId||change.before.successor.characterId!==command.successorId
  ||change.before.formerMaster.rank!=='GuildMaster'||!transferable(change.before.successor.rank)||change.before.successorLevel<100
  ||!sameGuildLeadership({
   ...change.before,formerMaster:{...change.before.formerMaster,rank:'NormalMember'},
   successor:{...change.before.successor,rank:'GuildMaster'},
  },change.after))invalid();
 if(command.apply ? result.status!=='applied'
  : result.restartRequired!==false||result.affectedObjects!==2||!digest(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt)))invalid();
 return result;
}
