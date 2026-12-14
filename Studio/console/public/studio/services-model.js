// Pure rules for Connect Server / Chat Server power and the announcement to every running channel,
// shared by the browser and Studio's server. OpenMU checks everything again.
const guidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const tokenPattern=/^[a-f0-9]{64}$/i;
// Control and invisible format characters (bidi overrides, zero-width), and line or paragraph separators; OpenMU refuses the same.
const control=/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;

export const SERVICE_TYPES=Object.freeze(['ConnectServer','ChatServer']);
/** The state each action starts from. */
export const SERVICE_ACTIONS=Object.freeze({start:'Stopped',stop:'Started',restart:'Started'});
const SERVICE_STATES=['Started','Starting','Stopped','Stopping','Timeout'];
export const NOTICE_TYPES=Object.freeze(['GoldenCenter','BlueNormal']);
/** The same length as OpenMU's operator command and the per-channel announcement. */
export const ANNOUNCEMENT_MAX=512;
/** The game client shows at most this many UTF-8 bytes per server message; OpenMU splits longer text. */
export const MESSAGE_BYTES=241;
export const MAX_ANNOUNCE_CHANNELS=100;

const invalid=()=>{throw Error('invalid');};
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const only=(body,keys)=>{if(!plain(body)||Object.keys(body).some(key=>!keys.includes(key)))invalid();};
export const isGuid=value=>typeof value==='string'&&guidPattern.test(value)&&value.toLowerCase()!==zero;
const sameGuid=(value,expected)=>isGuid(value)&&value.toLowerCase()===expected;
const text=(value,max)=>typeof value==='string'&&value.length>0&&value.length<=max;
const count=value=>Number.isSafeInteger(value)&&value>=0&&value<=2147483647;

function utf8Length(value){return new TextEncoder().encode(value).length;}
/** How many server messages the game client receives: the same split as OpenMU's ShowMessagePlugIn. */
export function messageParts(message){
 let rest=String(message??''),parts=0;
 while(rest.length){
  let size=rest.length;
  while(utf8Length(rest.slice(0,size))>MESSAGE_BYTES)size--;
  rest=rest.slice(size);parts++;
 }
 return Math.max(1,parts);
}
export function announcementProblem(message){
 if(typeof message!=='string'||!message.trim())return 'empty';
 if(message.length>ANNOUNCEMENT_MAX)return 'long';
 if(control.test(message))return 'control';
 return null;
}

function common(body){
 const {operationId,apply,confirmationToken=null}=body;
 if(!isGuid(operationId)||typeof apply!=='boolean'||(apply?typeof confirmationToken!=='string'||!tokenPattern.test(confirmationToken):confirmationToken!==null))invalid();
 return {operationId:operationId.toLowerCase(),apply,confirmationToken};
}
function review(data){
 if(!plain(data)||!plain(data.change)||typeof data.confirmationToken!=='string'||!tokenPattern.test(data.confirmationToken)||!(Date.parse(data.expiresAt)>Date.now()))invalid();
 return {confirmationToken:data.confirmationToken,expiresAt:data.expiresAt};
}

/** Keeps the listed Connect Servers and Chat Server; capability flags must agree with the state. */
export function checkServices(value){
 if(!plain(value)||!Array.isArray(value.items)||value.offset!==0||value.limit!==100||!count(value.total)||value.items.length!==Math.min(value.total,100))invalid();
 const items=value.items.map(row=>{
  if(!plain(row)||!SERVICE_TYPES.includes(row.type)||!Number.isSafeInteger(row.id)||row.id<0||row.id>65535||!isGuid(row.configurationId)
   ||!text(row.description,200)||!SERVICE_STATES.includes(row.state)||!count(row.currentConnections)||!count(row.maximumConnections)
   ||row.canStart!==(row.state==='Stopped')||row.canStop!==(row.state==='Started')||row.canRestart!==(row.state==='Started'))invalid();
  return {type:row.type,id:row.id,configurationId:row.configurationId.toLowerCase(),description:row.description,state:row.state,
   currentConnections:row.currentConnections,maximumConnections:row.maximumConnections,canStart:row.canStart,canStop:row.canStop,canRestart:row.canRestart};
 });
 if(new Set(items.map(row=>row.type+':'+row.id+':'+row.configurationId)).size!==items.length)invalid();
 return {offset:0,limit:100,total:value.total,items};
}

