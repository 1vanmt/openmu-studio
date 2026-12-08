// Plugins, chat commands and content by version: validation shared by the page and the Studio server.
// OpenMU decides every change through its own preview, confirmation token and audit; these checks only
// keep Studio from sending or showing anything other than what the admin reviewed.
const guidPattern=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const control=/[\u0000-\u001f\u007f-\u009f]/u;
export const CONTENT_TYPES=Object.freeze(['Maps','CharacterClasses','Monsters','Items','MiniGames']);
export const CONTENT_STATES=Object.freeze(['all','active','inactive']);
export const CONTENT_PAGE_SIZE=100;
export const MAX_CONTENT_IDS=5000;
export const MAX_PATCH_FIELDS=50;
export const CHARACTER_STATUS=Object.freeze({Normal:0,Banned:1,GameMaster:32});
export const STUDIO_AUDIT_PATH='/studio/audit/';
export const STUDIO_EVENTS_PATH='/studio/world/'; // Mundo › Eventos y cajas › Eventos (no deep link yet)

export class PluginDataError extends Error{constructor(message,status=400){super(message);this.status=status;}}
const invalid=(message='Los datos de Plugins y contenido son inválidos.')=>{throw new PluginDataError(message,400);};
const unconfirmed=()=>{throw new PluginDataError('OpenMU no confirmó la respuesta esperada. Actualiza antes de continuar.',502);};
const plain=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const exactKeys=(value,keys)=>plain(value)&&Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const text=(value,max)=>typeof value==='string'&&value.length<=max;
const optionalText=(value,max)=>value===null||value===undefined||text(value,max);
const count=value=>Number.isSafeInteger(value)&&value>=0;
export const isGuid=value=>typeof value==='string'&&guidPattern.test(value)&&value!==zero;
export const isToken=value=>typeof value==='string'&&/^[0-9A-F]{64}$/i.test(value);
export const escapePlugins=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

// ---------- Requests ----------

export function contentQuery(params){
 const allowed=['type','state','text','offset'];
 for(const key of params.keys())if(!allowed.includes(key)||params.getAll(key).length!==1)invalid();
 const type=params.get('type'),state=params.get('state')??'all',raw=params.get('text')??'',search=raw.trim(),offset=params.get('offset')??'0';
 if(!CONTENT_TYPES.includes(type)||!CONTENT_STATES.includes(state)||search.length>40||control.test(raw)
  ||!/^(?:0|[1-9][0-9]{0,5})$/.test(offset)||Number(offset)>100000||Number(offset)%CONTENT_PAGE_SIZE!==0)invalid();
 const query=new URLSearchParams({type,state,offset});
 if(search)query.set('text',search);
 return query;
}

export function settingsQuery(params){
 const id=params.get('id');
 if(params.size!==1||!isGuid(id))invalid('Elige un plugin de la lista.');
 return new URLSearchParams({id:id.toLowerCase()});
}

function approval(value,keys){
 const expected=[...keys,'apply'];
 if(value?.apply===true)expected.push('confirmationToken');
 if(!exactKeys(value,expected)||typeof value.apply!=='boolean'||value.apply&&!isToken(value.confirmationToken))invalid();
 return value.apply?{confirmationToken:value.confirmationToken.toUpperCase()}:{};
}

export function pluginActiveCommand(value){
 const extra=approval(value,['pluginId','active']);
 if(!isGuid(value.pluginId)||typeof value.active!=='boolean')invalid();
 return {pluginId:value.pluginId.toLowerCase(),active:value.active,apply:value.apply,...extra};
}

const fieldName=name=>/^[A-Za-z_][A-Za-z0-9_]{0,99}$/.test(name)&&!['__proto__','prototype','constructor'].includes(name);
const patchValue=value=>value===null||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)
 ||typeof value==='string'&&value.length<=64&&/^[A-Za-z0-9_.:+-]+$/.test(value);
