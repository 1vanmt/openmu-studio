import {expect,test} from 'bun:test';
import {definitionRequest,verifyDefinitionResponse} from './public/studio/definitions-model.js';
import {recipeSettingsCommand,verifyRecipeSettingsChange} from './public/studio/recipe-settings-model.js';
import {editRecipeSettings} from './studio-definitions';

const id=(tail:number)=>'00000001-0001-0000-0000-'+String(tail).padStart(12,'0');
const scope={configurationId:id(1),npcId:id(2),recipeId:id(3),operationId:id(4)};
const before={money:2000,successPercent:75,fingerprint:'A'.repeat(64)};
const after={money:3000,successPercent:55,fingerprint:'B'.repeat(64)};
const command=recipeSettingsCommand({...scope,fingerprint:before.fingerprint,money:after.money,successPercent:after.successPercent,apply:false});
const preview={configurationId:scope.configurationId,action:'recipeSettings',targetId:scope.recipeId,restartRequired:true,loadedValuesVerified:false,
 change:{...scope,before,after},confirmationToken:'C'.repeat(64),expiresAt:new Date(Date.now()+120000).toISOString()};

test('Recipe request only accepts an exact configuration, NPC, Recipe and reviewed value pair',()=>{
 expect(command.confirmationToken).toBeNull();
 for(const patch of [{target:'/config'},{npcId:id(0).slice(1)},{money:-1},{money:2147483648},{money:'2000'},
  {successPercent:75.5},{successPercent:101},{apply:true},{confirmationToken:'A'.repeat(64)},{fingerprint:'not a digest'}]){
  expect(()=>recipeSettingsCommand({...command,...patch})).toThrow();
 }
 expect(recipeSettingsCommand({...command,apply:true,confirmationToken:preview.confirmationToken})).toMatchObject(scope);
});

test('Recipe preview and apply cannot accept another target, values, expired review or loaded-state claim',async()=>{
 expect(verifyRecipeSettingsChange(preview,command)).toBe(preview);
 for(const value of [
  {...preview,targetId:id(5)}, {...preview,expiresAt:new Date(Date.now()-1000).toISOString()}, {...preview,loadedValuesVerified:true},
  {...preview,change:{...preview.change,npcId:id(5)}}, {...preview,change:{...preview.change,operationId:id(5)}},
  {...preview,change:{...preview.change,after:{...after,money:3001}}},
  {...preview,change:{...preview.change,before:{...before,fingerprint:after.fingerprint}}}
 ])expect(()=>verifyRecipeSettingsChange(value,command)).toThrow();
 const apply=recipeSettingsCommand({...command,apply:true,confirmationToken:preview.confirmationToken});
 expect(verifyRecipeSettingsChange({...preview,status:'applied'},apply).status).toBe('applied');
 expect(()=>verifyRecipeSettingsChange(preview,apply)).toThrow();
 expect(await editRecipeSettings(command,async(tool,args)=>{
  expect(tool).toBe('definitions_recipe_edit');
  expect(args).toEqual(command);
  return preview;
 })).toBe(preview);
 await expect(editRecipeSettings(command,async()=>({}))).rejects.toMatchObject({status:503});
});

test('only static simple recipe detail can advertise exact authoring limits',()=>{
 const request=definitionRequest(new URLSearchParams({configurationId:scope.configurationId,kind:'recipes',npcId:scope.npcId,id:scope.recipeId}));
 const path='/edit-config/MUnique.OpenMU.DataModel.Configuration.MonsterDefinition/'+scope.npcId;
 const settings={money:before.money,moneyPerFinalSuccessPercentage:0,successPercent:75,maximumSuccessPercent:80,multipleAllowed:false,resultSelection:'All',ingredientsTotal:0,ingredients:[],outputsTotal:0,outputs:[]};
 const result={configurationId:scope.configurationId,kind:'recipes',detail:{id:scope.recipeId,name:'Potion',code:'1',active:true,nativePath:path,
  owner:{id:scope.npcId,name:'Chaos Goblin',code:'240',active:true,nativePath:path}},content:{mode:'static',settings},
  recipeEdit:{maximumMoney:2000000000,maximumSuccessPercent:80,state:before}};
 expect(verifyDefinitionResponse(result,request)).toBe(result);
 for(const value of [{...result,content:{...result.content,mode:'variable'}},{...result,recipeEdit:{...result.recipeEdit,maximumSuccessPercent:100}},
  {...result,recipeEdit:{...result.recipeEdit,state:{...before,money:1}}}])expect(()=>verifyDefinitionResponse(value,request)).toThrow();
});
