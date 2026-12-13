// Pure helpers for the Compensación page: who receives, what each preview asks OpenMU, and the per-row outcome.
export const MAX_RECIPIENTS=50;
export const MAX_ZEN=2000000000;
export const MAX_COINS=2147483647;
export const COIN_TYPES={WCoinC:'WCoin (C)',WCoinP:'WCoin (P)',GoblinPoints:'Goblin Points'};
const NAME=/^[A-Za-z0-9]{3,10}$/;
const tr=(language,es,en)=>language==='en'?en:es;

/**
 * A stable campaign id for one reward, so every browser derives the same one. Together with the target
 * ('character:name' or 'account:login') it keys the server-side delivery record.
 */
export function campaignId(reward){
 if(reward?.kind==='coins')return `coins:${reward.coinType}:${reward.amount}`.toLowerCase();
 if(reward?.kind==='zen')return `zen:${reward.amount}`;
 if(reward?.kind==='item')return `item:${String(reward.itemId).toLowerCase()}:${reward.level??0}`;
 throw new Error('Reward without campaign.');
}
/** A failed call that certainly did not reach OpenMU: the server says so (notSent) or refused the sign-in/permission first. */
export const refusedBeforeSending=error=>error?.notSent===true||error?.status===428||error?.status===403;
export const ledgerTarget=(kind,name)=>`${kind}:${String(name).toLowerCase()}`;

/** Unique character names from free text (commas, spaces or lines). Invalid names are reported, never guessed. */
export function parseRecipients(text){
 const names=[],invalid=[],duplicates=[],seen=new Set();
 for(const raw of String(text??'').split(/[\s,;]+/)){
  const name=raw.trim();if(!name)continue;
  if(!NAME.test(name)){if(!invalid.includes(name))invalid.push(name);continue;}
  const key=name.toLowerCase();if(seen.has(key)){if(!duplicates.includes(name))duplicates.push(name);continue;}
  seen.add(key);names.push(name);
 }
 return {names:names.slice(0,MAX_RECIPIENTS),invalid,duplicates,overLimit:names.length>MAX_RECIPIENTS};
}

/** Character names of the online page (rows without live data have no character and are skipped). */
export function onlineCharacters(page){
 const rows=Array.isArray(page?.items)?page.items:[];
 return rows.map(row=>row?.character).filter(name=>typeof name==='string'&&NAME.test(name));
}

/** Reads the reward form. Amount is Zen or coins to add; Items are plain catalog Items with an optional Level. */
export function readReward({kind,amount,itemId,level,coinType},catalogItems=[],language='es'){
 if(kind==='coins'){
  if(!Object.hasOwn(COIN_TYPES,coinType))throw new Error(tr(language,'Elige WCoin (C), WCoin (P) o Goblin Points.','Choose WCoin (C), WCoin (P) or Goblin Points.'));
  const value=Number(amount);
  if(!Number.isSafeInteger(value)||value<1||value>MAX_COINS)throw new Error(tr(language,`Indica una cantidad entre 1 y ${MAX_COINS.toLocaleString('es')}.`,`Enter an amount between 1 and ${MAX_COINS.toLocaleString('en-US')}.`));
  return {kind:'coins',coinType,amount:value};
 }
 if(kind==='zen'){
  const value=Number(amount);
  if(!Number.isSafeInteger(value)||value<1||value>MAX_ZEN)throw new Error(tr(language,'Indica una cantidad de Zen entre 1 y 2.000.000.000.','Enter a Zen amount between 1 and 2,000,000,000.'));
  return {kind:'zen',amount:value};
 }
 if(kind==='item'){
  const item=catalogItems.find(entry=>entry?.id===itemId);
  if(!item||!Number.isInteger(item.maxLevel)||item.maxLevel<0)throw new Error(tr(language,'Elige un Item del catálogo.','Choose an Item from the catalog.'));
  const plus=level===''||level===undefined||level===null?0:Number(level);
  if(!Number.isInteger(plus)||plus<0||plus>item.maxLevel)throw new Error(tr(language,`El Level de ${item.name} va de 0 a ${item.maxLevel}.`,`${item.name} Level goes from 0 to ${item.maxLevel}.`));
  return {kind:'item',itemId:item.id,itemName:item.name,level:plus};
 }
 throw new Error(tr(language,'Elige Zen o un Item.','Choose Zen or an Item.'));
}

/**
 * The /api/preview body for one character, or the reason it is skipped. Offline, Zen is written as an
 * absolute value (current + amount) from the saved state. In the game, OpenMU adds it to the live Zen
 * and binds the review to that balance. Either way OpenMU refuses the apply if the Zen changed after the review.
 */
