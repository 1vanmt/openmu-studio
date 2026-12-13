// Account and character administration: request validation and receipt checks shared by Studio's server and page.
const guid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const hash=/^[0-9a-f]{64}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const control=/[\u0000-\u001f\u007f-\u009f]/u;
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const digest=value=>typeof value==='string'&&hash.test(value);
const login=value=>typeof value==='string'&&/^[A-Za-z0-9]{3,10}$/.test(value);
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const count=(value,maximum)=>Number.isSafeInteger(value)&&value>=0&&value<=maximum;
const invalid=()=>{throw Error('Los datos de la administración de la cuenta son inválidos. / The account administration data is invalid.');};

/** The values each action takes; every other value must be absent. */
export const ACCOUNT_ADMIN_ACTIONS=Object.freeze({
 email:{text:true},securityCode:{text:true},vaultZen:{number:true},vaultPassword:{},vaultExtended:{flag:true},
 chatBan:{number:true},unlockClasses:{classIds:true},createCharacter:{text:true,classId:true},
 deleteCharacter:{character:true,confirmName:true},rename:{character:true,text:true},heroState:{character:true,number:true,choice:true},
 characterStatus:{character:true,choice:true},inventoryExtensions:{character:true,number:true},resets:{character:true,number:true},
});
const valueKeys=['text','number','flag','classId','classIds','choice','confirmName'];
const valueChecks={
 text:value=>typeof value==='string'&&value.length<=254&&!control.test(value)&&value.isWellFormed(),
 number:value=>count(value,2147483647),
 flag:value=>typeof value==='boolean',
 classId:id,
 classIds:value=>Array.isArray(value)&&value.length<=100&&value.every(id)&&new Set(value.map(entry=>entry.toLowerCase())).size===value.length,
 choice:value=>typeof value==='string'&&/^[A-Za-z0-9]{1,32}$/.test(value),
 confirmName:value=>typeof value==='string'&&/^[A-Za-z0-9]{1,10}$/.test(value),
};

export function accountAdminQuery(params){
 const loginName=params.get('loginName');
 if([...params.keys()].length!==1||!login(loginName))throw Object.assign(Error('Elige una cuenta válida. / Choose a valid account.'),{status:400});
 return loginName;
}

/** Validates one change exactly; returns the normalized command sent to OpenMU. */
export function accountAdminCommand(value){
 if(!plain(value))invalid();
 const shape=ACCOUNT_ADMIN_ACTIONS[value.action];
 if(!shape||!Object.hasOwn(ACCOUNT_ADMIN_ACTIONS,value.action))invalid();
 const allowed=['action','loginName','accountId','fingerprint','operationId','apply',...(shape.character?['characterId']:[]),...valueKeys.filter(key=>shape[key]),...(value.apply===true?['confirmationToken']:[])];
 if(Object.keys(value).some(key=>!allowed.includes(key))||allowed.some(key=>!Object.hasOwn(value,key)))invalid();
 if(!login(value.loginName)||!id(value.accountId)||!digest(value.fingerprint)||!id(value.operationId)||typeof value.apply!=='boolean'
  ||(value.apply&&!digest(value.confirmationToken))||(shape.character&&!id(value.characterId))
  ||valueKeys.some(key=>shape[key]&&!valueChecks[key](value[key])))invalid();
 const command={...value,accountId:value.accountId.toLowerCase(),operationId:value.operationId.toLowerCase(),fingerprint:value.fingerprint.toUpperCase()};
 if(shape.character)command.characterId=value.characterId.toLowerCase();
 if(shape.classId)command.classId=value.classId.toLowerCase();
 if(shape.classIds)command.classIds=value.classIds.map(entry=>entry.toLowerCase());
 return command;
}

const sameId=(left,right)=>typeof left==='string'&&typeof right==='string'&&left.toLowerCase()===right.toLowerCase();

/** Checks that OpenMU answered for exactly this change: the preview with its one-use token, or the applied receipt. */
export function verifyAccountAdminChange(result,command){
 const change=result?.change;
 if(!plain(change)||change.action!==command.action||change.loginName!==command.loginName||!sameId(change.accountId,command.accountId)
  ||!sameId(change.operationId,command.operationId)||(command.characterId?!sameId(change.characterId,command.characterId):change.characterId!==null)
  ||!plain(change.before)||!plain(change.after)||!Array.isArray(change.notes)||change.notes.some(note=>typeof note!=='string'))invalid();
 if(command.characterId&&(!plain(change.character)||!sameId(change.character.id,command.characterId)))invalid();
 if(command.apply){
  if(result.status!=='applied')invalid();
  return {status:'applied',change,result:plain(result.result)?result.result:null};
 }
 if(!digest(result.confirmationToken)||!(Date.parse(result.expiresAt)>Date.now()))invalid();
 return {change,confirmationToken:result.confirmationToken,expiresAt:result.expiresAt};
}

/** Checks the snapshot of one account before the page shows it. */
export function verifyAccountAdminRead(value,loginName){
 const account=value?.account,vault=value?.vault,rules=value?.rules;
 if(!plain(value)||value.schemaVersion!==1||!digest(value.fingerprint)||typeof value.online!=='boolean'||!plain(account)||!plain(vault)||!plain(rules)
  ||account.loginName!==loginName||!id(account.id)||typeof account.eMail!=='string'||typeof account.hasSecurityCode!=='boolean'
  ||!(account.chatBanUntil===null||Number.isFinite(Date.parse(account.chatBanUntil)))||!Array.isArray(account.unlockedClassIds)||!account.unlockedClassIds.every(id)
  ||!count(vault.zen,2147483647)||!Number.isSafeInteger(vault.maximumZen)||typeof vault.hasPassword!=='boolean'||typeof vault.isExtended!=='boolean'
  ||!count(vault.itemCount,100000)||!count(vault.extendedItemCount,100000)
  ||!count(rules.maximumCharacters,255)||!(rules.freeSlot===null||count(rules.freeSlot,255))||!count(rules.maximumInventoryExtensions,16)
  ||!Array.isArray(rules.chatBanHours)||!rules.chatBanHours.every(hours=>count(hours,100000))||!count(rules.maximumResets,1000000)
  ||!count(rules.maximumPlayerKillCount,100000)||typeof rules.resetFeature!=='string'
  ||!Array.isArray(rules.heroStates)||!Array.isArray(rules.characterStatuses)
  ||!Array.isArray(value.classes)||!value.classes.every(row=>id(row?.id)&&typeof row.name==='string')
  ||!Array.isArray(value.unlockableClasses)||!value.unlockableClasses.every(row=>id(row?.id)&&typeof row.name==='string'&&typeof row.unlocked==='boolean')
  ||!Array.isArray(value.characters)||value.characters.length>100)invalid();
 for(const row of value.characters){
  if(!plain(row)||!id(row.id)||typeof row.name!=='string'||row.name.length<1||row.name.length>32||!count(row.slot,255)
   ||!(row.level===null||count(row.level,100000))||!(row.resets===null||count(row.resets,10000000))
   ||typeof row.status!=='string'||typeof row.heroState!=='string'||!count(row.playerKillCount,10000000)
   ||!count(row.inventoryExtensions,16)||!count(row.itemCount,100000)||!count(row.equippedCount,100000)
   ||!Array.isArray(row.extensionItemCounts)||!(row.guild===null||plain(row.guild)&&typeof row.guild.position==='string'))invalid();
 }
 return value;
}
