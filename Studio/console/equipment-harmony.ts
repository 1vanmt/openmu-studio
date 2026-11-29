import {snapshotStatus,selectedItem} from './public/studio/model.js';
import {harmonyProposal} from './public/studio/harmony-model.js';
/** Existing offline update tool, with a separately whitelisted Harmony-only intent. */
export function prepareHarmony(body:any,state:any){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='action,characterName,payload'||body.action!=='equipmentHarmony'||typeof body.characterName!=='string'||!/^[a-zA-Z0-9]{3,10}$/.test(body.characterName)||body.characterName!==state?.identity?.characterName)throw new Error('La propuesta Harmony no corresponde al personaje seleccionado.');
 const source=snapshotStatus(state);if(!source.ready)throw new Error(source.message);
 const payload=body.payload,keys=['catalogFingerprint','itemId','level','optionId','storage'];
 if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).sort().join(',')!==keys.join(','))throw new Error('Harmony requiere exactamente Item, origen, Option, Level y catálogo revisado.');
 const entry=selectedItem(state,{id:payload.itemId,storage:payload.storage});if(!entry)throw new Error('El Item ya no pertenece al origen seleccionado. Actualiza.');
 if(payload.catalogFingerprint!==entry.item.editCapabilities?.harmonyDetails?.catalogFingerprint)throw new Error('El catálogo Harmony cambió. Actualiza y vuelve a revisar.');
 const context={identity:state.identity,item:entry.item,storage:entry.storage,online:state.online,accountOnline:state.accountOnline},proposal=harmonyProposal(context,{optionId:payload.optionId,level:payload.level});
 return {tool:'characters_update' as const,args:{characterName:state.identity.characterName,patch:JSON.stringify({equipmentHarmony:proposal.body.payload})},title:`${proposal.after.optionId===null?'Quitar Harmony de':'Ajustar Harmony en'} ${typeof entry.item.name==='string'?entry.item.name.split('||')[0]:entry.item.name?.valueInNeutralLanguage??'Item'} de ${state.identity.characterName}`};
}
