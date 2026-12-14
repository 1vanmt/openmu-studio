const guid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash=/^[0-9a-f]{64}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const digest=value=>typeof value==='string'&&hash.test(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const shape=(row,keys)=>record(row)&&Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));
const name=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
const whole=value=>Number.isSafeInteger(value)&&value>=0;
const invalid=()=>{throw Error('Los datos de la revisión de la Guild son inválidos. / The Guild review data is invalid.');};
export const membershipKinds=Object.freeze(['Kick','Disband','LeaveAlliance','EndHostility']);
export const membershipReasons=Object.freeze(['membership','guildLoaded','restartNeeded','master','online','castleSiege','none']);
const positions=['GuildMaster','AssistantMaster','BattleMaster','NormalMember','Undefined'];
const reason=value=>value===null||membershipReasons.includes(value);
const guildRef=value=>shape(value,['id','name'])&&id(value.id)&&name(value.name,8);
const guildList=value=>Array.isArray(value)&&value.length<=200&&value.every(guildRef)&&new Set(value.map(row=>row.id)).size===value.length;
const memberKeys=['characterId','name','position','className','level','masterLevel','online'];
const member=(value,withKick)=>shape(value,withKick?[...memberKeys,'kick']:memberKeys)&&id(value.characterId)&&name(value.name,10)
 &&positions.includes(value.position)&&(value.className===null||name(value.className,60))&&whole(value.level)&&whole(value.masterLevel)
 &&typeof value.online==='boolean'&&(!withKick||reason(value.kick));
const stateKeys=['summary','guildId','guildName','castleSiegeLinked','allianceMaster','allianceGuilds','hostility','hostileGuilds','members'];
const state=(value,withKick)=>shape(value,withKick?[...stateKeys,'fingerprint','guildLoaded','actions']:stateKeys)
 &&typeof value.summary==='string'&&id(value.guildId)&&name(value.guildName,8)&&typeof value.castleSiegeLinked==='boolean'
 &&(value.allianceMaster===null||guildRef(value.allianceMaster))&&guildList(value.allianceGuilds)
 &&(value.allianceMaster===null)===(value.allianceGuilds.length===0)
 &&(value.hostility===null||guildRef(value.hostility))&&guildList(value.hostileGuilds)
 &&Array.isArray(value.members)&&value.members.length<=200&&value.members.every(row=>member(row,withKick))
 &&new Set(value.members.map(row=>row.characterId)).size===value.members.length;

/** Validates the roster read for one guild, including its permitted actions. */
export function checkGuildRoster(value,guildId){
 if(!state(value,true)||value.guildId!==guildId||!digest(value.fingerprint)||typeof value.guildLoaded!=='boolean'
  ||!shape(value.actions,['disband','leaveAlliance','endHostility'])||!Object.values(value.actions).every(reason))invalid();
 return value;
}

export function guildMembershipCommand(value){
 const keys=['guildId','kind','operationId','fingerprint','apply'];
 if(value?.kind==='Kick')keys.push('characterId');
 if(value?.kind==='Disband')keys.push('confirmName');
 if(value?.apply===true)keys.push('confirmationToken');
 if(!shape(value,keys)||!id(value.guildId)||!membershipKinds.includes(value.kind)||!id(value.operationId)||!digest(value.fingerprint)
  ||typeof value.apply!=='boolean'||value.apply&&!digest(value.confirmationToken)
  ||value.kind==='Kick'&&!id(value.characterId)||value.kind==='Disband'&&!name(value.confirmName,8))invalid();
 return {...value,guildId:value.guildId.toLowerCase(),operationId:value.operationId.toLowerCase(),fingerprint:value.fingerprint.toUpperCase(),
  ...(value.kind==='Kick'?{characterId:value.characterId.toLowerCase()}:{})};
}

/** The body sent to OpenMU: optional members it expects are explicit nulls. */
export function guildMembershipBody(command){
 return {guildId:command.guildId,kind:command.kind,characterId:command.characterId??null,confirmName:command.confirmName??null,
  operationId:command.operationId,fingerprint:command.fingerprint,apply:command.apply,confirmationToken:command.confirmationToken??null};
}

export function verifyGuildMembershipChange(result,command){
 const change=result?.change;
 if(!shape(change,['guildId','kind','characterId','operationId','before','after'])||change.guildId!==command.guildId||change.kind!==command.kind
  ||change.operationId!==command.operationId||change.characterId!==(command.characterId??null)||!state(change.before,false)
  ||change.before.guildId!==command.guildId||!record(change.after))invalid();
 const after=change.after;
 if(command.kind==='Kick'){
  const target=change.before.members.find(row=>row.characterId===command.characterId);
  if(!target||target.position==='GuildMaster'||!shape(after,['memberCount','removed'])||after.removed!==target.name
   ||after.memberCount!==change.before.members.length-1)invalid();
 }else if(command.kind==='Disband'){
  if(change.before.guildName!==command.confirmName||change.before.castleSiegeLinked||!shape(after,['deleted','memberCount','releasedMembers'])
   ||after.deleted!==true||after.memberCount!==0||after.releasedMembers!==change.before.members.length)invalid();
 }else if(command.kind==='LeaveAlliance'){
  if(change.before.allianceMaster===null||!shape(after,['alliance','allianceDisbanded'])||after.alliance!==null||typeof after.allianceDisbanded!=='boolean')invalid();
 }else if(!shape(after,['hostility','endedWith'])||after.hostility!==null||!Array.isArray(after.endedWith)||after.endedWith.length===0
  ||!after.endedWith.every(row=>name(row,8)))invalid();
 if(command.apply?result.status!=='applied'
  :result.restartRequired!==false||!digest(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt)))invalid();
 return result;
}
