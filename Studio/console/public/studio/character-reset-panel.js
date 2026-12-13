import {navigationIdentity,sameNavigationIdentity} from './navigation-state.js';

const identityKeys=['accountName','accountId','characterName','characterId'];
const features=['disabled','enabled','unconfigured','unavailable'];
const integer=(value,min=0,max=2147483647)=>Number.isInteger(value)&&value>=min&&value<=max;
const nullableBoolean=value=>typeof value==='boolean'||value===null;
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function exactResetIdentity(query){
 if([...query.keys()].length!==identityKeys.length||identityKeys.some(key=>query.getAll(key).length!==1))return null;
 const identity=Object.fromEntries(identityKeys.map(key=>[key,query.get(key)]));
 if(!navigationIdentity(identity))return null;
 return {...identity,accountId:identity.accountId.toLowerCase(),characterId:identity.characterId.toLowerCase()};
}

export function verifyResetStatus(data,identity){
 if(!data||data.source!=='saved'||!guid(data.configurationId)||!sameNavigationIdentity(data.identity,identity)
    ||!features.includes(data.feature)||typeof data.accountOnline!=='boolean'
    ||data.resets!==null&&!integer(data.resets)||data.level!==null&&!integer(data.level))return null;
 const rules=data.rules;
 if(rules===null)return data.feature==='enabled'?null:data;
 if(!rules||!['disabled','enabled'].includes(data.feature)||!integer(rules.requiredLevel)||!integer(rules.levelAfterReset)
    ||!(rules.limit===null||integer(rules.limit,1))||!integer(rules.baseZen)||typeof rules.multiplyZen!=='boolean')return null;
 const next=rules.next;
 if(next===null)return data;
 if(!next||data.resets===null||next.resetNumber!==data.resets+1||!integer(next.resetNumber,1)||!integer(next.zen)
    ||next.zen!==(rules.multiplyZen?next.resetNumber*rules.baseZen:rules.baseZen)
    ||[next.meetsLevel,next.meetsZen,next.meetsItems].some(value=>!nullableBoolean(value))
    ||next.meetsLevel!==(data.accountOnline||data.level===null?null:data.level>=rules.requiredLevel)
    ||next.meetsLimit!==(rules.limit===null||next.resetNumber<=rules.limit)
    ||data.accountOnline&&next.meetsZen!==null)return null;
 const item=next.item;
 if(item===null)return next.meetsItems===true?data:null;
 return item&&typeof item.name==='string'&&item.name.length<=256&&integer(item.group,0,255)&&integer(item.number,0,32767)
    &&integer(item.required,1)&&(item.savedCount===null||integer(item.savedCount))
    &&next.meetsItems===(data.accountOnline||item.savedCount===null?null:item.savedCount>=item.required)?data:null;
}

function translator(language){
 return (es,en)=>language==='en'?en:es;
}

