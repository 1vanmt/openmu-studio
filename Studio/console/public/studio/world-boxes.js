import {mapGuid} from './map-identity-model.js';

export const boxKinds=Object.freeze({
 luck:{name:'Box of Luck',level:0},
 'sacred-star':{name:'Star of the Sacred Birth',level:1},
 firecracker:{name:'Firecracker',level:2},
 'love-heart':{name:'Heart of Love',level:3},
 'silver-medal':{name:'Silver Medal',level:5},
 'gold-medal':{name:'Gold Medal',level:6},
 heaven:{name:'Box of Heaven',level:7},
 'dark-lord-heart':{name:'Heart of Dark Lord',level:13}
});
export const validBoxKind=kind=>typeof kind==='string'&&Object.hasOwn(boxKinds,kind);
const guid=value=>mapGuid(value)&&value!=='00000000-0000-0000-0000-000000000000';
const fingerprint=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const integer=(value,max)=>Number.isSafeInteger(value)&&value>=0&&value<=max;
const chance=value=>Number.isFinite(value)&&value>=0&&value<=1;
const text=(value,max=300)=>typeof value==='string'&&value.length<=max;
const unique=rows=>new Set(rows.map(row=>row.toLowerCase())).size===rows.length;
const exact=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const sorted=ids=>[...ids].sort();

export function verifyBoxRequest(body){
 if(!validBoxKind(body?.boxKind)||!guid(body.configurationId)||!guid(body.boxId)||!guid(body.groupId)
  ||[body.addItemId,body.removeItemId].some(value=>value!==null&&!guid(value))
  ||(body.addItemId?.toLowerCase()??null)===(body.removeItemId?.toLowerCase()??null))throw Error('Elige una caja y un cambio de recompensa válidos.');
}

export function boxSnapshot(value,request){
 return exact(value,['boxId','boxKind','sourceItemLevel','groupId','contextFingerprint','eligibilityFingerprint','itemIds'])
  &&guid(value.boxId)&&guid(value.groupId)&&validBoxKind(value.boxKind)&&value.sourceItemLevel===boxKinds[value.boxKind].level
  &&value.boxId===request.boxId&&value.boxKind===request.boxKind&&value.groupId===request.groupId
  &&fingerprint(value.contextFingerprint)&&fingerprint(value.eligibilityFingerprint)&&Array.isArray(value.itemIds)
  &&value.itemIds.length>0&&value.itemIds.length<=100&&value.itemIds.every(guid)&&unique(value.itemIds);
}

export function verifyBoxPreview(result,request){
 verifyBoxRequest(request);
 const {before,after}=result;
 if(!boxSnapshot(before,request)||!boxSnapshot(after,request)||before.contextFingerprint!==after.contextFingerprint
  ||request.addItemId&&before.itemIds.includes(request.addItemId)
  ||request.removeItemId&&!before.itemIds.includes(request.removeItemId))throw Error('La revisión no corresponde a la regla y la caja elegidas.');
 const items=before.itemIds.filter(id=>id!==request.removeItemId);
 if(request.addItemId)items.push(request.addItemId);
 if(JSON.stringify(sorted(items))!==JSON.stringify(sorted(after.itemIds)))throw Error('La lista revisada contiene un cambio de Items diferente.');
 return true;
}

export function verifySavedBox(saved,expected,request){
 if(!boxSnapshot(saved,request)||!boxSnapshot(expected,request)
  ||saved.contextFingerprint!==expected.contextFingerprint||saved.eligibilityFingerprint!==expected.eligibilityFingerprint
  ||JSON.stringify(sorted(saved.itemIds))!==JSON.stringify(sorted(expected.itemIds)))throw Error('La caja guardada no coincide con la revisión.');
 return true;
}

const item=row=>guid(row?.id)&&text(row.name)&&integer(row.group,255)&&integer(row.number,65535)
 &&typeof row.isActive==='boolean'&&typeof row.eligible==='boolean'&&integer(row.maximumItemLevel,255);