export function pluginSettingsCommand(value){
 const extra=approval(value,['pluginId','patch']);
 const keys=plain(value.patch)?Object.keys(value.patch):[];
 if(!isGuid(value.pluginId)||keys.length<1||keys.length>MAX_PATCH_FIELDS||!keys.every(fieldName)||!keys.every(key=>patchValue(value.patch[key])))invalid();
 // Sorted keys: OpenMU binds the review to the exact patch text, so the apply must repeat it byte for byte.
 const patch={};for(const key of [...keys].sort())patch[key]=value.patch[key];
 return {pluginId:value.pluginId.toLowerCase(),patch,apply:value.apply,...extra};
}

export function contentRestrictCommand(value){
 const extra=approval(value,['target']);
 if(typeof value.target!=='string'||!/^(?:Version[0-9]{3}[A-Za-z]{0,5}|Season[0-9]{1,2}(?:Episode[0-9]{1,2})?)$/.test(value.target))invalid();
 return {target:value.target,apply:value.apply,...extra};
}

export function contentSetCommand(value){
 const extra=approval(value,['activateIds','deactivateIds']);
 const list=items=>Array.isArray(items)&&items.length<=MAX_CONTENT_IDS&&items.every(isGuid);
 if(!list(value.activateIds)||!list(value.deactivateIds))invalid();
 const activate=[...new Set(value.activateIds.map(id=>id.toLowerCase()))].sort(),deactivate=[...new Set(value.deactivateIds.map(id=>id.toLowerCase()))].sort();
 const total=activate.length+deactivate.length;
 if(activate.length!==value.activateIds.length||deactivate.length!==value.deactivateIds.length||total<1||total>MAX_CONTENT_IDS||activate.some(id=>deactivate.includes(id)))
  invalid('Marca entre 1 y 5000 entradas distintas para activar o desactivar.');
 return {activateIds:activate,deactivateIds:deactivate,apply:value.apply,...extra};
}

// ---------- Responses ----------

function checkChatCommand(value){
 if(value===null)return true;
 return exactKeys(value,['command','name','description','usage','minimumStatus','parameters'])&&text(value.command,64)&&value.command.startsWith('/')
  &&text(value.name,200)&&text(value.description,2000)&&text(value.usage,500)&&text(value.minimumStatus,40)
  &&Array.isArray(value.parameters)&&value.parameters.length<=20&&value.parameters.every(p=>exactKeys(p,['name','shortName','type','required','values'])
   &&text(p.name,100)&&optionalText(p.shortName,40)&&text(p.type,100)&&typeof p.required==='boolean'&&Array.isArray(p.values)&&p.values.length<=50&&p.values.every(v=>text(v,100)));
}

export function checkPluginList(data){
 if(!exactKeys(data,['configurationId','total','plugins'])||!isGuid(data.configurationId)||!Array.isArray(data.plugins)
  ||data.plugins.length>2000||data.total!==data.plugins.length)unconfirmed();
 const ids=new Set();
 for(const row of data.plugins){
  if(!exactKeys(row,['id','name','description','typeName','point','configured','active','liveActive','hasCustomConfiguration','editableSettings','eventSchedule','chatCommand'])
   ||!isGuid(row.id)||ids.has(row.id.toLowerCase())||!text(row.name,200)||!optionalText(row.description,4000)||!text(row.typeName,400)||!optionalText(row.point,200)
   ||typeof row.configured!=='boolean'||(row.configured?typeof row.active!=='boolean':row.active!==null)||typeof row.liveActive!=='boolean'
   ||typeof row.hasCustomConfiguration!=='boolean'||!count(row.editableSettings)||row.editableSettings>100||!row.hasCustomConfiguration&&row.editableSettings!==0
   ||typeof row.eventSchedule!=='boolean'||!checkChatCommand(row.chatCommand))unconfirmed();
  ids.add(row.id.toLowerCase());
 }
 return data;
}

