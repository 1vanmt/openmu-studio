import {describe,expect,test} from 'bun:test';
import {readDefinitions} from './studio-definitions';
import {definitionRequest,verifyDefinitionResponse} from './public/studio/definitions-model.js';

const id=(number:number)=>number.toString(16).padStart(8,'0')+'-0000-4010-8000-000000000001';
const config=id(1),item=id(2);
const empty={total:0,rows:[]};
const bucket=(...rows:unknown[])=>({rows,total:rows.length});
const request={configurationId:config,kind:'items',text:'',offset:0,id:item};
const region={id:id(9),name:'Lorencia',number:0,discriminator:0,active:true};
const sameNumber={...region,id:id(10),discriminator:1};
const npc={id:id(6),name:'White Wizard',number:135};
const price={
 id:id(3),npcId:id(4),storageId:id(5),npcName:'Hanzo',npcNumber:250,npcActive:true,level:0,
 name:'Gladius',itemSlot:73,priceMode:'fixed-by-level',basePrice:4200,maps:bucket(region,sameNumber),
};
const pool={itemType:'RandomItem',chance:0.25,choices:4};
const drop={
 id:id(7),name:'Fixture group',...pool,itemLevel:null,minimumMonsterLevel:80,maximumMonsterLevel:125,
 restrictedMonster:npc,consumers:bucket({...npc,kind:'monster',references:1}),maps:bucket(region,sameNumber),
};
const box={
 id:id(7),boxId:id(8),boxName:'Box of Luck',boxCode:'14/11',boxActive:true,
 sourceItemLevel:10,minimumItemLevel:7,maximumItemLevel:9,requiredCharacterLevel:0,...pool,
};
const set={id:id(11),linkId:id(12),name:'Vicious',discriminator:1,setLevel:0,memberCount:4};

function reply(){
 return {
  configurationId:config,kind:'items',
  detail:{id:item,name:'Diagnostic fixture',code:'0/2',active:true,owner:null,nativePath:'/edit-config/MUnique.OpenMU.DataModel.Configuration.Items.ItemDefinition/'+item},
  content:{maximumItemLevel:15,maximumSockets:0,width:1,height:2,dropLevel:12,skill:null,classes:{total:0,names:[]},options:{total:0,names:[]},sets:{total:0,names:[]}},
  itemDiagnostic:{itemId:item,shops:bucket(price),drops:bucket(drop),boxes:bucket(box),
   ancientSets:bucket(set),coverage:{unresolvedRules:4,runtimeInspected:false}},
 };
}

describe('Item Diagnostic trust boundary',()=>{
 test('verifies the native Item detail and keeps same-number map variants distinct',async ()=>{
  const sample=reply();
  const requestQuery=new URLSearchParams({configurationId:config,kind:'items',id:item});
  const out=await readDefinitions(requestQuery,async (tool,args)=>{
   expect(tool).toBe('definitions_read');
   expect(args).toEqual(request);
   return sample;
  });
  expect(out).toEqual(sample);
  expect(sample.itemDiagnostic.shops.rows[0]).toEqual(price);
 });

 test('accepts a previous native build and distinguishes empty sections from unresolved rules',()=>{
  const {itemDiagnostic,...legacy}=reply();
  expect(verifyDefinitionResponse(legacy,request)).toEqual(legacy);
  const unresolved={...legacy,itemDiagnostic:{...itemDiagnostic,shops:empty,drops:empty,boxes:empty,ancientSets:empty}};
  expect(verifyDefinitionResponse(unresolved,request).itemDiagnostic.coverage.unresolvedRules).toBe(4);
 });

 test('rejects a different Item diagnostic even when the selected detail id matches',()=>{
  const value=reply();
  value.itemDiagnostic.itemId=id(21);
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
 });

 test('rejects unbounded, duplicate or incomplete link collections',()=>{
  const value=reply();
  value.itemDiagnostic.boxes= bucket(box,box);
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.boxes=bucket(box);
  value.itemDiagnostic.shops={total:2,rows:[price]};
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.shops=bucket(price);
  value.itemDiagnostic.drops=bucket({...drop,maps:bucket(region,region)});
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
 });

 test('rejects invalid price modes, inferred runtime odds and unsafe deep-link identities',()=>{
  const value=reply();
  value.itemDiagnostic.coverage.runtimeInspected=true;
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.coverage.runtimeInspected=false;
  value.itemDiagnostic.shops=bucket({...price,storageId:'https://example.invalid/'});
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.shops=bucket({...price,priceMode:'formula'});
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.shops=bucket({...price,priceMode:'formula',basePrice:null});
  value.itemDiagnostic.boxes=bucket({...box,chance:null});
  expect(verifyDefinitionResponse(value,request)).toEqual(value);
 });
});

