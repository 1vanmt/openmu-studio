const guid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const id=value=>typeof value==='string'&&guid.test(value)&&value!==zero;
const digest=value=>typeof value==='string'&&/^[0-9a-f]{64}$/i.test(value);
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const shape=(row,keys)=>record(row)&&Object.keys(row).length===keys.length&&keys.every(key=>Object.hasOwn(row,key));
const int=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const MAX_INT=2147483647;
export const MAX_PRODUCT_SECONDS=31536000;
const invalid=()=>{throw Error('Los datos del producto de Cash Shop son inválidos. / The Cash Shop product data is invalid.');};
const productKeys=['itemDefinitionId','itemLevel','quantity','durationSeconds','productSequence','priceSequence','price'];

/** Checks the values of a new product; price is null for a bundle component. */
export function checkNewProduct(value){
 if(!shape(value,productKeys)||!id(value.itemDefinitionId)||!int(value.itemLevel,0,15)||!int(value.quantity,1,255)
  ||!int(value.durationSeconds,0,MAX_PRODUCT_SECONDS)||!int(value.productSequence,0,MAX_INT)||!int(value.priceSequence,0,MAX_INT)
  ||!(value.price===null||int(value.price,0,MAX_INT)))invalid();
 return {...value,itemDefinitionId:value.itemDefinitionId.toLowerCase()};
}

export function cashShopProductCommand(value){
 const keys=['kind','catalogId','packageId','operationId','fingerprint','apply',value?.kind==='add'?'product':'productId'];
 if(value?.apply===true)keys.push('confirmationToken');
 if(!shape(value,keys)||!['add','delete'].includes(value.kind)||!id(value.catalogId)||!id(value.packageId)||!id(value.operationId)
  ||!digest(value.fingerprint)||typeof value.apply!=='boolean'||value.apply&&!digest(value.confirmationToken)
  ||value.kind==='delete'&&!id(value.productId))invalid();
 return {...value,catalogId:value.catalogId.toLowerCase(),packageId:value.packageId.toLowerCase(),operationId:value.operationId.toLowerCase(),
  fingerprint:value.fingerprint.toUpperCase(),...(value.kind==='add'?{product:checkNewProduct(value.product)}:{productId:value.productId.toLowerCase()})};
}

/** The body OpenMU expects: absent members are explicit nulls. */
export function cashShopProductBody(command){
 return {kind:command.kind,catalogId:command.catalogId,packageId:command.packageId,productId:command.productId??null,product:command.product??null,
  operationId:command.operationId,fingerprint:command.fingerprint,apply:command.apply,confirmationToken:command.confirmationToken??null};
}

const existing=row=>shape(row,['productId',...productKeys.filter(key=>key!=='itemDefinitionId'),'itemDefinitionId','itemName'])&&id(row.productId)
 &&int(row.productSequence,0,MAX_INT)&&int(row.priceSequence,0,MAX_INT)&&(row.price===null||int(row.price,-2147483648,MAX_INT))
 &&(row.itemDefinitionId===null||id(row.itemDefinitionId))&&(row.itemName===null||typeof row.itemName==='string');

export function verifyCashShopProductChange(result,command){
 const before=result?.change?.before,after=result?.change?.after;
 if(!record(before)||before.catalogId!==command.catalogId||before.packageId!==command.packageId||before.fingerprint?.toUpperCase()!==command.fingerprint
  ||before.isForSale!==false||!Array.isArray(before.products)||before.products.length>100||!before.products.every(existing)||!record(after))invalid();
 if(command.kind==='add'){
  const added=after.added,p=command.product;
  if(!shape(after,['added','productCount'])||after.productCount!==before.products.length+1||!record(added)
   ||added.itemDefinitionId!==p.itemDefinitionId||typeof added.itemName!=='string'
   ||['itemLevel','quantity','durationSeconds','productSequence','priceSequence'].some(key=>added[key]!==p[key])
   ||added.price!==(before.isBundle?null:p.price)||p.price!==null===before.isBundle)invalid();
 }else{
  const removed=after.removed;
  if(!shape(after,['removed','productCount'])||after.productCount!==before.products.length-1||!existing(removed)||removed.productId!==command.productId
   ||!before.products.some(row=>JSON.stringify(row)===JSON.stringify(removed)))invalid();
 }
 if(command.apply?result.status!=='applied':!digest(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt)))invalid();
 return result;
}