export function renderCharacterReset(data,language){
 const t=translator(language), rules=data.rules, next=rules?.next;
 const format=new Intl.NumberFormat(language==='en'?'en-US':'es-PE');
 const numeric=value=>value===null?'—':format.format(value);
 const states={
  disabled:t('Desactivado en la configuración guardada','Disabled in saved configuration'),
  enabled:t('Activado en la configuración guardada','Enabled in saved configuration'),
  unconfigured:t('La configuración guardada no contiene reglas de Reset.','Saved configuration has no Reset rules.'),
  unavailable:t('No se pudo verificar la configuración de Reset.','Reset configuration could not be verified.'),
 };
 const row=(caption,value)=>'<div><dt>'+caption+'</dt><dd>'+value+'</dd></div>';
 const item=next?.item;
 const facts=rules?row('Level '+t('requerido','required'),numeric(rules.requiredLevel))
    +row('Level '+t('después del Reset','after Reset'),numeric(rules.levelAfterReset))
    +row(t('Límite de Resets','Reset limit'),rules.limit===null?t('Sin límite','Unlimited'):numeric(rules.limit))
    +row(next?t('Zen del próximo Reset','Zen for next Reset'):t('Zen base','Base Zen'),numeric(next?.zen??rules.baseZen)+' Zen'
      +(!next&&rules.multiplyZen?' '+t('× número del próximo Reset','× next Reset number'):''))
    +(item?row(t('Item requerido','Required Item'),escape(item.name)+' · '+numeric(item.required)+' '+t('requeridos','required')
      +(item.savedCount===null?'':' · '+numeric(item.savedCount)+' '+t('guardados','saved'))):'')
    :'';
 const reasonLabels={
  meetsLevel:t('Level requerido','Required Level'),
  meetsLimit:t('Límite de Resets','Reset limit'),
  meetsZen:'Zen',
  meetsItems:t('Item requerido','Required Item'),
 };
 let eligibility='';
 if(data.feature==='enabled'&&next){
  const missing=Object.keys(reasonLabels).filter(key=>next[key]===false);
  const unknown=Object.keys(reasonLabels).some(key=>next[key]===null);
  eligibility='<p class="cp-muted">'+(data.accountOnline?t('La cuenta está conectada. El progreso guardado puede diferir del juego.','The account is online. Saved progress may differ from the game.')
   :missing.length?t('Requisitos pendientes en el progreso guardado: ','Unmet requirements in saved progress: ')+missing.map(key=>reasonLabels[key]).join(', ')
   :unknown?t('Algunos requisitos guardados no pudieron verificarse.','Some saved requirements could not be verified.')
   :t('El progreso guardado cumple los requisitos consultados.','Saved progress meets the listed requirements.'))+'</p>';
 }
 const unverified=rules&&!next?'<p class="cp-muted">'+t('El costo exacto requiere un contador válido y un cálculo dentro del rango admitido.','An exact cost requires a valid saved count and in-range calculation.')+'</p>':'';
 const noCount=data.resets===null?t('Sin dato guardado','No saved value'):numeric(data.resets);
 return '<p class="cp-muted" data-reset-feature="'+data.feature+'">'+states[data.feature]+'</p>'
  +'<dl class="cp-requirements">'+row(t('Resets guardados','Saved Resets'),noCount)+row(t('Level guardado','Saved Level'),numeric(data.level))+facts+'</dl>'
  +unverified+eligibility;
}

export function mountCharacterReset(panel,identity,language){
 if(!navigationIdentity(identity))return ()=>{};
 const grid=panel.querySelector('.character-panel > .cp-grid');
 if(!grid)return ()=>{};
 const t=translator(language);
 const card=panel.ownerDocument.createElement('section');
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),22000);
 const params=new URLSearchParams(identity);
 card.className='cp-card';
 card.setAttribute('data-character-reset','');
 card.setAttribute('aria-labelledby','character-reset-heading');
 card.innerHTML='<header><h2 id="character-reset-heading">Resets</h2></header><div data-reset-content role="status">'+t('Consultando progreso guardado…','Reading saved progress…')+'</div>';
 grid.insertAdjacentElement('afterend',card);
 const content=card.querySelector('[data-reset-content]');
 let cancelled=false;
 void (async()=>{
  try{
   const response=await fetch('/api/character-reset?'+params,{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!response.ok)throw Object.assign(Error('Reset'),{status:response.status});
   const data=verifyResetStatus(await response.json(),identity);
   if(!data)throw Error('Reset');
   if(!cancelled)content.innerHTML=renderCharacterReset(data,language);
  }catch(error){
   if(cancelled)return;
   if(error.status===428){
    const view=panel.ownerDocument.defaultView,host=view.location.hostname==='localhost'?'localhost':'127.0.0.1',port=Number.isInteger(view.studioOpenMu?.port)?view.studioOpenMu.port:8090;
    content.innerHTML='<p class="cp-muted">'+t('Usa tu sesión Administrator de OpenMU para consultar Resets.','Use your OpenMU Administrator session to view Resets.')+'</p><a class="button" href="http://'+host+':'+port+'/login" target="_blank" rel="noopener noreferrer">'+t('Abrir acceso de OpenMU','Open OpenMU sign-in')+' ↗</a>';
   }else{
    content.textContent=error.status===409?t('El personaje cambió. Actualiza la ficha.','The character changed. Refresh the profile.')
     :t('No se pudo consultar Resets. Actualiza la ficha.','Reset status could not be loaded. Refresh the profile.');
   }
  }finally{clearTimeout(timer);}
 })();
 return ()=>{cancelled=true;clearTimeout(timer);controller.abort();card.remove();};
}
