// Pure helpers for the Compensación page: who receives, what each preview asks OpenMU, and the per-row outcome.
export const MAX_RECIPIENTS=50;
export const MAX_ZEN=2000000000;
const NAME=/^[A-Za-z0-9]{3,10}$/;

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

/** Reads the reward form. Amount is Zen to add; Items are plain catalog Items with an optional Level. */
export function readReward({kind,amount,itemId,level},catalogItems=[]){
 if(kind==='zen'){
  const value=Number(amount);
  if(!Number.isSafeInteger(value)||value<1||value>MAX_ZEN)throw new Error('Indica una cantidad de Zen entre 1 y 2.000.000.000.');
  return {kind:'zen',amount:value};
 }
 if(kind==='item'){
  const item=catalogItems.find(entry=>entry?.id===itemId);
  if(!item||!Number.isInteger(item.maxLevel)||item.maxLevel<0)throw new Error('Elige un Item del catálogo.');
  const plus=level===''||level===undefined||level===null?0:Number(level);
  if(!Number.isInteger(plus)||plus<0||plus>item.maxLevel)throw new Error(`El Level de ${item.name} va de 0 a ${item.maxLevel}.`);
  return {kind:'item',itemId:item.id,itemName:item.name,level:plus};
 }
 throw new Error('Elige Zen o un Item.');
}

/**
 * The /api/preview body for one character, or the reason it is skipped. Zen is written as an absolute
 * value (current + amount), so it needs the saved state of an offline character; OpenMU refuses the
 * apply if the character changed after the review.
 */
export function compensationRequest(reward,state){
 const name=state?.character?.name;
 if(typeof name!=='string'||!NAME.test(name))return {skip:'No se pudo leer el personaje.'};
 if(reward.kind==='zen'){
  if(state.online!==false)return {skip:'Conectado: el Zen solo se ajusta con la cuenta desconectada.'};
  if(!Number.isSafeInteger(state.money)||state.money<0)return {skip:'OpenMU no devolvió el Zen guardado.'};
  const total=state.money+reward.amount;
  if(total>MAX_ZEN)return {skip:`Superaría el máximo de Zen (${state.money.toLocaleString('es')} + ${reward.amount.toLocaleString('es')}).`};
  return {body:{action:'stats',characterName:name,changes:{money:total}},before:state.money,after:total};
 }
 if(state.online!==false&&state.canUseLive!==true)return {skip:'En selección de personaje: espera a que entre al mapa o salga.'};
 return {body:{action:'item',characterName:name,itemId:reward.itemId,level:reward.level}};
}

export function rewardLabel(reward){
 return reward.kind==='zen'?`${reward.amount.toLocaleString('es')} Zen`:`${reward.itemName}${reward.level?` +${reward.level}`:''}`;
}

/** Counts per row status for the summary line. */
export function compensationSummary(rows){
 const count=status=>rows.filter(row=>row.status===status).length;
 return {total:rows.length,ready:count('ready'),skipped:count('skipped'),applied:count('applied'),failed:count('failed'),pending:count('pending')};
}
