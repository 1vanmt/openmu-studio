import {mapGuid,mapLabel} from './map-identity-model.js';

const labels={
 open:['Ver alcance guardado','View saved scope'],close:['Cerrar alcance','Close scope'],
 loading:['Consultando referencias…','Loading saved references…'],
 unavailable:['No se pudo confirmar el alcance. Vuelve a consultar la regla.','Could not verify this scope. Refresh the rule.'],
 changed:['Las referencias cambiaron. Abre el alcance otra vez para ver la lista actual.','References changed. Reopen the scope to see the updated list.'],
 map:['Mapas','Maps'],monster:['Monsters','Monsters'],quest:['Requisitos de Quests','Quest requirements'],eventReward:['Recompensas de eventos','Event rewards'],
 characters:['Personajes vinculados','Character assignments'],unknown:['Nombre fuera del catálogo activo','Name outside the active catalog'],
 unassigned:['Sin propietario asignado','No assigned owner'],refs:['referencias','references'],
 previous:['← Anterior','← Previous'],next:['Siguiente →','Next →'],of:['de','of'],
 help:['Referencias guardadas en OpenMU. La regla se comparte entre los propietarios enumerados. La consulta no simula Quests activas ni plugins.','Saved references in OpenMU. The listed owners share this rule. The lookup does not simulate active Quests or plugins.'],
 none:['No hay propietarios en esta página.','There are no owners on this page.'],
};
const countsToKind={maps:'map',monsters:'monster',questRequirements:'quest',eventRewards:'eventReward',characterLinks:'characters'};
const kindToCount={map:'maps',monster:'monsters',quest:'questRequirements',eventReward:'eventRewards'};
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const integer=(value,min=0)=>Number.isSafeInteger(value)&&value>=min;
const exactKeys=(object,keys)=>!!object&&typeof object==='object'&&!Array.isArray(object)&&Object.keys(object).length===keys.length&&keys.every(key=>Object.hasOwn(object,key));

export function canInspectDrop(row){
 return mapGuid(row?.id)&&row.modelType==='DropItemGroup'&&row.registeredInConfiguration===true;
}

export function verifyDropImpact(data,scope){
 const fail=()=>{throw new Error('OpenMU no confirma las referencias guardadas de este Drop.');};
 if(!exactKeys(data,['configurationId','groupId','offset','limit','source','revision','total','counts','items'])
  ||data.configurationId!==scope.configurationId||data.groupId!==scope.groupId||data.offset!==scope.offset||data.limit!==scope.limit
  ||data.source!=='persisted-drop-links'||typeof data.revision!=='string'||!/^[A-F0-9]{64}$/.test(data.revision)
  ||!integer(data.total)||!exactKeys(data.counts,Object.keys(countsToKind))||Object.values(data.counts).some(count=>!integer(count))
  ||!Array.isArray(data.items)||data.items.length!==Math.max(0,Math.min(data.limit,data.total-data.offset)))fail();
 const observed={maps:0,monsters:0,questRequirements:0,eventRewards:0};
 const owners=new Set();
 for(const row of data.items){
  if(!exactKeys(row,['kind','ownerId','references','name','number','discriminator'])||!Object.hasOwn(kindToCount,row.kind)||!integer(row.references,1)
   ||(row.ownerId===null?['map','monster'].includes(row.kind):!mapGuid(row.ownerId))
   ||(['map','monster'].includes(row.kind)&&row.references!==1)
   ||(row.name!==null&&typeof row.name!=='string')||(row.number!==null&&!integer(row.number))
   ||(row.discriminator!==null&&(row.kind!=='map'||!integer(row.discriminator))))fail();
  const owner=row.kind+':'+row.ownerId;
  if(owners.has(owner))fail();
  owners.add(owner);observed[kindToCount[row.kind]]+=row.references;
 }
 const complete=data.offset===0&&data.items.length===data.total;
 if(data.total>Object.keys(observed).reduce((sum,key)=>sum+data.counts[key],0)
  ||Object.entries(observed).some(([key,count])=>count>data.counts[key]||(complete&&count!==data.counts[key])))fail();
 return data;
}

export function renderDropImpact(row,editor,language='es',blocked=false){
 if(!canInspectDrop(row))return '';
 const t=key=>labels[key][language==='en'?1:0];
 const id=esc(row.id),open=editor?.scope.groupId===row.id;
 const renderButton=(control,title,disabled=false)=>`<button type="button" class="button ghost" data-drop-impact-${control}="${id}" ${blocked||disabled?'disabled':''}>${t(title)}</button>`;
 const toggle=renderButton(open?'close':'open',open?'close':'open');
 if(!open)return toggle;
 if(!editor.data){
  const status=editor.error?t(editor.error):t('loading');
  return `<section class="world-drop-impact" aria-label="${t('open')}">${toggle}<p role="${editor.error?'alert':'status'}">${status}</p></section>`;
 }
 const {counts,items,total,offset,limit}=editor.data;
 const countsMarkup=Object.entries(countsToKind).map(([key,label])=>`<div><dt>${t(label)}</dt><dd>${counts[key]}</dd></div>`).join('');
 const rows=items.map(use=>{
  const name=use.ownerId===null?t('unassigned'):use.kind==='map'&&use.name&&use.number!==null?mapLabel({name:use.name,number:use.number,discriminator:use.discriminator??''}):use.name||t('unknown');
  const number=use.kind!=='map'&&use.number!==null?` #${use.number}`:'';
  return `<li><span>${t(use.kind)}</span><strong>${esc(name+number)}</strong><small>${use.references} ${t('refs')}</small>${use.ownerId?`<code>${esc(use.ownerId)}</code>`:''}</li>`;
 }).join('');
 const pages=total>limit?`<div class="world-pagination">${renderButton('previous','previous',offset===0)}<span>${offset+1}–${offset+items.length} ${t('of')} ${total}</span>${renderButton('next','next',offset+items.length>=total)}</div>`:'';
 return `<section class="world-drop-impact" aria-label="${t('open')}">${toggle}<p>${t('help')}</p><dl>${countsMarkup}</dl>${rows?`<ul>${rows}</ul>`:`<p>${t('none')}</p>`}${pages}</section>`;
}