describe('Exact Item source lookup and trace',()=>{
 const boxId=id(81),result=id(82),groupId=id(83);
 const source={id:boxId,name:'Box of Luck',code:'14/11',owner:null,sourceKind:'box',active:true,
  nativePath:'/edit-config/MUnique.OpenMU.DataModel.Configuration.Items.ItemDefinition/'+boxId};
 const byLevel=definitionRequest(new URLSearchParams({configurationId:config,kind:'sources',id:boxId,text:'level:9'}));
 const sourceItem={id:result,name:'Gladius',code:'0/6',active:true,level:null,boxLevel:9,groupId};
 const sourceReply=()=>({configurationId:config,kind:'sources',detail:source,content:{sourceKind:'box',
  boxLevel:9,variantLevels:[8,9],items:{...bucket(sourceItem),limit:25,offset:0},unresolvedRules:1,runtimeInspected:false}});

 test('round-trips an exact internal Box level without including another variant',()=>{
  expect(byLevel.text).toBe('level:9');
  expect(verifyDefinitionResponse(sourceReply(),byLevel)).toEqual(sourceReply());
  const paged=definitionRequest(new URLSearchParams({configurationId:config,kind:'sources',id:boxId,text:'level:9',offset:'25'}));
  const page=sourceReply();
  page.content.items={total:26,rows:[sourceItem],limit:25,offset:25};
  expect(verifyDefinitionResponse(page,paged)).toEqual(page);
  expect(()=>verifyDefinitionResponse(page,byLevel)).toThrow();
  const value=sourceReply();
  value.content.items={...value.content.items,...bucket({...sourceItem,boxLevel:8})};
  expect(()=>verifyDefinitionResponse(value,byLevel)).toThrow();
  value.content.items={...value.content.items,...bucket({...sourceItem,groupId:null})};
  expect(()=>verifyDefinitionResponse(value,byLevel)).toThrow();
  expect(()=>verifyDefinitionResponse(sourceReply(),{...byLevel,configurationId:id(91)})).toThrow();
 });

 test('verifies the directory filter and rejects ambiguous request syntax',()=>{
  const query=new URLSearchParams({configurationId:config,kind:'sources',text:'type:box Kundun'});
  const search=definitionRequest(query);
  const page={configurationId:config,kind:'sources',offset:0,limit:25,total:1,items:[source],owners:[],ownersTotal:0};
  expect(verifyDefinitionResponse(page,search)).toEqual(page);
  expect(()=>verifyDefinitionResponse(page,{...search,text:'type:npc'})).toThrow();
  for(const text of ['level:09','level:256','type:box','one']){
   expect(()=>definitionRequest(new URLSearchParams({configurationId:config,kind:'sources',id:boxId,text}))).toThrow();
  }
  expect(()=>definitionRequest(new URLSearchParams({configurationId:config,kind:'sources',text:'type:other'}))).toThrow();
  expect(()=>definitionRequest(new URLSearchParams({configurationId:config,kind:'items',id:item,text:'level:9'}))).toThrow();
 });

 test('binds nested routes and probabilities without accepting recursive or invalid rows',()=>{
  const value=reply();
  const sources={shops:bucket(price),drops:bucket(drop),boxes:bucket({...box,sourceItemLevel:3}),quests:empty,unresolvedRules:2};
  const verified={unit:'opening',value:0.125,reason:null};
  value.itemDiagnostic.boxes=bucket({...box,probability:verified,sources});
  expect(verifyDefinitionResponse(value,request)).toEqual(value);
  value.itemDiagnostic.boxes=bucket({...box,probability:{...verified,unit:'kill'},sources});
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.boxes=bucket({...box,probability:{...verified,value:2},sources});
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.boxes=bucket({...box,probability:{unit:'opening',value:null,reason:'runtime-context'},
   sources:{...sources,boxes:bucket({...box,sources})}});
  expect(()=>verifyDefinitionResponse(value,request)).toThrow();
  value.itemDiagnostic.boxes=bucket({...box,probability:{unit:'opening',value:null,reason:'runtime-context'},sources});
  expect(verifyDefinitionResponse(value,request)).toEqual(value);
 });
});
