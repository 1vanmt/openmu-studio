import {snapshotStatus,selectedItem} from './public/studio/model.js';
import {socketProposal} from './public/studio/socket-model.js';
import {captureSocketProof} from './socket-reconciliation';
/** A separately whitelisted exclusive intent on the existing offline update tool. */
export function prepareSockets(body:any,state:any){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='action,characterName,payload'||body.action!=='equipmentSockets'||typeof body.characterName!=='string'||!/^[a-zA-Z0-9]{3,10}$/.test(body.characterName)||body.characterName!==state?.identity?.characterName)throw Error('La propuesta Sockets no corresponde al personaje seleccionado.');
 const source=snapshotStatus(state);if(!source.ready)throw Error(source.message);
 const payload=body.payload;if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).sort().join(',')!=='bonusMode,catalogFingerprint,itemId,slots,socketCount,storage')throw Error('Sockets requiere exactamente Item, origen, Count, slots, Bonus y catálogo.');
 const entry=selectedItem(state,{id:payload.itemId,storage:payload.storage});if(!entry)throw Error('El Item ya no pertenece al origen seleccionado.');
 if(payload.catalogFingerprint!==entry.item.editCapabilities?.socketDetails?.catalogFingerprint)throw Error('El catálogo Sockets cambió. Actualiza y vuelve a revisar.');
 captureSocketProof(state,state.identity,payload);
 const proposal=socketProposal({identity:state.identity,item:entry.item,storage:entry.storage,online:state.online,accountOnline:state.accountOnline},{socketCount:payload.socketCount,slots:payload.slots,bonusMode:payload.bonusMode});
 return {tool:'characters_update' as const,args:{characterName:state.identity.characterName,patch:JSON.stringify({equipmentSockets:proposal.body.payload})},title:`Editar Sockets en ${proposal.target.item} de ${state.identity.characterName}`};
}
