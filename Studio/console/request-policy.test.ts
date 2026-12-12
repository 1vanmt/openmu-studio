import {describe,expect,test} from 'bun:test';
import {mutationPolicy,previewBlockedWrites} from './request-policy';

describe('preview copy of Studio',()=>{
 test('refuses every manual resolution, backup link and dispatch marker write',()=>{
  for(const path of ['/api/operations/manual/preview','/api/operations/manual/apply','/api/operations/manual/cancel','/api/backup-export/start','/api/studio-accounts/dispatch/preview','/api/studio-accounts/dispatch/clear','/api/studio-accounts/close-pending','/api/studio-cash-shop/coins'])
   expect(previewBlockedWrites).toContain(path);
 });
 test('the origin guard also refuses preview writes',()=>{
  const request=new Request('http://127.0.0.1:8091/api/backup-export/start',{method:'POST',headers:{host:'127.0.0.1:8091',origin:'http://127.0.0.1:8091','content-type':'application/json'},body:'{}'});
  expect(mutationPolicy(request,{previewMode:true,port:8091}).allowed).toBe(false);
  expect(mutationPolicy(request,{previewMode:false,port:8091}).allowed).toBe(true);
 });
});
