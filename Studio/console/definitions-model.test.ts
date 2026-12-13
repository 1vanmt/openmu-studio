import {describe,expect,test} from 'bun:test';
import {definitionItemCode,definitionPageSize,definitionRequest,definitionTypes,definitionsGridPath,labeledItemReference,linkedRecipeTarget,verifyDefinitionResponse} from './public/studio/definitions-model.js';

const cfg='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const query=(values:Record<string,string>)=>new URLSearchParams(values);

describe('definition requests',()=>{
 test('a plain list request is accepted',()=>{
  const request=definitionRequest(query({configurationId:cfg,kind:'items',text:'sword',offset:'25'}));
  expect(request).toMatchObject({configurationId:cfg,kind:'items'});
 });
 test('unknown kinds, fields and repeated keys are refused',()=>{
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'secrets'}))).toThrow('inválida');
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',extra:'1'}))).toThrow('inválida');
  const repeated=query({configurationId:cfg,kind:'items'});repeated.append('kind','skills');
  expect(()=>definitionRequest(repeated)).toThrow('inválida');
 });
 test('paging follows the fixed page size and its limit',()=>{
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',offset:String(definitionPageSize+1)}))).toThrow();
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',offset:'25025'}))).toThrow();
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',offset:'-25'}))).toThrow();
 });
 test('text is short and has no control characters',()=>{
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',text:'a'.repeat(81)}))).toThrow();
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',text:'a\u0007b'}))).toThrow();
 });
 test('a Recipe detail needs its owner NPC, and only Recipes have one',()=>{
  const recipe='33333333-3333-4333-8333-333333333333';
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'recipes',id:recipe}))).toThrow();
  expect(definitionRequest(query({configurationId:cfg,kind:'recipes',id:recipe,npcId:other}))).toMatchObject({id:recipe,npcId:other});
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'items',id:recipe,npcId:other}))).toThrow();
 });
 test('source lists use known source types',()=>{
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'sources',text:'type:npc'}))).not.toThrow();
  expect(()=>definitionRequest(query({configurationId:cfg,kind:'sources',text:'type:bogus'}))).toThrow();
 });
});

describe('definition responses',()=>{
 const request={configurationId:cfg,kind:'skills',text:'',offset:0};
 test('an empty page for the requested configuration and kind is valid',()=>{
  const value={configurationId:cfg,kind:'skills',offset:0,limit:definitionPageSize,total:0,items:[],ownersTotal:0,owners:[]};
  expect(verifyDefinitionResponse(value,request)).toBe(value);
 });
 test('another configuration, kind or page is not trusted',()=>{
  const value={configurationId:cfg,kind:'skills',offset:0,limit:definitionPageSize,total:0,items:[],ownersTotal:0,owners:[]};
  expect(()=>verifyDefinitionResponse({...value,configurationId:other},request)).toThrow('no confirmó');
  expect(()=>verifyDefinitionResponse({...value,kind:'items'},request)).toThrow('no confirmó');
  expect(()=>verifyDefinitionResponse({...value,offset:25},request)).toThrow('no confirmó');
  expect(()=>verifyDefinitionResponse({...value,total:3},request)).toThrow('no confirmó');
  expect(()=>verifyDefinitionResponse(null,request)).toThrow('no confirmó');
 });
});

describe('definition helpers',()=>{
 test('every kind has a grid path and unknown kinds fall back to Items',()=>{
  for(const kind of Object.keys(definitionTypes))expect(definitionsGridPath(kind)).toStartWith('/edit-config-grid/MUnique.OpenMU.DataModel.Configuration.');
  expect(definitionsGridPath('nope')).toBe(definitionsGridPath('items'));
  expect(definitionsGridPath('__proto__')).toBe(definitionsGridPath('items'));
 });
 test('item codes are group/number within range',()=>{
  expect(definitionItemCode('14/13')).toEqual({group:14,number:13});
  for(const bad of ['16/0','1/1024','01/2','a/b','14','',null,undefined])expect(definitionItemCode(bad as any)).toBeNull();
 });
 test('a labelled reference splits the name from its code',()=>{
  expect(labeledItemReference('Jewel of Bless · 14/13')).toEqual({group:14,number:13,name:'Jewel of Bless',code:'14/13'});
  expect(labeledItemReference('Jewel of Bless')).toBeNull();
  expect(labeledItemReference(' · 14/13')).toBeNull();
 });
 test('a linked Recipe needs three distinct valid identities',()=>{
  const recipe='33333333-3333-4333-8333-333333333333';
  expect(linkedRecipeTarget(query({configurationId:cfg,recipeId:recipe,npcId:other}))).toEqual({configurationId:cfg,id:recipe,npcId:other});
  expect(linkedRecipeTarget(query({configurationId:cfg,recipeId:'x',npcId:other}))).toBeNull();
  expect(linkedRecipeTarget(query({configurationId:cfg,recipeId:recipe}))).toBeNull();
 });
});