export function servicePowerCommand(body){
 only(body,['type','serverId','configurationId','action','expectedState','operationId','apply','confirmationToken']);
 const base=common(body),{type,serverId,configurationId,action,expectedState}=body;
 if(!SERVICE_TYPES.includes(type)||!Number.isSafeInteger(serverId)||serverId<0||serverId>65535||!isGuid(configurationId)
  ||!Object.hasOwn(SERVICE_ACTIONS,action)||expectedState!==SERVICE_ACTIONS[action])invalid();
 return {type,serverId,configurationId:configurationId.toLowerCase(),action,expectedState,...base};
}

function sameService(command,value){
 return plain(value)&&value.type===command.type&&value.serverId===command.serverId&&sameGuid(value.configurationId,command.configurationId)
  &&value.action===command.action&&value.expectedState===command.expectedState&&text(value.description,200);
}
export function verifyServicePowerReview(command,data){
 const token=review(data);
 if(!sameService(command,data.change))invalid();
 const c=data.change;
 return {type:c.type,serverId:c.serverId,configurationId:command.configurationId,action:c.action,expectedState:c.expectedState,description:c.description,...token};
}
export function verifyServicePowerApplied(command,data){
 if(!plain(data)||data.status!=='applied'||!sameService(command,data.service)||data.state!==(command.action==='stop'?'Stopped':'Started'))invalid();
 return {status:'applied',type:command.type,serverId:command.serverId,action:command.action,description:data.service.description,state:data.state};
}

export function announceAllCommand(body){
 only(body,['message','messageType','operationId','apply','confirmationToken']);
 const base=common(body),{message,messageType}=body;
 if(announcementProblem(message)!==null||!NOTICE_TYPES.includes(messageType))invalid();
 return {message,messageType,...base};
}
export function verifyAnnounceAllReview(command,data){
 const token=review(data),c=data.change;
 if(c.message!==command.message||c.messageType!==command.messageType||c.parts!==messageParts(command.message)
  ||!Array.isArray(c.channels)||!c.channels.length||c.channels.length>MAX_ANNOUNCE_CHANNELS)invalid();
 const channels=c.channels.map(row=>{
  if(!plain(row)||!Number.isSafeInteger(row.serverId)||row.serverId<0||row.serverId>255||!isGuid(row.instanceId)||!text(row.description,200))invalid();
  return {serverId:row.serverId,instanceId:row.instanceId.toLowerCase(),description:row.description};
 });
 if(new Set(channels.map(row=>row.serverId)).size!==channels.length)invalid();
 return {message:c.message,messageType:c.messageType,parts:c.parts,channels,...token};
}
/** `reviewed`: the server IDs of the review, when known. OpenMU reports each reviewed channel exactly once, as sent or not sent. */
export function verifyAnnounceAllApplied(command,data,reviewed=null){
 const ids=value=>Array.isArray(value)&&value.length<=MAX_ANNOUNCE_CHANNELS&&value.every(id=>Number.isSafeInteger(id)&&id>=0&&id<=255);
 if(!plain(data)||data.status!=='applied'||data.message!==command.message||data.messageType!==command.messageType
  ||!ids(data.sentTo)||!ids(data.notSentTo)||!data.sentTo.length||data.sentTo.some(id=>data.notSentTo.includes(id)))invalid();
 if(reviewed!==null){
  const reported=[...data.sentTo,...data.notSentTo];
  if(new Set(reported).size!==reported.length||reported.length!==reviewed.length||reported.some(id=>!reviewed.includes(id)))invalid();
 }
 return {status:'applied',sentTo:[...data.sentTo],notSentTo:[...data.notSentTo]};
}
