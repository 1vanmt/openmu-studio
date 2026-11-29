import {validRecipeEditor} from './recipe-settings-model.js';

export const definitionTypes=Object.freeze({
 items:{name:['Items','Items'],type:'Items.ItemDefinition'},
 skills:{name:['Skills','Skills'],type:'Skill'},
 classes:{name:['Clases','Character classes'],type:'CharacterClass'},
 options:{name:['Options','Options'],type:'Items.ItemOptionDefinition'},
 'option-types':{name:['Tipos de Option','Option types'],type:'Items.ItemOptionType'},
 sets:{name:['Sets','Sets'],type:'Items.ItemSetGroup'},
 'jewel-mixes':{name:['Jewel Mixes','Jewel Mixes'],type:'JewelMix'},
 recipes:{name:['Recipes','Recipes'],type:'MonsterDefinition'},
 sources:{name:['Por fuente','By source'],type:'Items.ItemDefinition'}
});
const modelNamespace='MUnique.OpenMU.DataModel.Configuration.';
const fixedKeys=['configurationId','kind','text','offset','id','npcId'];
export const definitionPageSize=25;
const recipeLinkLimit=33;
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const count=value=>Number.isSafeInteger(value)&&value>=0;
const shortText=(value,max=320)=>typeof value==='string'&&value.length<=max;
const paths=(type,id)=>'/edit-config/'+modelNamespace+type+'/'+id;

const sourceTypes=Object.freeze({
 npc:'MonsterDefinition',monster:'MonsterDefinition',map:'GameMapDefinition',
 quest:'Quests.QuestDefinition',eventReward:'MiniGameDefinition',box:'Items.ItemDefinition'
});
const sourceListType=text=>{
 if(!text.startsWith('type:'))return null;
 const type=text.slice(5).split(' ',1)[0];
 if(!Object.hasOwn(sourceTypes,type))throw Error('Tipo de fuente inválido.');
 return type;
};
const sourceDetailLevel=text=>{
 if(text==='')return null;
 const match=/^level:(0|[1-9][0-9]{0,2})$/.exec(text);
 if(!match||Number(match[1])>255)throw Error('Level de Box inválido.');
 return Number(match[1]);
};

export function linkedRecipeTarget(params){
 const keys=['configurationId','recipeId','npcId'];
 if(keys.some(key=>params.getAll(key).length!==1||!uuid(params.get(key))))return null;
 return {configurationId:params.get('configurationId'),id:params.get('recipeId'),npcId:params.get('npcId')};
}

export function definitionRequest(params){
 if([...params.keys()].some(key=>!fixedKeys.includes(key)||params.getAll(key).length!==1))throw Error('Consulta de definiciones inválida.');
 const configurationId=params.get('configurationId'),kind=params.get('kind');
 const id=params.get('id'),npcId=params.get('npcId'),text=params.get('text')??'';
 const rawOffset=params.get('offset')??'0';
 const offset=Number(rawOffset);
 if(!uuid(configurationId)||!Object.hasOwn(definitionTypes,kind)||!shortText(text,80)||/[\u0000-\u001f\u007f-\u009f]/.test(text)
  ||!/^\d{1,5}$/.test(rawOffset)||!count(offset)||offset>25000||offset%definitionPageSize
  ||id!==null&&!uuid(id)||npcId!==null&&(!uuid(npcId)||kind!=='recipes')
  ||id!==null&&(kind!=='sources'&&(text!==''||offset!==0)||kind==='recipes'&&npcId===null))throw Error('Consulta de definiciones inválida.');
 if(kind==='sources'){
  if(id===null)sourceListType(text);
  else sourceDetailLevel(text);
 }
 return {configurationId,kind,text,offset,...(id===null?{}:{id}),...(npcId===null?{}:{npcId})};
}

const owner=row=>object(row)&&uuid(row.id)&&shortText(row.name,240)&&shortText(row.code,12)
 &&typeof row.active==='boolean'&&row.nativePath===paths('MonsterDefinition',row.id);
