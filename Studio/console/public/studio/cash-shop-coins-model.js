// Pure helpers for adjusting one account's WCoin or Goblin Points from the Cash Shop page.
export const COIN_LIMIT=2147483647;
const TYPES=['WCoinC','WCoinP','GoblinPoints'];
const CONTROLS=/[\u0000-\u001f\u007f-\u009f]/u;

/** Reads the form: a signed whole amount (negative takes coins), never zero, and an optional reason. */
export function readCoinAdjustment({coinType,amount,reason},balances){
 if(!TYPES.includes(coinType))throw new Error('coin');
 const text=String(amount??'').replace(/[.\s_]/g,'');
 const value=/^[+-]?\d+$/.test(text)?Number(text):NaN;
 if(!Number.isSafeInteger(value)||value===0||Math.abs(value)>COIN_LIMIT)throw new Error('amount');
 const note=String(reason??'').trim();
 if(note.length>200||CONTROLS.test(note))throw new Error('reason');
 const current=balances?.[coinType==='WCoinC'?'wCoinC':coinType==='WCoinP'?'wCoinP':'goblinPoints'];
 if(Number.isSafeInteger(current)&&(current+value<0||current+value>COIN_LIMIT))throw new Error('range');
 return {coinType,amount:value,reason:note||null};
}

/** The exact request for the selected account; operationId binds the review to its apply. */
export function coinAdjustmentRequest(account,adjustment,operationId,{apply=false,confirmationToken=null}={}){
 return {loginName:account.loginName,accountId:String(account.accountId).toLowerCase(),coinType:adjustment.coinType,amount:adjustment.amount,operationId,reason:adjustment.reason,apply,confirmationToken:apply?confirmationToken:null};
}
