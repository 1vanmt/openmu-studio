import {describe,expect,test} from 'bun:test';
import {createRecoveryTools,renderDispatchMarker,renderManualResolution} from './public/studio/history-recovery.js';
import {createHistoryState,historyCaption,renderHistory,validateHistoryPage} from './public/studio/history-model.js';
import {recoveryResolved} from './public/studio/operation-recovery.js';

const id='c'.repeat(48),auditId='11111111-2222-4333-8444-555555555555';
function fakeApi(responses:Record<string,(body:any)=>any>){
 const calls:any[]=[];
 return {calls,api:async(path:string,body:any)=>{calls.push([path,body]);const handler=responses[path];if(!handler)throw new Error('unexpected '+path);return handler(body);}};
}

describe('history manual resolution UI',()=>{
 test('reviews, requires an outcome and a note, and applies with the review token',async()=>{
  const state:any={...createHistoryState(),phase:'idle',owner:'a'.repeat(64),selected:{id,status:'uncertain'}};
  const {api,calls}=fakeApi({'operations/manual/preview':()=>({review:{id,token:'d'.repeat(64),status:'uncertain',intended:{},saved:null,savedCheck:'not_applicable',audit:[]}}),
   'operations/manual/apply':body=>({operation:{id:body.id,resolution:'manual'}})});
  let resolved='';
  const tools=createRecoveryTools({api,state,draw:()=>{},afterResolve:async value=>{resolved=value;}});
  await tools.manualReview();
  expect(renderManualResolution(state)).toContain('data-history-action="manual-apply"');
  expect(renderManualResolution(state,'en')).toContain('it can apply twice');
  await expect(tools.manualApply()).rejects.toThrow('Elige');
  state.fields.manualOutcome='not_applied';state.fields.manualNote='ok';
  await expect(tools.manualApply()).rejects.toThrow('nota');
  state.fields.manualNote='  Sin cambios en el Inventory ';
  await tools.manualApply();
  expect(calls.at(-1)).toEqual(['operations/manual/apply',{token:'d'.repeat(64),id,outcome:'not_applied',note:'Sin cambios en el Inventory'}]);
  expect(state.manual).toBeNull();expect(state.error).toBeNull();expect(resolved).toBe(id);
 });
 test('only blocking operations offer manual resolution, and manual results read as resolved',()=>{
  const state:any={...createHistoryState(),phase:'idle',selected:{id,status:'resolved',resolution:'manual'}};
  expect(renderManualResolution(state)).toBe('');
  state.selected={id,status:'dispatched'};
  expect(renderManualResolution(state,'en')).toContain('Review for manual resolution');
  expect(recoveryResolved({status:'resolved',resolution:'manual'})).toBe(true);
  expect(historyCaption({status:'resolved',resolution:'manual',manualOutcome:'applied'},'en')).toBe('Resolved manually · applied');
  const owner='a'.repeat(64),row={id,scope:'items',title:'Add Item',status:'resolved',resolution:'manual',manualOutcome:'not_applied',createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),archived:false};
  expect(()=>validateHistoryPage({schemaVersion:1,ownerId:owner,offset:0,limit:20,total:1,items:[row]},owner,0)).not.toThrow();
  expect(()=>validateHistoryPage({schemaVersion:1,ownerId:owner,offset:0,limit:20,total:1,items:[{...row,manualOutcome:undefined}]},owner,0)).toThrow();
  expect(()=>validateHistoryPage({schemaVersion:1,ownerId:owner,offset:0,limit:20,total:1,items:[{...row,resolution:'applied'}]},owner,0)).toThrow();
 });
});

describe('history dispatch marker UI',()=>{
 test('a late completion after a manual closure is shown as an alert in both languages',()=>{
  const state:any={...createHistoryState(),phase:'idle',owner:'a'.repeat(64),dispatch:{pending:true,operationId:auditId,entry:{operation:'studio_cash_shop_coins',outcome:'Failed',startedAt:'2026-12-01T10:00:00Z'},clearable:true,confirmationToken:'e'.repeat(64),lateCompletion:{id:auditId,outcome:'Succeeded',completedAt:'2026-12-01T10:30:00Z'}}};
  expect(renderDispatchMarker(state)).toContain('data-history-late');
  expect(renderDispatchMarker(state)).toContain('<strong>Succeeded</strong>');
  expect(renderDispatchMarker(state,'en')).toContain('may have applied twice');
 });
 test('a Pending entry offers the stale closure, then the marker can be cleared',async()=>{
  const state:any={...createHistoryState(),phase:'idle',owner:'a'.repeat(64)};
  let outcome='Pending';
  const {api,calls}=fakeApi({
   'studio-accounts/dispatch/preview':()=>outcome==='Pending'?{pending:true,operationId:auditId,entry:{operation:'studio_channel_start',outcome,startedAt:'2026-12-01T10:00:00Z'},clearable:false}
    :{pending:true,operationId:auditId,entry:{operation:'studio_channel_start',outcome,startedAt:'2026-12-01T10:00:00Z'},clearable:true,confirmationToken:'e'.repeat(64)},
   'studio-accounts/close-pending':body=>body.apply?(outcome='Failed',{status:'applied',auditId,outcome:'Failed'}):{auditId,operation:'studio_channel_start',principalName:'admin',startedAt:'2026-12-01T10:00:00Z',decision:body.decision,outcome:'Failed',note:body.note,confirmationToken:'f'.repeat(64)},
   'studio-accounts/dispatch/clear':()=>({cleared:true,pending:false}),
  });
  const tools=createRecoveryTools({api,state,draw:()=>{},uuid:()=>'22222222-3333-4444-8555-666666666666'});
  await tools.markerCheck();
  expect(state.fields.closeAuditId).toBe(auditId);
  expect(renderDispatchMarker(state)).toContain('marker-close-review');
  expect(renderDispatchMarker(state)).toContain('data-history-double-apply');
  expect(renderDispatchMarker(state,'en')).toContain('it can apply twice');
  state.fields.closeDecision='not_applied';state.fields.closeNote='OpenMU se cerró';
  await tools.closeReview();
  expect(renderDispatchMarker(state)).toContain('marker-close-apply');
  await tools.closeApply();
  expect(calls.find(([path,body])=>path==='studio-accounts/close-pending'&&body.apply)[1]).toMatchObject({auditId,operationId:'22222222-3333-4444-8555-666666666666',confirmationToken:'f'.repeat(64)});
  expect(state.dispatch.clearable).toBe(true);
  expect(renderDispatchMarker(state)).not.toContain('data-history-late');
  await tools.markerClear();
  expect(state.dispatch).toEqual({pending:false});
  expect(renderHistory(state)).toContain('No hay marcador pendiente.');
 });
});