function validRow(row,kind){
 if(!object(row)||!uuid(row.id)||!shortText(row.name,240)||!shortText(row.code,kind==='sources'?24:12)
  ||!(row.active===null||typeof row.active==='boolean'))return false;
 if(kind==='sources')return row.owner===null&&Object.hasOwn(sourceTypes,row.sourceKind)&&row.nativePath===paths(sourceTypes[row.sourceKind],row.id);
 return kind==='recipes'?owner(row.owner)&&row.nativePath===row.owner.nativePath
  :row.owner===null&&row.nativePath===paths(definitionTypes[kind].type,row.id);
}
function validRecipeLinks(value,itemId){
 if(!object(value)||value.itemId!==itemId||!object(value.coverage)||!count(value.coverage.recipes))return false;
 const coverage=value.coverage;
 if(!['handlers','withoutSettings','genericIngredients','unresolvedResults']
  .every(key=>count(coverage[key])&&coverage[key]<=coverage.recipes))return false;
 return ['ingredients','outputs','referencedResults'].every(key=>{
  const group=value[key];
  return object(group)&&count(group.total)&&group.total<=coverage.recipes&&Array.isArray(group.rows)
   &&group.rows.length===Math.min(recipeLinkLimit,group.total)
   &&group.rows.every(link=>object(link)&&typeof link.handler==='boolean'&&validRow(link.recipe,'recipes')&&link.recipe.active===link.recipe.owner.active)
   &&new Set(group.rows.map(link=>link.recipe.id+'|'+link.recipe.owner.id)).size===group.rows.length;
 });
}
const diagnosticRows=16,diagnosticNestedRows=8;
const integerBetween=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const byte=value=>integerBetween(value,0,255);
const signedShort=value=>integerBetween(value,-32768,32767);
const i32=value=>integerBetween(value,-2147483648,2147483647);
const nullableByte=value=>value===null||byte(value);
const diagnosticLabel=value=>shortText(value,320);
const collection=(value,limit,validate,key)=>object(value)&&count(value.total)&&Array.isArray(value.rows)
 &&value.rows.length===Math.min(value.total,limit)&&value.rows.every(validate)
 &&new Set(value.rows.map(key)).size===value.rows.length;
const maps=value=>collection(value,diagnosticNestedRows,
 row=>object(row)&&uuid(row.id)&&diagnosticLabel(row.name)&&signedShort(row.number)&&i32(row.discriminator)&&typeof row.active==='boolean',
 row=>row.id);
const chance=value=>value===null||Number.isFinite(value)&&value>=0&&value<=1;
const diagnosticCode=value=>{
 const parts=typeof value==='string'?/^(0|[1-9][0-9]{0,2})\/(0|-?[1-9][0-9]{0,4})$/.exec(value):null;
 return !!parts&&byte(Number(parts[1]))&&signedShort(Number(parts[2]));
};
const shopDiagnostic=row=>object(row)&&uuid(row.id)&&uuid(row.npcId)&&uuid(row.storageId)
 &&diagnosticLabel(row.npcName)&&signedShort(row.npcNumber)&&typeof row.npcActive==='boolean'
 &&byte(row.level)&&diagnosticLabel(row.name)&&byte(row.itemSlot)&&maps(row.maps)
 &&['fixed-by-level','formula','automatic','ambiguous'].includes(row.priceMode)
 &&(row.priceMode==='fixed-by-level'?count(row.basePrice):row.basePrice===null);
const owners=value=>collection(value,diagnosticNestedRows,row=>object(row)
 &&['map','monster','quest','eventReward'].includes(row.kind)&&uuid(row.id)&&diagnosticLabel(row.name)
 &&(row.number===null||i32(row.number))&&Number.isSafeInteger(row.references)&&row.references>0
 &&validProbability(row.probability,row.kind==='eventReward'?'event':'kill'),
 row=>row.kind+'|'+row.id);
const restrictedMonster=value=>value===null||object(value)&&uuid(value.id)&&diagnosticLabel(value.name)&&signedShort(value.number);
const configuredItemPool=row=>shortText(row.itemType,120)&&chance(row.chance)&&count(row.choices)&&row.choices>0;
const dropDiagnostic=row=>object(row)&&uuid(row.id)&&diagnosticLabel(row.name)&&configuredItemPool(row)
 &&nullableByte(row.itemLevel)&&nullableByte(row.minimumMonsterLevel)&&nullableByte(row.maximumMonsterLevel)
 &&restrictedMonster(row.restrictedMonster)&&owners(row.consumers)&&maps(row.maps);
const boxDiagnostic=row=>object(row)&&uuid(row.id)&&uuid(row.boxId)&&diagnosticLabel(row.boxName)
 &&diagnosticCode(row.boxCode)&&typeof row.boxActive==='boolean'
 &&nullableByte(row.sourceItemLevel)&&nullableByte(row.minimumItemLevel)&&nullableByte(row.maximumItemLevel)
 &&signedShort(row.requiredCharacterLevel)&&configuredItemPool(row);
const ancientDiagnostic=row=>object(row)&&uuid(row.id)&&uuid(row.linkId)&&diagnosticLabel(row.name)
 &&(row.discriminator===1||row.discriminator===2)&&i32(row.setLevel)&&count(row.memberCount)&&row.memberCount>0;

