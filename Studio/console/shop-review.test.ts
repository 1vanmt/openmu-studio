import {describe,expect,test} from 'bun:test';
import {operationMarker,requestedShopItems,snapshotStatus,validMarker,verifyShopChange,verifyShopPreview,verifyShopSavedLayout} from './public/studio/shop-review.js';
import {clone,fp,id,layout,offer,preview} from './shop-test-fixtures';

const body=(operations:any[],source:any=layout())=>({action:'worldShopAssortment',configurationId:source.configurationId,merchantId:source.merchantId,storageId:source.storageId,expectedFingerprint:source.fingerprint,operations});

describe('shop snapshot',()=>{
 test('accepts the stored state that matches the display',()=>{
  const source=layout();
  expect(snapshotStatus(source).items).toHaveLength(1);
 });
 test('refuses a snapshot whose items differ from what is displayed',()=>{
  const source=layout();source.snapshot.items[0].level=9;
  expect(()=>snapshotStatus(source)).toThrow();
  const missing=layout();missing.snapshot.items=[];
  expect(()=>snapshotStatus(missing)).toThrow();
 });
});

describe('shop review',()=>{
 test('a removal is verified against the reviewed change',()=>{
  const source=layout([offer(10,0),offer(11,3)]);
  const request=body([{type:'remove',itemId:id(10)}],source);
  const result=preview(request,source);
  const checked=verifyShopChange(result,request,source);
  expect(checked.count).toBe(1);
  expect(checked.after.items.map((item:any)=>item.id)).toEqual([id(11)]);
 });
 test('a move changes only the slot',()=>{
  const source=layout();
  const request=body([{type:'move',itemId:id(10),itemSlot:9}],source);
  expect(verifyShopChange(preview(request,source),request,source).operations).toEqual(request.operations);
  expect(requestedShopItems(source,request.operations,preview(request,source).layoutReview.after)[0].itemSlot).toBe(9);
 });
 test('a review for another shop or fingerprint is refused',()=>{
  const source=layout();
  const request=body([{type:'remove',itemId:id(10)}],source);
  const result=preview(request,source);
  expect(()=>verifyShopChange(result,{...request,expectedFingerprint:fp('e')},source)).toThrow();
  expect(()=>verifyShopChange(result,{...request,storageId:id(501)},source)).toThrow();
  expect(()=>verifyShopChange({...result,action:'worldShop'},request,source)).toThrow('surtido');
  expect(()=>verifyShopChange({},request,source)).toThrow('Falta la revisión');
 });
 test('a review that also removes an unrequested product is refused',()=>{
  const source=layout([offer(10,0),offer(11,3)]);
  const request=body([{type:'remove',itemId:id(10)}],source);
  const result=preview(request,source);
  const tampered=clone(result);
  tampered.layoutReview.after.items=[];tampered.layoutReview.after.snapshot.items=[];tampered.layoutReview.snapshotAfter.items=[];
  expect(()=>verifyShopChange(tampered,request,source)).toThrow();
 });
 test('a pending review needs its identity and a future expiry',()=>{
  const source=layout();
  const request=body([{type:'remove',itemId:id(10)}],source);
  const result=preview(request,source);
  expect(()=>verifyShopPreview({...result,id:'short'},request,source)).toThrow('vigente');
  expect(()=>verifyShopPreview({...result,expiresAt:new Date(Date.now()-1000).toISOString()},request,source)).toThrow('vigente');
  expect(verifyShopPreview(result,request,source).count).toBe(1);
 });
});

describe('shop markers',()=>{
 test('mark the reviewed operation without any token',()=>{
  const source=layout();
  const request=body([{type:'remove',itemId:id(10)}],source);
  const result=preview(request,source);
  const marker=operationMarker(result,request);
  expect(validMarker(marker)).toBe(true);
  expect(JSON.stringify(marker)).not.toContain('confirmationToken');
  expect(validMarker({...marker,operationId:'x'})).toBe(false);
  expect(validMarker({...marker,action:'worldShop'})).toBe(false);
 });
 test('the saved layout must show the reviewed outcome',()=>{
  const source=layout();
  const request=body([{type:'remove',itemId:id(10)}],source);
  const result=preview(request,source);
  const marker=operationMarker(result,request);
  const saved=result.layoutReview.after;
  expect(verifyShopSavedLayout(saved,marker)).toBe(true);
  expect(()=>verifyShopSavedLayout(source,marker)).toThrow('todavía no coincide');
 });
});
