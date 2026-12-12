import {historyCaption,historyScope} from './history-model.js';
import {auditOperationName,auditOutcomeName} from './audit-app.js';

// One timeline for what Studio prepared and what OpenMU recorded. Read only:
// every row links to the page that can act on it.
const STUDIO_TONE={resolved:'good',applied:'warn',dispatched:'warn',uncertain:'bad',prepared:'muted'};
const OPENMU_TONE={Succeeded:'good',Recorded:'good',Pending:'warn',Failed:'bad',Refused:'bad'};
const validTime=value=>typeof value==='string'&&Number.isFinite(Date.parse(value));

const LAUNCHER_ACTION={start:['Encender OpenMU','Start OpenMU'],stop:['Apagar OpenMU','Stop OpenMU'],restart:['Reiniciar OpenMU','Restart OpenMU']};
const LAUNCHER_OUTCOME={started:['OpenMU encendido','OpenMU started','good'],stopped:['OpenMU apagado','OpenMU stopped','good'],restarted:['OpenMU reiniciado','OpenMU restarted','good'],
 failed:['El script falló','The script failed','bad'],timeout:['Sin respuesta a tiempo','No answer in time','bad'],still_running:['Sigue respondiendo','Still answering','bad'],ports_busy:['Puerto ocupado','Port in use','bad']};
const guid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/** Link to the exact OpenMU audit entry; the audit page opens its detail. */
export const auditHref=id=>guid(id)?'/studio/audit/?'+new URLSearchParams({id}):'/studio/audit/';

/** Server start/stop results and automatic ban lifts, read from Studio's own action log (not kept by OpenMU or the journal). */
export function systemEntries(system,language='es',target={}){
 const l=(pair)=>pair[language==='en'?1:0];
 const rows=[];
 for(const row of Array.isArray(system)?system:[]){
  if(!row||!validTime(row.when))continue;
  if(row.kind==='launcher'&&LAUNCHER_ACTION[row.action]&&LAUNCHER_OUTCOME[row.outcome]){
   if(target.account||target.character)continue;
   const outcome=LAUNCHER_OUTCOME[row.outcome];
   rows.push({source:'studio',when:row.when,title:l(LAUNCHER_ACTION[row.action]),area:typeof row.user==='string'?row.user:'',state:l(outcome),tone:outcome[2],problem:outcome[2]==='bad',href:'/studio/home/',account:null,character:null});
  }else if(row.kind==='ban-lift'&&typeof row.loginName==='string'&&/^[A-Za-z0-9]{1,10}$/.test(row.loginName)){
   if(target.character||target.account&&target.account.toLowerCase()!==row.loginName.toLowerCase())continue;
   const query=new URLSearchParams({account:row.loginName});if(guid(row.accountId))query.set('accountId',row.accountId);
   rows.push({source:'studio',when:row.when,title:language==='en'?'Temporary ban lifted: '+row.loginName:'Bloqueo temporal levantado: '+row.loginName,area:language==='en'?'Automatic':'Automático',
    state:language==='en'?'Applied':'Aplicado',tone:'good',problem:false,href:'/studio/?'+query,account:row.loginName,character:null});
  }
 }
 return rows;
}

export function activityEntries({studio=[],openmu=[],system=[]}={},language='es',target={}){
 const rows=[];
 for(const row of Array.isArray(studio)?studio:[]){
  if(!row||typeof row.title!=='string'||!validTime(row.updatedAt??row.createdAt))continue;
  const closed=row.resolution==='not_submitted';
  rows.push({source:'studio',when:row.updatedAt??row.createdAt,title:row.title,area:historyScope(row,language)??'',
   state:historyCaption(row,language),tone:closed?'muted':STUDIO_TONE[row.status]??'warn',problem:!closed&&row.status==='uncertain',href:'/studio/history/',
   account:typeof row.accountName==='string'?row.accountName:null,character:typeof row.characterName==='string'?row.characterName:null});
 }
 for(const row of Array.isArray(openmu)?openmu:[]){
  if(!row||typeof row.operation!=='string'||!validTime(row.startedAt))continue;
  rows.push({source:'openmu',when:row.startedAt,title:auditOperationName(row.operation,language),area:[row.principalName,row.frontend].filter(Boolean).join(' · '),
   state:auditOutcomeName(row.outcome,language),tone:OPENMU_TONE[row.outcome]??'warn',problem:row.outcome==='Failed'||row.outcome==='Refused',href:auditHref(row.id)});
 }
 rows.push(...systemEntries(system,language,target));
 return rows.sort((a,b)=>Date.parse(b.when)-Date.parse(a.when));
}

/** Reads ?account= and ?character= from the page address; anything else is ignored. */
export function activityTarget(search){
 const query=new URLSearchParams(search),account=query.get('account'),character=query.get('character');
 const target={};
 if(account&&/^[A-Za-z0-9]{1,10}$/.test(account))target.account=account;
 if(character&&character.length<=32&&!/[\u0000-\u001f]/.test(character))target.character=character;
 return target;
}

export function filterActivity(rows,filter){
 if(filter==='studio'||filter==='openmu')return rows.filter(row=>row.source===filter);
 if(filter==='problems')return rows.filter(row=>row.problem||row.tone==='warn');
 return rows;
}

export function dayLabel(when,language='es',now=new Date()){
 const date=new Date(when),start=d=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).getTime();
 const days=Math.round((start(now)-start(date))/86400000);
 if(days===0)return language==='en'?'Today':'Hoy';
 if(days===1)return language==='en'?'Yesterday':'Ayer';
 return date.toLocaleDateString(language==='en'?'en':'es',{weekday:'long',day:'numeric',month:'long'});
}

export function groupByDay(rows,language='es',now=new Date()){
 const groups=[];
 for(const row of rows){const label=dayLabel(row.when,language,now);const last=groups.at(-1);if(last?.label===label)last.rows.push(row);else groups.push({label,rows:[row]});}
 return groups;
}