export function boxReadStatus(data,kind,configurationId){
 const rows=data?.rules;
 const valid=validBoxKind(kind)&&guid(data?.configurationId)&&data.configurationId===configurationId&&guid(data.boxId)
  &&data.boxKind===kind&&data.sourceItemLevel===boxKinds[kind].level&&typeof data.isActive==='boolean'
  &&integer(data.requiredCharacterLevel,65535)&&Array.isArray(rows)&&rows.length<=12
  &&rows.every(row=>guid(row?.id)&&text(row.description)&&text(row.itemType,48)&&text(row.dropEffect,96)
   &&chance(row.chance)&&chance(row.effectiveChance)&&Number.isSafeInteger(row.moneyAmount)
   &&integer(row.minimumLevel,255)&&integer(row.maximumLevel,255)&&row.minimumLevel<=row.maximumLevel
   &&integer(row.requiredCharacterLevel,65535)&&(row.editBlock===null||text(row.editBlock,64))
   &&integer(row.itemsTotal,65535)&&Array.isArray(row.items)&&row.items.length===Math.min(100,row.itemsTotal)
   &&row.items.every(item)&&unique(row.items.map(entry=>entry.id)))
  &&unique(rows.map(row=>row.id))&&rows.reduce((sum,row)=>sum+row.effectiveChance,0)<=1.00000000001
  &&typeof data.otherItemEffectOnly==='boolean'&&(data.otherItem===null?!data.otherItemEffectOnly:kind==='firecracker'&&validOtherItem(data.otherItem));
 return {ready:!!valid,message:valid?'':'OpenMU no confirmó la variante y su lista de recompensas.'};
}

function validOtherItem(row){
 return guid(row?.id)&&text(row.name)&&row.group===14&&row.number===63&&typeof row.isActive==='boolean';
}

export function boxCatalog(result,scope){
 for(const key of ['configurationId','boxId','boxKind','groupId','offset','limit']){
  if(result?.[key]!==scope[key])throw Error('El catálogo no corresponde a la caja y al grupo elegidos.');
 }
 if(!Number.isSafeInteger(result.total)||result.total<0||!Array.isArray(result.items)
  ||result.items.length!==Math.max(0,Math.min(scope.limit,result.total-scope.offset))
  ||result.items.some(row=>!item(row)||row.isActive!==true||row.eligible!==true)||!unique(result.items.map(row=>row.id)))throw Error('El catálogo de premios es incompleto.');
 return {configurationId:scope.configurationId,boxId:scope.boxId,boxKind:scope.boxKind,groupId:scope.groupId,
  offset:scope.offset,limit:scope.limit,total:result.total,items:result.items.map(row=>({
   id:row.id,name:row.name,group:row.group,number:row.number,isActive:row.isActive,eligible:row.eligible,maximumItemLevel:row.maximumItemLevel
  }))};
}

export const boxRuleKey=(data,groupId)=>JSON.stringify([data?.configurationId,data?.boxId,data?.boxKind,groupId]);

export function boxRewardRequest(data,row,catalog,fields){
 if(!data.isActive||row.editBlock!==null)throw Error('La regla elegida está disponible para consulta.');
 const addItemId=fields.addItemId||null,removeItemId=fields.removeItemId||null;
 const body={configurationId:data.configurationId,boxId:data.boxId,boxKind:data.boxKind,groupId:row.id,addItemId,removeItemId};
 verifyBoxRequest(body);
 if(removeItemId&&!addItemId&&!row.items.some(item=>item.id!==removeItemId&&item.isActive))throw Error('El grupo debe conservar al menos un premio activo.');
 if(addItemId&&(boxRuleKey(catalog,catalog?.groupId)!==boxRuleKey(data,row.id)||!catalog.items.some(item=>item.id===addItemId))
  ||removeItemId&&!row.items.some(item=>item.id===removeItemId))throw Error('Elige las recompensas de la lista actual de este grupo.');
 return body;
}
