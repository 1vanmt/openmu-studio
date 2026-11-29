import {socketProposal,expectedSocketLinkPlan,socketStatus,socketSlotDescription} from './socket-model.js';
const stable=value=>JSON.stringify(value,(_,row)=>row&&typeof row==='object'&&!Array.isArray(row)?Object.fromEntries(Object.entries(row).sort(([a],[b])=>a.localeCompare(b))):row);
const equal=(a,b)=>stable(a)===stable(b);
const sorted=rows=>[...rows].sort((a,b)=>stable(a).localeCompare(stable(b)));
const semantic=rows=>rows.map(({id:_id,...row})=>row);
export function sameSocketLinkPlan(actual,expected){return actual&&Object.keys(actual).sort().join(',')==='create,preserved,removedLinkIds'&&['create','preserved','removedLinkIds'].every(key=>Array.isArray(actual[key])&&equal(sorted(actual[key]),sorted(expected[key])));}
export function validateSocketReview(before,after,item,storage,proposal){
 if(!before||!after||[before,after].some(row=>row.itemId!==item.id||row.storage!==storage||row.slot!==item.itemSlot||row.level!==item.level)||Object.keys(before).sort().join(',')!=='itemId,level,slot,slots,socketBonusOptions,socketCount,storage'||Object.keys(after).sort().join(',')!=='itemId,level,linkPlan,policy,requirements,slot,slots,socketBonusOptions,socketCount,storage')throw Error('La revisión Sockets no identifica el Item original y su ubicación.');
 const beforeSlots=proposal.before.slots.map(row=>({...row,name:row.optionId===null?null:item.advancedOptions.socketOptions.find(link=>link.index===row.index)?.name}));
 if(before.socketCount!==proposal.before.socketCount||!equal(before.slots,beforeSlots)||!equal(before.socketBonusOptions,semantic(item.advancedOptions.socketBonusOptions)))throw Error('Sockets cambió desde la selección. Actualiza antes de revisar.');
 if(after.socketCount!==proposal.after.socketCount||!Array.isArray(after.slots)||after.slots.length!==proposal.after.slots.length||after.slots.some((row,index)=>!row||Object.keys(row).sort().join(',')!=='index,level,name,optionId'||row.index!==proposal.after.slots[index].index||row.optionId!==proposal.after.slots[index].optionId||row.level!==proposal.after.slots[index].level||(row.optionId===null?row.name!==null:typeof row.name!=='string'||!row.name.trim()||row.name.length>4096)))throw Error('Los Seeds o Sphere Levels revisados no coinciden con la propuesta.');
 const bonuses=proposal.after.bonus?semantic([proposal.after.bonus]):[];
 if(!equal(after.socketBonusOptions,bonuses)||!sameSocketLinkPlan(after.linkPlan,expectedSocketLinkPlan(item,proposal.after)))throw Error('La revisión no conserva los vínculos correctos o intenta crear un Socket Bonus.');
}
export function socketPreviewFields(result,body,data,language){
 const t=(es,en)=>language==='en'?en:es;
 if(result?.before?.id!==data?.identity?.characterId||result?.after?.id!==data?.identity?.characterId||body.characterName!==data.identity.characterName)throw Error('La revisión Sockets pertenece a otro personaje.');
 const entries=[...(data.inventory??[]).map(item=>({item,storage:'inventory'})),...(data.vault??[]).map(item=>({item,storage:'vault'}))].filter(row=>row.item.id===body.payload?.itemId&&row.storage===body.payload?.storage);if(entries.length!==1)throw Error('El Item Sockets cambió de origen.');
 const {item,storage}=entries[0],context={identity:data.identity,item,storage,online:data.online,accountOnline:data.accountOnline},proposal=socketProposal(context,{socketCount:body.payload.socketCount,slots:body.payload.slots,bonusMode:body.payload.bonusMode},language);
 if(body.payload.catalogFingerprint!==item.editCapabilities.socketDetails.catalogFingerprint)throw Error('El catálogo Sockets cambió. Actualiza y vuelve a revisar.');
 validateSocketReview(result.before.equipmentSockets,result.after.equipmentSockets,item,storage,proposal);
 const status=socketStatus(context,language),describe=rows=>rows.map(row=>{const detail=socketSlotDescription(status,row,language);return '#'+(row.index+1)+' · '+detail.name+' · '+detail.effect;}).join(' | ')||t('Sin Sockets','No Sockets');
 return {'Cuenta':proposal.target.account,'Personaje':proposal.target.character,'Item':proposal.target.item,'Origen':proposal.target.location,'Item Level':'+'+item.level,'Count actual':proposal.before.socketCount,'Count propuesto':proposal.after.socketCount,'Sockets actuales':describe(proposal.before.slots),'Sockets propuestos':describe(proposal.after.slots),'Socket Bonus actual':proposal.before.bonus?.name??t('Sin Bonus','No Bonus'),'Socket Bonus propuesto':proposal.after.bonus?t('Conservar ','Keep ')+proposal.after.bonus.name:t('Sin Bonus','No Bonus'),'Se conserva':t('El mismo Item, Level, Durability, Guardian 380, otras Options, Stats, Skills y Zen','Item, Level, Durability, Guardian 380, other Options, Stats, Skills and Zen')};
}