const FIELD_KINDS=['boolean','enum','integer','number','timespan'];
const timespanPattern=/^-?(?:\d{1,8}\.)?\d{1,2}:\d{2}:\d{2}(?:\.\d{1,7})?$/;
function fieldValue(field,value){
 if(value===null)return field.nullable;
 if(field.kind==='boolean')return typeof value==='boolean';
 if(field.kind==='enum')return typeof value==='string'&&field.values.includes(value);
 if(field.kind==='integer')return Number.isSafeInteger(value);
 if(field.kind==='number')return typeof value==='number'&&Number.isFinite(value);
 return typeof value==='string'&&timespanPattern.test(value);
}
export function checkPluginSettings(data,pluginId){
 if(!exactKeys(data,['pluginId','name','active','stateFingerprint','fields','hiddenFields'])||String(data.pluginId).toLowerCase()!==pluginId.toLowerCase()
  ||!text(data.name,200)||typeof data.active!=='boolean'||!isToken(data.stateFingerprint)||!Array.isArray(data.fields)||data.fields.length>100
  ||!Array.isArray(data.hiddenFields)||data.hiddenFields.length>100||!data.hiddenFields.every(name=>text(name,100)))unconfirmed();
 const names=new Set();
 for(const field of data.fields){
  const keys=['name','caption','description','kind','type','nullable','value'];
  if(plain(field)&&Object.hasOwn(field,'values'))keys.push('values');
  if(plain(field)&&Object.hasOwn(field,'minimum'))keys.push('minimum','maximum');
  if(!exactKeys(field,keys)||!fieldName(field.name)||names.has(field.name)||!text(field.caption,200)||!optionalText(field.description,2000)
   ||!FIELD_KINDS.includes(field.kind)||!text(field.type,100)||typeof field.nullable!=='boolean'
   ||(field.kind==='enum')!==Array.isArray(field.values)||field.values&&(field.values.length>200||!field.values.every(v=>text(v,100)))
   ||Object.hasOwn(field,'minimum')&&!(Number.isFinite(field.minimum)&&Number.isFinite(field.maximum)&&field.minimum<=field.maximum)
   ||!fieldValue(field,field.value))unconfirmed();
  names.add(field.name);
 }
 return data;
}

export function checkContentPage(data,query){
 const offset=Number(query.get('offset'));
 if(!plain(data)||data.type!==query.get('type')||data.offset!==offset||data.limit!==CONTENT_PAGE_SIZE||!count(data.total)||!count(data.activeCount)||data.activeCount>data.total
  ||!Array.isArray(data.items)||data.items.length!==Math.min(CONTENT_PAGE_SIZE,Math.max(0,data.total-offset))
  ||!Array.isArray(data.versions)||data.versions.length<1||data.versions.length>200
  ||!data.versions.every(v=>exactKeys(v,['name','value'])&&text(v.name,40)&&count(v.value)&&v.value>0))unconfirmed();
 const ids=new Set();
 for(const row of data.items){
  if(!exactKeys(row,['id','key','name','introducedIn','isActive'])||!isGuid(row.id)||ids.has(row.id)||!text(row.key,60)||!text(row.name,200)
   ||!text(row.introducedIn,40)||typeof row.isActive!=='boolean')unconfirmed();
  ids.add(row.id);
 }
 const state=query.get('state');
 if(state!=='all'&&!data.items.every(row=>row.isActive===(state==='active')))unconfirmed();
 return data;
}

function previewOrApplied(result,command){
 if(command.apply){if(result?.status!=='applied'||!plain(result.change))unconfirmed();}
 else if(!plain(result?.change)||!isToken(result.confirmationToken)||!Number.isFinite(Date.parse(result.expiresAt))||typeof result.restartRequired!=='boolean'||!optionalText(result.restartGuidance,1000))unconfirmed();
 return result;
}

export function verifyPluginChange(result,command){
 previewOrApplied(result,command);
 const change=result.change,settings=Object.hasOwn(command,'patch');
 if(change.kind!=='plugin'||String(change.pluginId).toLowerCase()!==command.pluginId||!isToken(change.stateFingerprint)||!isToken(change.afterStateFingerprint)
  ||!plain(change.before)||!plain(change.after)||typeof change.before.active!=='boolean'||typeof change.revertAvailable!=='boolean')unconfirmed();
 if(settings){
  const keys=Object.keys(command.patch).sort();
  if(change.after.active!==change.before.active||!plain(change.before.settings)||!plain(change.after.settings)
   ||Object.keys(change.after.settings).sort().join('|')!==keys.join('|')||Object.keys(change.before.settings).sort().join('|')!==keys.join('|'))unconfirmed();
 }else if(change.after.active!==command.active||Object.hasOwn(change.after,'settings'))unconfirmed();
 return result;
}

