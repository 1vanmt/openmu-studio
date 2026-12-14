import {expect,test} from 'bun:test';
import {studioCashShopProduct} from './studio-cash-shop-product';
import {cashShopProductBody,cashShopProductCommand,checkNewProduct,verifyCashShopProductChange} from './public/studio/cash-shop-product-model.js';
import {readNewProduct} from './public/studio/cash-shop-product-editor.js';

const catalogId='94fdc146-70ba-4c98-b053-1ddf408a4201',packageId='94fdc146-70ba-4c98-b053-1ddf408a4202';
const jewelId='94fdc146-70ba-4c98-b053-1ddf408a4203',operationId='94fdc146-70ba-4c98-b053-1ddf408a4204';
const fingerprint='C'.repeat(64),confirmationToken='2'.repeat(64);
const products=Array.from({length:19},(_,index)=>({productId:'94fdc146-70ba-4c98-b053-'+(100000000000+index),productSequence:100+index,priceSequence:200+index,
 price:100,itemDefinitionId:jewelId,itemName:'Jewel of Bless',itemLevel:0,quantity:1+index,durationSeconds:0}));
const before={catalogId,packageId,packageSequence:7,name:'QA Jewels',coinType:'WCoinC',isBundle:false,productId:null,priceSequence:null,productSequence:null,
 price:null,isForSale:false,fingerprint,products};
const product={itemDefinitionId:jewelId,itemLevel:0,quantity:10,durationSeconds:0,productSequence:900,priceSequence:901,price:250};
const add={kind:'add',catalogId,packageId,operationId,fingerprint,apply:false,product};
const added={productSequence:900,priceSequence:901,price:250,itemDefinitionId:jewelId,itemName:'Jewel of Bless',itemLevel:0,quantity:10,durationSeconds:0};
const addPreview={change:{before,after:{added,productCount:20}},confirmationToken,expiresAt:'2026-12-30T00:00:00.000Z',restartRequired:true};
const remove={kind:'delete',catalogId,packageId,operationId,fingerprint,apply:false,productId:products[3].productId};
const removePreview={change:{before,after:{removed:products[3],productCount:18}},confirmationToken,expiresAt:'2026-12-30T00:00:00.000Z'};
const request=(cookie='OpenMU.AdminPanel.Auth=example; studio_session=local')=>
 new Request('http://127.0.0.1:8091/api/studio-cash-shop/product',{headers:{host:'127.0.0.1:8091',cookie}});

test('product commands carry either a complete new product or the exact product to delete',()=>{
 expect(cashShopProductCommand(add)).toEqual(add);
 expect(cashShopProductCommand(remove)).toEqual(remove);
 expect(cashShopProductBody(cashShopProductCommand(add))).toEqual({...add,productId:null,confirmationToken:null});
 expect(()=>cashShopProductCommand({...add,productId:remove.productId})).toThrow();
 expect(()=>cashShopProductCommand({...remove,product})).toThrow();
 expect(()=>cashShopProductCommand({...add,apply:true})).toThrow();
 expect(()=>checkNewProduct({...product,quantity:0})).toThrow();
 expect(()=>checkNewProduct({...product,durationSeconds:31536001})).toThrow();
 expect(()=>checkNewProduct({...product,price:-1})).toThrow();
 expect(checkNewProduct({...product,price:null}).price).toBeNull();
});

test('verification binds the reviewed package, values and the off-sale state',()=>{
 expect(verifyCashShopProductChange(addPreview,add)).toEqual(addPreview);
 expect(verifyCashShopProductChange({status:'applied',change:addPreview.change},{...add,apply:true,confirmationToken}).status).toBe('applied');
 expect(()=>verifyCashShopProductChange({...addPreview,change:{before,after:{added:{...added,quantity:11},productCount:20}}},add)).toThrow();
 expect(()=>verifyCashShopProductChange({...addPreview,change:{before:{...before,isForSale:true},after:addPreview.change.after}},add)).toThrow();
 expect(()=>verifyCashShopProductChange({...addPreview,change:{before:{...before,isBundle:true},after:addPreview.change.after}},add)).toThrow();
 expect(verifyCashShopProductChange(removePreview,remove)).toEqual(removePreview);
 expect(()=>verifyCashShopProductChange({...removePreview,change:{before,after:{removed:{...products[3],price:1},productCount:18}}},remove)).toThrow();
 expect(()=>verifyCashShopProductChange({...removePreview,change:{before,after:{removed:products[4],productCount:18}}},remove)).toThrow();
});

test('the add form resolves an exact catalog Item and bounds every value',()=>{
 const items=[{id:jewelId,name:'Jewel of Bless',group:14,number:13,maxLevel:0},{id:packageId,name:'Jewel of Soul',group:14,number:14,maxLevel:0}];
 const form=(values:Record<string,string>)=>new Map(Object.entries({item:'Jewel of Bless',level:'0',quantity:'10',hours:'0',productSequence:'900',priceSequence:'901',price:'250',...values}));
 expect(readNewProduct(form({}),items,false)).toEqual({value:product});
 expect(readNewProduct(form({item:'#14/13'}),items,false).value?.itemDefinitionId).toBe(jewelId);
 const twins=[...items,{id:catalogId,name:'Jewel of Bless',group:12,number:13,maxLevel:0}];
 expect(readNewProduct(form({}),twins,false).error).toBeDefined();
 expect(readNewProduct(form({item:'#12/13'}),twins,false).value?.itemDefinitionId).toBe(catalogId);
 expect(readNewProduct(form({}),items,true).value?.price).toBeNull();
 expect(readNewProduct(form({item:'Jewel'}),items,false).error).toBeDefined();
 expect(readNewProduct(form({level:'1'}),items,false).error).toBeDefined();
 expect(readNewProduct(form({hours:'9000'}),items,false).error).toBeDefined();
 expect(readNewProduct(form({price:''}),items,false).error).toBeDefined();
});

test('bridge posts the explicit body, forwards a refusal reason, and treats an unverifiable receipt as unconfirmed',async()=>{
 const fetcher=(async(url:string,init:RequestInit)=>{
  expect(url).toBe('http://127.0.0.1:8090/api/studio-cash-shop/product');
  expect(init).toMatchObject({method:'POST',headers:{Cookie:'OpenMU.AdminPanel.Auth=example',Origin:'http://127.0.0.1:8091','Content-Type':'application/json'}});
  expect(JSON.parse(String(init.body))).toEqual({...remove,product:null,confirmationToken:null});
  return Response.json(removePreview);
 }) as typeof fetch;
 expect(await studioCashShopProduct(request(),remove,fetcher)).toEqual(removePreview);
 await expect(studioCashShopProduct(request('studio_session=local'),remove,fetcher)).rejects.toMatchObject({status:428});
 const refusal=(async()=>Response.json({error:'2 Cash Shop storage items of players refer to this product.'},{status:409})) as typeof fetch;
 await expect(studioCashShopProduct(request(),remove,refusal)).rejects.toMatchObject({status:409,message:'2 Cash Shop storage items of players refer to this product.'});
 await expect(studioCashShopProduct(request(),{...remove,apply:true,confirmationToken},(async()=>Response.json(removePreview)) as typeof fetch)).rejects.toMatchObject({status:503});
});