const validProbability=(value,expected)=>value==null||object(value)&&value.unit===expected
 &&(value.value===null?typeof value.reason==='string'&&/^[a-z][a-z0-9-]{0,80}$/.test(value.reason)
  :Number.isFinite(value.value)&&value.value>=0&&value.value<=1&&value.reason===null);
const questLink=row=>object(row)&&uuid(row.id)&&uuid(row.questId)&&diagnosticLabel(row.name)
 &&['minimumCharacterLevel','maximumCharacterLevel'].every(key=>row[key]===null||i32(row[key]));
const exactBoxSources=value=>object(value)&&count(value.unresolvedRules)
 &&collection(value.shops,4,shopDiagnostic,row=>row.npcId+'|'+row.storageId+'|'+row.id)
 &&collection(value.drops,4,dropDiagnostic,row=>row.id)
 &&collection(value.boxes,4,row=>boxDiagnostic(row)&&row.sources==null&&validProbability(row.probability,'opening'),row=>row.boxId+'|'+row.id)
 &&(value.quests==null||collection(value.quests,4,questLink,row=>row.questId+'|'+row.id));
const sourceItem=row=>object(row)&&uuid(row.id)&&diagnosticLabel(row.name)&&diagnosticCode(row.code)
 &&typeof row.active==='boolean'&&nullableByte(row.level)&&nullableByte(row.boxLevel)
 &&(row.groupId===null||uuid(row.groupId));
function validSourceContent(value,kind,level,offset){
 return object(value)&&value.sourceKind===kind&&value.boxLevel===level&&count(value.unresolvedRules)&&value.runtimeInspected===false
  &&Array.isArray(value.variantLevels)&&value.variantLevels.length<=256
  &&value.variantLevels.every((entry,index,array)=>byte(entry)&&(index===0||array[index-1]<entry))
  &&(kind==='box'?level===null||value.variantLevels.includes(level):level===null&&value.variantLevels.length===0)
  &&object(value.items)&&value.items.offset===offset&&value.items.limit===definitionPageSize
  &&count(value.items.total)&&Array.isArray(value.items.rows)
  &&value.items.rows.length===Math.min(definitionPageSize,Math.max(0,value.items.total-offset))
  &&value.items.rows.every(row=>sourceItem(row)&&(kind==='box'?uuid(row.groupId)&&byte(row.boxLevel)&&(level===null||row.boxLevel===level)
    :row.boxLevel===null&&(['npc','quest'].includes(kind)||uuid(row.groupId))))
  &&new Set(value.items.rows.map(row=>[row.id,row.level,row.boxLevel,row.groupId].join('|'))).size===value.items.rows.length;
}

function validItemDiagnostic(value,itemId){
 return object(value)&&value.itemId===itemId&&object(value.coverage)
  &&count(value.coverage.unresolvedRules)&&value.coverage.runtimeInspected===false
  &&collection(value.shops,diagnosticRows,shopDiagnostic,row=>row.npcId+'|'+row.storageId+'|'+row.id)
  &&collection(value.drops,diagnosticRows,dropDiagnostic,row=>row.id)
  &&collection(value.boxes,diagnosticRows,row=>boxDiagnostic(row)&&validProbability(row.probability,'opening')
   &&(row.sources==null||exactBoxSources(row.sources)),row=>row.boxId+'|'+row.id)
  &&collection(value.ancientSets,diagnosticRows,ancientDiagnostic,row=>row.id+'|'+row.linkId);
}
const namedList=value=>object(value)&&count(value.total)&&Array.isArray(value.names)&&value.names.length===Math.min(24,value.total)&&value.names.every(item=>shortText(item));
const nullableLabel=value=>value===null||shortText(value);
const numbers=(value,keys)=>keys.every(key=>Number.isFinite(value[key]));
const nullableNumber=value=>value===null||Number.isFinite(value);
const enumString=value=>shortText(value,120);
const recipeSettings=value=>object(value)&&numbers(value,['money','moneyPerFinalSuccessPercentage','successPercent','maximumSuccessPercent'])
 &&typeof value.multipleAllowed==='boolean'&&enumString(value.resultSelection)
 &&count(value.ingredientsTotal)&&Array.isArray(value.ingredients)&&value.ingredients.length===Math.min(24,value.ingredientsTotal)
 &&value.ingredients.every(item=>object(item)&&numbers(item,['minimumAmount','maximumAmount','minimumItemLevel','maximumItemLevel','reference'])
  &&[item.successResult,item.failResult].every(enumString)&&namedList(item.choices)&&namedList(item.options))
 &&count(value.outputsTotal)&&Array.isArray(value.outputs)&&value.outputs.length===Math.min(24,value.outputsTotal)
 &&value.outputs.every(item=>object(item)&&nullableLabel(item.name)&&numbers(item,['reference','addLevel','randomMinimumLevel','randomMaximumLevel']));