export function verifyContentChange(result,command){
 previewOrApplied(result,command);
 const change=result.change;
 if(change.kind!=='contentActivation'||!count(change.activated)||!count(change.deactivated)||!plain(change.types)||typeof change.keysOmitted!=='boolean'||!isToken(change.stateFingerprint))unconfirmed();
 if(Object.hasOwn(command,'activateIds')&&(change.activated>command.activateIds.length||change.deactivated>command.deactivateIds.length))unconfirmed();
 for(const [type,entry] of Object.entries(change.types)){
  if(!CONTENT_TYPES.includes(type)||!plain(entry))unconfirmed();
  const ok=change.keysOmitted?count(entry.activate)&&count(entry.deactivate)
   :Array.isArray(entry.activate)&&Array.isArray(entry.deactivate)&&[...entry.activate,...entry.deactivate].every(key=>text(key,60));
  if(!ok)unconfirmed();
 }
 return result;
}

// ---------- Page helpers ----------

export function pluginPoints(plugins){
 return [...new Set(plugins.map(row=>row.point).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
}

// Data migrations and initial data loaders: OpenMU runs them itself and an admin never toggles them.
export const INTERNAL_POINTS=Object.freeze(['Configuration update','Data initialization']);
export const PLUGIN_PAGE_SIZE=50;
export const isInternalPlugin=row=>INTERNAL_POINTS.includes(row.point);

/** Filters and orders the list: chat commands first, then gameplay plugins by name; internal ones only on request. */
export function filterPlugins(plugins,{search='',state='all',point='',internal=false}={}){
 const needle=search.trim().toLowerCase();
 return plugins.filter(row=>(internal||point&&INTERNAL_POINTS.includes(point)||!isInternalPlugin(row))
  &&(!needle||row.name.toLowerCase().includes(needle)||(row.description??'').toLowerCase().includes(needle)||row.typeName.toLowerCase().includes(needle))
  &&(state==='all'||state==='active'&&row.active===true||state==='inactive'&&row.active===false||state==='settings'&&row.editableSettings>0||state==='mismatch'&&row.configured&&row.active!==row.liveActive)
  &&(!point||row.point===point))
  .map((row,index)=>({row,index,rank:row.chatCommand?0:isInternalPlugin(row)?2:1}))
  .sort((a,b)=>a.rank-b.rank||a.index-b.index).map(entry=>entry.row);
}

/** One page of rows, with the offset clamped to the last page. */
export function pagePlugins(rows,offset=0,size=PLUGIN_PAGE_SIZE){
 const last=rows.length?Math.floor((rows.length-1)/size)*size:0;
 const start=Math.min(Math.max(0,Math.floor(offset/size)*size),last);
 return {offset:start,rows:rows.slice(start,start+size),total:rows.length};
}

/** Which account types can use each command: a command needs its plugin active and the character status at least its minimum. */
export function chatCommandRows(plugins,{search='',status='all'}={}){
 const needle=search.trim().toLowerCase();
 return plugins.filter(row=>row.chatCommand).map(row=>{
  const minimum=CHARACTER_STATUS[row.chatCommand.minimumStatus];
  const known=minimum!==undefined;
  return {plugin:row,command:row.chatCommand,known,
   normal:known&&row.active===true&&CHARACTER_STATUS.Normal>=minimum,
   gameMaster:known&&row.active===true&&CHARACTER_STATUS.GameMaster>=minimum};
 }).filter(row=>(!needle||[row.command.command,row.command.name,row.command.description].some(value=>value.toLowerCase().includes(needle)))
  &&(status==='all'||status==='normal'&&row.command.minimumStatus==='Normal'||status==='gameMaster'&&row.command.minimumStatus==='GameMaster'||status==='inactive'&&row.plugin.active!==true))
  .sort((a,b)=>a.command.command.localeCompare(b.command.command));
}

/** Same caption rules as the OpenMU content page: 2900 → 0.29, 8903 → 0.89c, 601000 → Season 6 Episode 1. */
export function versionCaption(value,language='es'){
 if(!Number.isSafeInteger(value)||value<=0)return language==='en'?'Unknown':'Desconocida';
 if(value>=100000){
  const season=Math.floor(value/100000),episode=Math.floor(value%100000/1000);
  return 'Season '+season+(episode?' Episode '+episode:'');
 }
 const patch=value%100,suffix=patch===0?'':patch<=26?String.fromCharCode(96+patch):String.fromCharCode(64+patch-26)+'+';
 return Math.floor(value/10000)+'.'+String(Math.floor(value/100)%100).padStart(2,'0')+suffix;
}

export function versionValue(name,versions){return versions.find(row=>row.name===name)?.value??0;}

/** Reads one edited input; throws a message for the admin when the value doesn't fit the field. */
export function parseFieldValue(field,raw,language='es'){
 const l=(es,en)=>language==='en'?en:es;
 if(field.kind==='boolean'){if(typeof raw!=='boolean')throw new PluginDataError(l('Elige sí o no.','Choose yes or no.'));return raw;}
 const value=String(raw??'').trim();
 if(value===''){if(field.nullable)return null;throw new PluginDataError(l(`${field.caption}: escribe un valor.`,`${field.caption}: enter a value.`));}
 if(field.kind==='enum'){if(!field.values.includes(value))throw new PluginDataError(l(`${field.caption}: elige una opción de la lista.`,`${field.caption}: choose an option from the list.`));return value;}
 if(field.kind==='timespan'){if(!timespanPattern.test(value))throw new PluginDataError(l(`${field.caption}: usa hh:mm:ss (o d.hh:mm:ss).`,`${field.caption}: use hh:mm:ss (or d.hh:mm:ss).`));return value;}
 const number=Number(value.replace(',','.'));
 if(!/^-?\d+(?:[.,]\d+)?$/.test(value)||!Number.isFinite(number))throw new PluginDataError(l(`${field.caption}: escribe un número.`,`${field.caption}: enter a number.`));
 if(field.kind==='integer'&&!Number.isSafeInteger(number))throw new PluginDataError(l(`${field.caption}: escribe un número entero.`,`${field.caption}: enter a whole number.`));
 if(Object.hasOwn(field,'minimum')&&(number<field.minimum||number>field.maximum))
  throw new PluginDataError(l(`${field.caption}: debe estar entre ${field.minimum} y ${field.maximum}.`,`${field.caption}: must be between ${field.minimum} and ${field.maximum}.`));
 return number;
}

/** Builds a merge patch with only the fields whose value differs from the saved one. */
export function buildSettingsPatch(fields,raws,language='es'){
 const patch={};
 for(const field of fields){
  if(!Object.hasOwn(raws,field.name))continue;
  const value=parseFieldValue(field,raws[field.name],language);
  if(value!==field.value)patch[field.name]=value;
 }
 return patch;
}

export const showValue=(value,language='es')=>value===null||value===undefined?'—':value===true?(language==='en'?'Yes':'Sí'):value===false?'No'
 :plain(value)&&value.hidden?(language==='en'?'(hidden)':'(oculto)'):plain(value)&&value.changed?(language==='en'?'(changed)':'(cambiado)'):String(value);

/** What OpenMU does after saving, in plain words. */
export function liveNote(kind,language='es'){
 const l=(es,en)=>language==='en'?en:es;
 if(kind==='active')return l('Se aplica en vivo: al guardar, OpenMU avisa al gestor de plugins del servidor y lo activa o desactiva sin reiniciar.',
  'Applies live: when saved, OpenMU notifies the server’s plugin manager, which turns it on or off without a restart.');
 if(kind==='settings')return l('Se aplica en vivo al plugin al guardar. Algunos plugins solo leen su configuración al iniciar un evento o un canal; si no ves el efecto, reinicia el canal desde Operación.',
  'Applies live to the plugin when saved. Some plugins only read their settings when an event or a channel starts; if you don’t see the effect, restart the channel from Operations.');
 return l('Se aplica en vivo al guardar: el contenido inactivo deja de estar disponible (mapas sin entrada, Items sin Drop). Los Monsters que ya aparecieron siguen hasta reiniciar el servidor.',
  'Applies live when saved: inactive content stops being available (maps can’t be entered, Items don’t drop). Monsters already spawned remain until the server restarts.');
}
