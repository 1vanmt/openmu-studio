import {variantName} from '../item-variants.js';
import {mapGuid} from './map-identity-model.js';

export const monsterDropLevelAction='worldMonsterDropLevel';
const labels={
 edit:['Editar Item Level del Monster','Edit Monster Item Level'],
 name:['Item Level del Drop','Drop Item Level'],
 review:['Revisar Item Level','Review Item Level'],
 explanation:['Level de los Items explícitos que suelta este Monster.','Level of the explicit Items dropped by this Monster.'],
 items:['Items del Drop','Drop Items'],
 variants:['El Item Level puede cambiar la variante que suelta el Monster.','Item Level can change the variant dropped by the Monster.'],
 opens:['Premios al abrir','Rewards on opening'],
 defaultLevel:['Level del generador','Generator default Level'],
 close:['Cerrar','Close'],
 loading:['Consultando Item Level…','Loading Item Level…'],
 unavailable:['Este Drop requiere una lista explícita compatible y un solo Monster vinculado.','This Drop requires a supported explicit Item list and one linked Monster.'],
};
export const monsterDropLevelText=(key,language='es')=>labels[key][language==='en'?1:0];
const exact=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const integral=(value,min,max)=>Number.isSafeInteger(value)&&value>=min&&value<=max;
const digest=value=>typeof value==='string'&&/^[A-F0-9]{64}$/.test(value);
export const validMonsterDropLevel=value=>value===null||integral(value,0,255);
const scopeFields=['configurationId','id','monsterDefinitionId','monsterName','monsterNumber','impactRevision','scopeFingerprint'];
const fail=()=>{throw new Error('OpenMU no confirma el Item Level o el alcance de este Monster Drop.');};
const validLevels=levels=>Array.isArray(levels)&&levels.length>0&&levels.length<=256
 &&levels.every((level,index)=>integral(level,0,255)&&(index===0||level>levels[index-1]));
export function monsterDropItemName(item,itemLevel){
 const variant=item.group===14&&item.number===11?variantName(item,itemLevel??0):null;
 return variant??item.name;
}
const validItems=items=>Array.isArray(items)&&items.length>0&&items.length<=100
 &&items.every(item=>exact(item,['id','group','number','name','opensForRewards'])&&mapGuid(item.id)&&integral(item.group,0,255)&&integral(item.number,0,32767)&&typeof item.name==='string'
  &&item.name.trim().length>0&&item.name.length<=256&&typeof item.opensForRewards==='boolean')
 &&new Set(items.map(item=>item.id)).size===items.length;
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function monsterDropOwner(data){
 if(data?.offset!==0||data.total!==1||data.items?.length!==1||data.counts?.monsters!==1
    ||['maps','questRequirements','eventRewards','characterLinks'].some(key=>data.counts[key]!==0))return null;
 const row=data.items[0];
 return row.kind==='monster'&&row.references===1&&mapGuid(row.ownerId)?row.ownerId:null;
}

export function monsterDropLevelSnapshot(value,scope){
 return exact(value,[...scopeFields,'stateFingerprint','itemLevel','allowedItemLevels','items'])
  &&mapGuid(scope.configurationId)&&value.configurationId===scope.configurationId&&mapGuid(scope.groupId)&&value.id===scope.groupId
  &&mapGuid(scope.monsterDefinitionId)&&value.monsterDefinitionId===scope.monsterDefinitionId
  &&typeof value.monsterName==='string'&&value.monsterName.length>0&&value.monsterName.length<=512
  &&integral(value.monsterNumber,0,32767)&&validLevels(value.allowedItemLevels)&&validItems(value.items)
  &&digest(value.impactRevision)&&(scope.impactRevision===undefined||scope.impactRevision===value.impactRevision)
  &&digest(value.scopeFingerprint)&&digest(value.stateFingerprint)&&validMonsterDropLevel(value.itemLevel)&&value.allowedItemLevels.includes(value.itemLevel??0);
}