function validContent(kind,value){
 if(!object(value))return false;
 switch(kind){
  case 'items':return numbers(value,['maximumItemLevel','maximumSockets','width','height','dropLevel'])&&nullableLabel(value.skill)
   &&[value.classes,value.options,value.sets].every(namedList);
  case 'skills':return numbers(value,['attackDamage','range','numberOfHitsPerAttack'])&&[value.damageType,value.skillType,value.target].every(enumString)
   &&namedList(value.classes)&&namedList(value.requirements);
  case 'classes':return [value.canGetCreated,value.isMasterClass].every(field=>typeof field==='boolean')
   &&Number.isFinite(value.levelRequirementByCreation)&&[value.homeMap,value.nextClass].every(nullableLabel);
  case 'options':return typeof value.addsRandomly==='boolean'&&nullableNumber(value.addChance)&&Number.isFinite(value.maximumOptionsPerItem)&&namedList(value.options);
  case 'option-types':return shortText(value.description,240)&&typeof value.isVisible==='boolean';
  case 'sets':return numbers(value,['minimumItemCount','setLevel'])&&[value.countDistinct,value.alwaysApplies].every(field=>typeof field==='boolean')
   &&nullableLabel(value.optionGroup)&&namedList(value.items);
  case 'jewel-mixes':return [value.singleJewel,value.mixedJewel].every(nullableLabel);
  case 'recipes':
   if(value.mode==='unconfigured')return true;
   if(value.mode==='handler')return shortText(value.handler,240)&&(value.settings===null||recipeSettings(value.settings));
   return ['static','variable'].includes(value.mode)&&recipeSettings(value.settings);
  default:return false;
 }
}

export function verifyDefinitionResponse(value,request){
 const base=object(value)&&value.configurationId===request.configurationId&&value.kind===request.kind&&Object.hasOwn(definitionTypes,request.kind);
 const kind=request.kind;
 const sourceType=kind==='sources'&&!request.id?sourceListType(request.text):null;
 const valid=base&&(request.id
  ?validRow(value.detail,kind)&&value.detail.id===request.id&&(!request.npcId||value.detail.owner.id===request.npcId)&&(kind==='sources'?validSourceContent(value.content,value.detail.sourceKind,sourceDetailLevel(request.text),request.offset):validContent(kind,value.content))
   &&(value.recipeEdit==null||kind==='recipes'&&value.content.mode==='static'&&validRecipeEditor(value.recipeEdit,value.content.settings))
   &&(value.recipeLinks==null||kind==='items'&&validRecipeLinks(value.recipeLinks,request.id))
   &&(value.itemDiagnostic==null||kind==='items'&&validItemDiagnostic(value.itemDiagnostic,request.id))
  :value.offset===request.offset&&value.limit===definitionPageSize&&count(value.total)&&Array.isArray(value.items)
   &&value.items.length===Math.min(value.limit,Math.max(0,value.total-value.offset))
   &&value.items.every(row=>validRow(row,kind)&&(!request.npcId||row.owner.id===request.npcId)
    &&(!sourceType||row.sourceKind===sourceType))
   &&new Set(value.items.map(row=>row.id+'|'+(row.owner?.id??''))).size===value.items.length
   &&count(value.ownersTotal)&&Array.isArray(value.owners)&&value.owners.length===Math.min(100,value.ownersTotal)
   &&value.owners.every(owner)&&new Set(value.owners.map(row=>row.id)).size===value.owners.length
   &&(kind==='recipes'||value.ownersTotal===0));
 if(!valid)throw Error('OpenMU no confirmó la definición seleccionada.');
 return value;
}

export function definitionsGridPath(kind){
 const type=definitionTypes[Object.hasOwn(definitionTypes,kind)?kind:'items'].type;
 return '/edit-config-grid/'+modelNamespace+type;
}

export function definitionItemCode(value){
 const match=typeof value==='string'?/^(0|[1-9][0-9]?)\/(0|[1-9][0-9]{0,3})$/.exec(value):null;
 if(!match)return null;
 const group=Number(match[1]),number=Number(match[2]);
 return group<=15&&number<=1023?{group,number}:null;
}

export function labeledItemReference(value){
 if(typeof value!=='string')return null;
 const delimiter=value.lastIndexOf(' · ');
 if(delimiter<=0)return null;
 const code=value.slice(delimiter+3),item=definitionItemCode(code);
 return item?{...item,name:value.slice(0,delimiter),code}:null;
}