export function compensationRequest(reward,state,language='es'){
 const name=state?.character?.name;
 if(typeof name!=='string'||!NAME.test(name))return {skip:tr(language,'No se pudo leer el personaje.','The character could not be read.')};
 if(reward.kind==='zen'){
  if(state.online!==false){
   if(state.canUseLive!==true)return {skip:tr(language,'En selección de personaje: espera a que entre al mapa o salga.','At character selection: wait until it enters the map or leaves.')};
   return {body:{action:'zen',characterName:name,amount:reward.amount},live:true};
  }
  if(!Number.isSafeInteger(state.money)||state.money<0)return {skip:tr(language,'OpenMU no devolvió el Zen guardado.','OpenMU did not return the saved Zen.')};
  const total=state.money+reward.amount;
  if(total>MAX_ZEN)return {skip:tr(language,`Superaría el máximo de Zen (${state.money.toLocaleString('es')} + ${reward.amount.toLocaleString('es')}).`,`It would exceed the maximum Zen (${state.money.toLocaleString('en-US')} + ${reward.amount.toLocaleString('en-US')}).`)};
  return {body:{action:'stats',characterName:name,changes:{money:total}},before:state.money,after:total};
 }
 if(state.online!==false&&state.canUseLive!==true)return {skip:tr(language,'En selección de personaje: espera a que entre al mapa o salga.','At character selection: wait until it enters the map or leaves.')};
 return {body:{action:'item',characterName:name,itemId:reward.itemId,level:reward.level}};
}

export function rewardLabel(reward){
 if(reward.kind==='coins')return `${reward.amount.toLocaleString('es')} ${COIN_TYPES[reward.coinType]}`;
 return reward.kind==='zen'?`${reward.amount.toLocaleString('es')} Zen`:`${reward.itemName}${reward.level?` +${reward.level}`:''}`;
}

/** Zen before and after from an OpenMU review of a live character (players_add_money). */
export function liveZenChange(review,amount,language='es'){
 const before=review?.before?.money,after=review?.after?.money;
 if(!Number.isSafeInteger(before)||!Number.isSafeInteger(after)||after!==before+amount)throw new Error(tr(language,'OpenMU no devolvió el Zen en el juego antes y después.','OpenMU did not return the in-game Zen before and after.'));
 return {before,after};
}

/** Online account names (WCoin and Goblin Points belong to the account). */
export function onlineAccounts(page){
 const rows=Array.isArray(page?.items)?page.items:[];
 return rows.map(row=>row?.account).filter(name=>typeof name==='string'&&NAME.test(name));
}

/**
 * Coins are per account: each entry is an account, or a character whose account receives them.
 * resolved rows are {entry, account:{id,loginName}|null, via:'account'|'character', error?}.
 * Accounts reached twice (two characters, or a character and its account) are reviewed once.
 */
export function coinRecipients(resolved,language='es'){
 const accounts=[],skipped=[],byId=new Map();
 for(const row of resolved){
  const id=row?.account?.id,login=row?.account?.loginName;
  if(typeof id!=='string'||typeof login!=='string'){skipped.push({name:row?.entry??'',message:row?.error??tr(language,'No existe una cuenta ni un personaje con ese nombre.','No account or character has that name.')});continue;}
  const key=id.toLowerCase();
  if(byId.has(key)){const existing=byId.get(key);if(!existing.from.includes(row.entry))existing.from.push(row.entry);continue;}
  const entry={accountId:key,loginName:login,from:[row.entry]};
  byId.set(key,entry);accounts.push(entry);
 }
 return {accounts,skipped};
}

/** The /api/studio-cash-shop/coins body for one account; operationId binds review and apply. */
export function coinRequest(reward,account,operationId,{apply=false,confirmationToken=null,reason='Compensación Studio'}={}){
 return {loginName:account.loginName,accountId:account.accountId,coinType:reward.coinType,amount:reward.amount,operationId,reason,apply,confirmationToken:apply?confirmationToken:null};
}

/** Before and after balances from the Studio coin review; the change must be exactly the amount. */
export function coinChange(review,reward,account,language='es'){
 const before=review?.before,after=review?.after;
 if(before?.accountId!==account.accountId||after?.accountId!==account.accountId||before?.coinType!==reward.coinType||after?.coinType!==reward.coinType
  ||!Number.isSafeInteger(before?.balance)||!Number.isSafeInteger(after?.balance)||after.balance!==before.balance+reward.amount)throw new Error(tr(language,'OpenMU no devolvió el saldo exacto de la cuenta.','OpenMU did not return the exact account balance.'));
 return {before:before.balance,after:after.balance,online:before.online===true};
}

/** Counts per row status for the summary line. */
export function compensationSummary(rows){
 const count=status=>rows.filter(row=>row.status===status).length;
 return {total:rows.length,ready:count('ready'),skipped:count('skipped'),applied:count('applied'),failed:count('failed'),pending:count('pending')};
}