export function verifyMonsterDropLevelRead(result,scope){
 if(!exact(result,['configurationId','action','targetId','state'])||result.configurationId!==scope.configurationId
    ||result.targetId!==scope.groupId||result.action!==monsterDropLevelAction||!monsterDropLevelSnapshot(result.state,scope))fail();
 return result;
}

export function verifyMonsterDropLevelPreview({before,after},body){
 if(!monsterDropLevelSnapshot(before,body)||!monsterDropLevelSnapshot(after,body)
    ||scopeFields.some(key=>before[key]!==after[key])||before.stateFingerprint!==body.expectedStateFingerprint
    ||before.stateFingerprint===after.stateFingerprint||after.itemLevel!==body.itemLevel||before.itemLevel===after.itemLevel
    ||JSON.stringify(before.allowedItemLevels)!==JSON.stringify(after.allowedItemLevels)
    ||JSON.stringify(before.items.map(item=>[item.id,item.group,item.number]))!==JSON.stringify(after.items.map(item=>[item.id,item.group,item.number])))fail();
 return true;
}

export function renderMonsterDropLevel(row,impact,editor,language='es',blocked=false){
 if(impact?.scope.groupId!==row.id||!monsterDropOwner(impact?.data)||!row.itemsTotal||row.itemsTruncated
    ||!['None','Jewel','Excellent'].includes(row.itemType)||row.chance<=0)return '';
 const t=key=>monsterDropLevelText(key,language),id=esc(row.id),disable=blocked?'disabled':'';
 if(editor?.scope.groupId!==row.id)return '<button type="button" class="button" data-shared-drop-open="'+id+'" '+disable+'>'+t('edit')+'</button>';
 const close='<button type="button" class="button ghost" data-shared-drop-close="'+id+'" '+disable+'>'+t('close')+'</button>';
 if(!editor.data)return '<section class="world-drop-condition-editor"><p role="'+(editor.error?'alert':'status')+'">'+t(editor.error?'unavailable':'loading')+'</p>'+close+'</section>';
 const {state}=editor.data;
 const selected=editor.draft.itemLevel??(state.itemLevel===null?'':String(state.itemLevel));
 const options=(state.allowedItemLevels.includes(0)?['']:[]).concat(state.allowedItemLevels.map(String))
  .map(level=>'<option value="'+level+'" '+(level===selected?'selected':'')+'>'+(level===''?t('defaultLevel'):'+'+level)+'</option>').join('');
 return '<section class="world-drop-condition-editor" aria-label="'+t('edit')+'"><div class="world-drop-condition-heading"><h4>'+t('edit')+'</h4>'+close+'</div>'
  +'<p><strong>'+esc(state.monsterName)+' #'+state.monsterNumber+'</strong> · '+t('explanation')+'</p>'
  +'<form data-world-form="shared-drop" data-id="'+id+'"><fieldset class="world-drop-fields" '+disable+'>'
  +'<label>'+t('name')+'<select data-shared-drop-field name="itemLevel">'+options+'</select></label>'
  +'<p>'+t('variants')+'</p><button class="button primary" type="submit">'+t('review')+'</button></fieldset></form></section>';
}

export function monsterDropLevelRequest(editor,groupId,values){
 const state=editor?.data?.state;
 if(editor?.scope.groupId!==groupId||!state)fail();
 const input=values.itemLevel;
 const itemLevel=input===''?null:typeof input==='string'&&/^\d{1,3}$/.test(input)?Number(input):undefined;
 if(!validMonsterDropLevel(itemLevel)||itemLevel===state.itemLevel||!state.allowedItemLevels.includes(itemLevel??0))fail();
 return {groupId,monsterDefinitionId:state.monsterDefinitionId,impactRevision:state.impactRevision,expectedStateFingerprint:state.stateFingerprint,itemLevel};
}

