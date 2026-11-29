const uid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const fingerprint=value=>typeof value==='string'&&/^[0-9A-F]{64}$/.test(value);
const bounded=(value,max)=>Number.isInteger(value)&&value>=0&&value<=max;
const keys=['configurationId','npcId','recipeId','operationId','fingerprint','money','successPercent','apply','confirmationToken'];
const validState=state=>fingerprint(state?.fingerprint)&&bounded(state.money,2147483647)&&bounded(state.successPercent,100);

export function recipeSettingsCommand(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>!keys.includes(key)))throw Error('Solicitud de Recipe inválida.');
 const {configurationId,npcId,recipeId,operationId,fingerprint:source,money,successPercent,apply,confirmationToken=null}=body;
 if(![configurationId,npcId,recipeId,operationId].every(uid)||!fingerprint(source)
    ||!bounded(money,2147483647)||!bounded(successPercent,100)||typeof apply!=='boolean'
    ||(apply?!fingerprint(confirmationToken):confirmationToken!==null))throw Error('Revisa el Zen y la probabilidad base.');
 return {configurationId,npcId,recipeId,operationId,fingerprint:source,money,successPercent,apply,confirmationToken};
}

export function validRecipeEditor(editor,settings){
 return typeof editor==='object'&&editor!==null&&bounded(editor.maximumMoney,2147483647)&&bounded(editor.maximumSuccessPercent,100)
   &&validState(editor.state)&&editor.state.money===settings?.money&&editor.state.successPercent===settings?.successPercent
   &&editor.state.money<=editor.maximumMoney&&editor.state.successPercent<=editor.maximumSuccessPercent
   &&editor.maximumSuccessPercent===Math.min(100,settings.maximumSuccessPercent||100);
}

export function verifyRecipeSettingsChange(result,command){
 const change=result?.change,last=change?.before,next=change?.after;
 if(result?.configurationId!==command.configurationId||result?.action!=='recipeSettings'||result?.targetId!==command.recipeId
    ||result?.restartRequired!==true||result?.loadedValuesVerified!==false||change?.configurationId!==command.configurationId||change.npcId!==command.npcId
    ||change.recipeId!==command.recipeId||change.operationId!==command.operationId||!validState(last)||!validState(next)
    ||last.fingerprint!==command.fingerprint||next.fingerprint===last.fingerprint||next.money!==command.money||next.successPercent!==command.successPercent
    ||(next.money===last.money&&next.successPercent===last.successPercent)
    ||(command.apply?result.status!=='applied':!fingerprint(result.confirmationToken)||!(Date.parse(result.expiresAt)>Date.now())))
  throw Error('OpenMU no confirmó los valores revisados para la Recipe.');
 return result;
}
