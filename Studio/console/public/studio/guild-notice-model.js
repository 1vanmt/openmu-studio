const guid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash=/^[0-9a-f]{64}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const control=/[\u0000-\u001f\u007f-\u009f]/u;
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const digest=value=>typeof value==='string'&&hash.test(value);
const shape=(row,keys)=>row!==null&&typeof row==='object'&&!Array.isArray(row)
 &&Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));
const invalid=()=>{throw Error('Los datos de la revisión del aviso de Guild son inválidos.');};
const state=value=>shape(value,['guildId','name','notice','fingerprint'])
 &&id(value.guildId)&&typeof value.name==='string'&&value.name.length>=1&&value.name.length<=8
 &&(value.notice===null||typeof value.notice==='string'&&value.notice.length<=1000)&&digest(value.fingerprint);
export const sameGuildNotice=(left,right)=>left.guildId===right.guildId&&left.name===right.name
 &&left.notice===right.notice&&left.fingerprint===right.fingerprint;

export function checkGuildNoticeEditor(value,guild){
 if(!shape(value,['maximumLength','state'])||value.maximumLength!==160||!state(value.state)
  ||value.state.guildId!==guild.id||value.state.name!==guild.name||value.state.notice!==guild.notice)invalid();
 return value;
}

export function guildNoticeCommand(value){
 const keys=['guildId','operationId','fingerprint','notice','apply'];
 if(value?.apply===true)keys.push('confirmationToken');
 if(!shape(value,keys)||!id(value.guildId)||!id(value.operationId)||!digest(value.fingerprint)
  ||typeof value.apply!=='boolean'||value.apply&&!digest(value.confirmationToken)
  ||value.notice!==null&&!(typeof value.notice==='string'&&value.notice.length<=160
    &&value.notice.trim()!==''&&!control.test(value.notice)&&value.notice.isWellFormed()))invalid();
 return {...value,guildId:value.guildId.toLowerCase(),operationId:value.operationId.toLowerCase(),fingerprint:value.fingerprint.toUpperCase()};
}

export function verifyGuildNoticeChange(result,command){
 const change=result?.change;
 if(!shape(change,['guildId','operationId','before','after'])||change.guildId!==command.guildId
  ||change.operationId!==command.operationId||!state(change.before)||!state(change.after)
  ||change.before.guildId!==command.guildId||change.after.guildId!==command.guildId
  ||change.before.name!==change.after.name||change.before.notice===change.after.notice
  ||change.before.fingerprint!==command.fingerprint||change.after.notice!==command.notice
  ||change.after.fingerprint===change.before.fingerprint)invalid();
 if(command.apply ? result.status!=='applied'
  : result.restartRequired!==false||!digest(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt)))invalid();
 return result;
}
