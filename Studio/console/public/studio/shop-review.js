import {stable,guid,fingerprint,assertLayout,layoutKey,ownerKey,shopItems} from './shop-model.js';
const same=(a,b)=>stable(a)===stable(b);
const sorted=rows=>[...rows].sort((a,b)=>String(a.id).localeCompare(String(b.id)));
const exactKeys=(value,keys)=>value&&typeof value==='object'&&!Array.isArray(value)&&same(Object.keys(value).sort(),[...keys].sort());
const safe=(value,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const itemKeys=['id','definitionId','itemSlot','level','durability','hasSkill','socketCount','petExperience','storePrice','storePriceDefinitionId','storePriceCoinType','options','sets'];
const semantic=option=>({optionId:option.optionId,level:option.level,index:option.index});
const orderedSemantic=rows=>rows.map(semantic).sort((a,b)=>stable(a).localeCompare(stable(b)));
export function snapshotStatus(layout){
 const snapshot=layout?.snapshot;
 if(!exactKeys(snapshot,['money','items'])||!safe(snapshot.money,0,2147483647)||!Array.isArray(snapshot.items)||snapshot.items.length!==layout.items.length||snapshot.items.length>100||new Set(snapshot.items.map(item=>item?.id)).size!==snapshot.items.length)throw new Error('Falta el estado persistido completo de la tienda.');
 const linkIds=new Set();
 for(const item of snapshot.items){
  const valid=exactKeys(item,itemKeys)&&guid(item.id)&&guid(item.definitionId)&&safe(item.itemSlot,0,119)&&safe(item.level,0,255)&&Number.isFinite(item.durability)&&item.durability>=0&&typeof item.hasSkill==='boolean'&&safe(item.socketCount,0,255)&&safe(item.petExperience,0,2147483647)&&(item.storePrice===null||safe(item.storePrice,0,2147483647))&&(item.storePriceDefinitionId===null||guid(item.storePriceDefinitionId))&&(item.storePriceCoinType===null||typeof item.storePriceCoinType==='string'&&item.storePriceCoinType.length>0&&item.storePriceCoinType.length<=64)&&Array.isArray(item.options)&&item.options.length<=100&&Array.isArray(item.sets)&&item.sets.length<=100&&item.sets.every(guid)&&new Set(item.sets).size===item.sets.length;
  if(!valid)throw new Error('El estado persistido contiene campos ausentes o inválidos.');
  for(const option of item.options){if(!exactKeys(option,['id','optionId','level','index'])||!guid(option.id)||!guid(option.optionId)||!safe(option.level,0,255)||!safe(option.index,0,2147483647)||linkIds.has(option.id))throw new Error('Faltan identidades, Levels o índices únicos de Options.');linkIds.add(option.id);}
  const display=layout.items.find(row=>row.id===item.id);
  if(!display||['definitionId','itemSlot','level','durability','hasSkill','socketCount'].some(key=>display[key]!==item[key])||!Array.isArray(display.options)||display.optionsTotal!==display.options.length||display.optionsTruncated!==false||!same(sorted(display.options.map(option=>({id:option.id,...semantic(option)}))),sorted(item.options))||display.snapshot&&!same(display.snapshot,item))throw new Error('La proyección persistida no coincide con los productos leídos.');
 }
 return snapshot;
}
function verifyRequestedOptions(proof,requested,source,proposed,next,saved){
 const caps=proof?.capabilities??proof,selected=proof?.selectedOptions,links=caps?.selectedOptionLinks??proof?.selectedOptionLinks,rules=caps?.optionRules;
 if(!proof||proof.selectedValid!==true||!same(selected,requested)||!['configurationId','merchantId','storageId'].every(key=>proof[key]===source[key])||proof.layoutFingerprint!==source.fingerprint||proof.definitionId!==proposed.definitionId||proof.level!==proposed.level||!fingerprint(proof.catalogFingerprint)||!Array.isArray(rules)||rules.some(rule=>!guid(rule.optionId))||new Set(rules.map(rule=>rule.optionId)).size!==rules.length||!Array.isArray(links)||links.length>100||links.some(link=>!exactKeys(link,['optionId','level','index'])||!guid(link.optionId)||!safe(link.level,0,255)||!safe(link.index,0,2147483647)))throw new Error('Faltan las capacidades independientes para verificar las Options persistidas.');
 const allowedIds=new Set(rules.map(rule=>rule.optionId)),oldOptions=saved?.options??[],oldExtra=oldOptions.filter(option=>!allowedIds.has(option.optionId)),newExtra=next.options.filter(option=>!allowedIds.has(option.optionId));
 if(!same(sorted(oldExtra),sorted(newExtra)))throw new Error('La edición cambió Options ajenas a las permitidas.');
 const actual=next.options.filter(option=>allowedIds.has(option.optionId));
 const expected=links.map(link=>{if(!allowedIds.has(link.optionId))throw new Error('El factory devolvió una Option fuera de las reglas verificadas.');const old=oldOptions.filter(option=>option.optionId===link.optionId);if(old.length>1)throw new Error('Las Options originales son ambiguas para esta edición.');const candidates=actual.filter(option=>option.optionId===link.optionId);if(candidates.length!==1||old.length&&candidates[0].id!==old[0].id)throw new Error('La edición no conserva la identidad de la Option retenida.');return {...link,index:old[0]?.index??link.index};});
 if(!same(orderedSemantic(actual),orderedSemantic(expected)))throw new Error('Las Options persistidas no coinciden con el factory verificado.');
 for(const option of actual)if(oldOptions.some(old=>old.id===option.id&&old.optionId!==option.optionId))throw new Error('Se reutilizó una identidad de Option para otra definición.');
}
function verifyCreatedItem(proof,proposed,next,display){
 const prototype=proof?.selectedItem??proof?.capabilities?.selectedItem,dimensions=proof?.dimensions??proof?.capabilities?.dimensions,keys=itemKeys.filter(key=>!['id','itemSlot'].includes(key));
 if(!exactKeys(prototype,keys)||!dimensions||!safe(dimensions.width,1,8)||!safe(dimensions.height,1,15)||display.width!==dimensions.width||display.height!==dimensions.height||proposed.width!==dimensions.width||proposed.height!==dimensions.height||!Array.isArray(prototype.options)||prototype.options.some(option=>!exactKeys(option,['optionId','level','index'])||!guid(option.optionId)||!safe(option.level,0,255)||!safe(option.index,0,2147483647)))throw new Error('Falta el factory independiente completo del nuevo Item y sus dimensiones.');
 for(const key of keys){if(key==='options')continue;const expected=key==='durability'&&proposed.quantity!==null?proposed.quantity:prototype[key];if(!same(next[key],expected))throw new Error('El nuevo Item contiene valores ajenos al factory verificado: '+key+'.');}
 if(!same(orderedSemantic(next.options),orderedSemantic(prototype.options)))throw new Error('Las Options nuevas no coinciden con el factory del Item.');
}
export function requestedShopItems(source,operations,after,sourceCapabilities={}){
 let items=structuredClone(source.items);
 for(const operation of operations){if(operation.type==='remove')items=items.filter(item=>item.id!==operation.itemId);else if(operation.type==='move')items=items.map(item=>item.id===operation.itemId?{...item,itemSlot:operation.itemSlot}:item);else if(operation.type==='update')items=items.map(item=>item.id===operation.itemId?{...item,level:operation.level,quantity:operation.quantity,verifiedCapabilities:sourceCapabilities[operation.itemId]}:item);else if(operation.type==='add'){const row=after.items.find(item=>item.clientId===operation.clientId);items.push({...row,id:operation.clientId,clientId:operation.clientId,definitionId:operation.definitionId,itemSlot:operation.itemSlot,level:operation.level,quantity:operation.quantity,isNew:true,verifiedCapabilities:sourceCapabilities[operation.clientId]});}}
 return items;
}
export function verifyShopChange(result,body,source=result?.layoutReview?.before,expectedItems=null,sourceCapabilities={}){
 const review=result?.layoutReview;
 if(!source||!review?.after)throw new Error('Falta la revisión completa de la tienda.');
 const {catalogSearchIndex,...persistedSource}=source;
 expectedItems??=requestedShopItems(source,body.operations,review.after,sourceCapabilities);
 if(result?.action!=='worldShopAssortment')throw new Error('La revisión no corresponde a un cambio de surtido.');
 if(!review||!same(review.request,body.operations)||!['configurationId','merchantId','storageId'].every(key=>source[key]===body[key]&&review.before?.[key]===body[key]&&review.after?.[key]===body[key])||source.fingerprint!==body.expectedFingerprint||!same(review.before,persistedSource))throw new Error('La revisión no corresponde a esta tienda y su lectura completa.');
 const change=result.change;if(!change||change.kind!=='shopAssortment'||change.id!==body.storageId||!['configurationId','merchantId','storageId'].every(key=>change[key]===body[key])||change.beforeFingerprint!==source.fingerprint||change.afterFingerprint!==review.after.fingerprint||!same(change.allocations,result.allocations))throw new Error('El cambio durable no corresponde a la revisión completa.');
 assertLayout(review.after);const before=snapshotStatus(review.before),after=snapshotStatus(review.after);
 if(!same(before,review.snapshotBefore)||!same(after,review.snapshotAfter)||!same(before.money,after.money))throw new Error('La revisión incluye cambios ajenos al surtido.');
 const allocations=result.allocations;if(!Array.isArray(allocations)||new Set(allocations.map(a=>a.clientId)).size!==allocations.length||new Set(allocations.map(a=>a.itemId)).size!==allocations.length||allocations.some(a=>!guid(a.clientId)||!guid(a.itemId)||before.items.some(item=>item.id===a.itemId)))throw new Error('Faltan las identidades reservadas de las nuevas ofertas.');
 const adds=body.operations.filter(op=>op.type==='add');if(adds.length!==allocations.length||adds.some(op=>!allocations.some(a=>a.clientId===op.clientId)))throw new Error('Las nuevas ofertas no corresponden al borrador.');
 const expectedIds=expectedItems.map(item=>item.isNew?allocations.find(a=>a.clientId===item.clientId)?.itemId:item.id).sort();
 if(!same(expectedIds,after.items.map(item=>item.id).sort()))throw new Error('La revisión agregó o retiró productos no solicitados.');
 for(const proposed of expectedItems){
  const allocation=proposed.isNew?allocations.find(a=>a.clientId===proposed.clientId):null,id=allocation?.itemId??proposed.id,saved=before.items.find(item=>item.id===id),next=after.items.find(item=>item.id===id),display=review.after.items.find(item=>item.id===id),update=body.operations.find(op=>op.type==='update'&&op.itemId===id),add=adds.find(op=>op.clientId===proposed.clientId),options=update?.options??add?.options??null;
  if(next.definitionId!==proposed.definitionId||next.itemSlot!==proposed.itemSlot||next.level!==proposed.level||proposed.quantity!==null&&next.durability!==proposed.quantity||allocation&&display.clientId!==allocation.clientId)throw new Error('Las posiciones, Levels o unidades revisados no coinciden.');
  if(proposed.isNew)verifyCreatedItem(proposed.verifiedCapabilities,proposed,next,display);
  if(saved){const allowed=['itemSlot',...(update?['level',...(update.quantity!==null?['durability']:[]),...(options?['hasSkill','options']:[])]:[])];const unchanged=item=>Object.fromEntries(Object.entries(item).filter(([key])=>!allowed.includes(key)));if(!same(unchanged(saved),unchanged(next)))throw new Error('Cambió un campo ajeno del producto '+id+'.');}
  if(options){const current=display.currentOptions;if(!current||['skill','luck','optionLevel','excellentOptions'].some(key=>current[key]!==options[key])||next.hasSkill!==options.skill||options.fenrirVariant!==null&&display.fenrirVariant!==options.fenrirVariant)throw new Error('Las Options revisadas no coinciden con las elegidas.');
   verifyRequestedOptions(proposed.verifiedCapabilities,options,source,proposed,next,saved);
   if(saved){const beforeDisplay=source.items.find(item=>item.id===id);if(!same(beforeDisplay.advancedOptions,display.advancedOptions))throw new Error('Ancient, Harmony o Sockets cambiaron fuera de la operación.');}
  }
 }
 if(result.targetId!==body.storageId||result.restartRequired!==true||result.loadedValuesVerified!==false||result.configurationId!==body.configurationId||result.merchantId!==body.merchantId||result.storageId!==body.storageId)throw new Error('El destino de confirmación no coincide con el surtido.');
 return {count:body.operations.length,merchant:source.npcName,before:review.before,after:review.after,operations:body.operations};
}
export function verifyShopPreview(result,body,source,expectedItems){
 if(typeof result?.id!=='string'||!/^[a-f0-9]{48}$/.test(result.id)||typeof result.title!=='string'||!result.title||!Number.isFinite(Date.parse(result.expiresAt))||Date.parse(result.expiresAt)<=Date.now())throw new Error('OpenMU no devolvió una revisión vigente.');
 return verifyShopChange(result,body,source,expectedItems);
}
export function operationMarker(result,body){return {operationId:result.id,action:'worldShopAssortment',configurationId:body.configurationId,merchantId:body.merchantId,storageId:body.storageId,beforeFingerprint:body.expectedFingerprint,expectedFingerprint:result.layoutReview.after.fingerprint};}
export function validMarker(marker){return marker?.action==='worldShopAssortment'&&typeof marker.operationId==='string'&&/^[a-f0-9]{48}$/.test(marker.operationId)&&['configurationId','merchantId','storageId'].every(key=>guid(marker[key]))&&fingerprint(marker.beforeFingerprint)&&fingerprint(marker.expectedFingerprint);}
export function verifyShopSavedLayout(layout,marker){
 if(!validMarker(marker)||ownerKey(layout)!==ownerKey(marker)||layout.fingerprint!==marker.expectedFingerprint)throw new Error('La tienda guardada todavía no coincide con el cambio revisado. No repitas la operación.');
 assertLayout(layout);snapshotStatus(layout);return true;
}
export function verifyShopSaved(layout,history,marker){
 verifyShopSavedLayout(layout,marker);
 const rows=history?.items;if(!Array.isArray(rows)||rows.length>100||!rows.some(row=>row.id===marker.operationId&&row.status==='aplicado'&&row.scope==='world'&&row.configurationId===marker.configurationId&&row.merchantId===marker.merchantId&&row.storageId===marker.storageId&&row.action===marker.action&&row.beforeFingerprint===marker.beforeFingerprint&&row.afterFingerprint===marker.expectedFingerprint))throw new Error('El Historial aún no confirma esta operación y su tienda exacta. No repitas el cambio.');
 return true;
}
