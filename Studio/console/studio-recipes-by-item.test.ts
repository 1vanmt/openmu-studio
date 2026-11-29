import {expect,test} from 'bun:test';
import {readDefinitions} from './studio-definitions';
import {definitionRequest,linkedRecipeTarget,verifyDefinitionResponse} from './public/studio/definitions-model.js';

const uuid=(number:number)=>'00000001-0001-0000-0000-'+String(number).padStart(12,'0');
const configurationId=uuid(1),itemId=uuid(2),npcId=uuid(3),recipeId=uuid(4);
const typePath='/edit-config/MUnique.OpenMU.DataModel.Configuration.';
const owner={id:npcId,code:'240',name:'Chaos Goblin',active:true,nativePath:typePath+'MonsterDefinition/'+npcId};
const recipe={id:recipeId,code:'33',name:'Refinery',active:true,nativePath:owner.nativePath,owner};
const link={recipe,handler:true};
const empty={total:0,rows:[]};
const recipeLinks={
 itemId,
 ingredients:{total:1,rows:[link]},
 outputs:empty,
 referencedResults:{total:1,rows:[link]},
 coverage:{recipes:3,handlers:1,withoutSettings:1,genericIngredients:2,unresolvedResults:1},
};
const requestQuery=new URLSearchParams({configurationId,kind:'items',id:itemId});
const request=definitionRequest(requestQuery);
const labels={total:0,names:[]};
const itemDetail={
 configurationId,kind:'items',
 detail:{id:itemId,code:'14/41',name:'Gemstone',active:true,nativePath:typePath+'Items.ItemDefinition/'+itemId,owner:null},
 content:{maximumItemLevel:0,maximumSockets:0,width:1,height:1,dropLevel:0,skill:null,classes:labels,options:labels,sets:labels},
};

test('the Item bridge keeps the exact recipe and owner scope and accepts the older Item detail shape',async()=>{
 const current={...itemDetail,recipeLinks};
 const result=await readDefinitions(requestQuery,async(tool,args)=>{
  expect(tool).toBe('definitions_read');
  expect(args).toEqual({configurationId,kind:'items',text:'',offset:0,id:itemId});
  return current;
 });
 expect(result.recipeLinks.referencedResults.rows[0].recipe.owner.id).toBe(npcId);
 expect(verifyDefinitionResponse(itemDetail,request)).toBe(itemDetail);
 const otherOwner={...owner,id:uuid(5),nativePath:typePath+'MonsterDefinition/'+uuid(5)};
 const otherLink={...link,recipe:{...recipe,owner:otherOwner,nativePath:otherOwner.nativePath}};
 const twoOwners={...recipeLinks,ingredients:{total:2,rows:[link,otherLink]}};
 expect(verifyDefinitionResponse({...itemDetail,recipeLinks:twoOwners},request).recipeLinks.ingredients.total).toBe(2);
});

test('Item recipe link lists enforce bounded distinct exact pairs and coverage totals',()=>{
 const invalidLinks=[
  {...recipeLinks,itemId:uuid(5)},
  {...recipeLinks,coverage:{...recipeLinks.coverage,genericIngredients:4}},
  {...recipeLinks,ingredients:{total:2,rows:[link]}},
  {...recipeLinks,ingredients:{total:2,rows:[link,link]}},
  {...recipeLinks,ingredients:{total:1,rows:[{...link,handler:'yes'}]}},
  {...recipeLinks,ingredients:{total:1,rows:[{...link,recipe:{...recipe,active:false}}]}},
  {...recipeLinks,ingredients:{total:1,rows:[{...link,recipe:{...recipe,nativePath:'/login'}}]}},
 ];
 for(const invalid of invalidLinks){
  expect(()=>verifyDefinitionResponse({...itemDetail,recipeLinks:invalid},request)).toThrow();
 }
 const rows=Array.from({length:33},(_,index)=>({...link,recipe:{...recipe,id:uuid(index+10)}}));
 const capped={...recipeLinks,coverage:{...recipeLinks.coverage,recipes:40},ingredients:{total:40,rows}};
 expect(verifyDefinitionResponse({...itemDetail,recipeLinks:capped},request).recipeLinks.ingredients.rows).toHaveLength(33);
 const oversized={...capped,ingredients:{total:40,rows:[...rows,{...link,recipe}]}};
 expect(()=>verifyDefinitionResponse({...itemDetail,recipeLinks:oversized},request)).toThrow();
});

test('a Recipe deep link needs the configuration, exact Recipe and exact NPC together',()=>{
 const params=new URLSearchParams({configurationId,recipeId,npcId});
 expect(linkedRecipeTarget(params)).toEqual({configurationId,id:recipeId,npcId});
 for(const key of ['configurationId','recipeId','npcId']){
  const invalid=new URLSearchParams(params);
  invalid.set(key,'00000000-0000-0000-0000-000000000000');
  expect(linkedRecipeTarget(invalid)).toBeNull();
  invalid.delete(key);
  expect(linkedRecipeTarget(invalid)).toBeNull();
 }
 params.append('npcId',uuid(9));
 expect(linkedRecipeTarget(params)).toBeNull();
});
