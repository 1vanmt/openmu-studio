import {bindStudioJump} from './studio-jump.js';
// Suggestions for this browser tab only. Fresh OpenMU reads remain authoritative.
export const NAVIGATION_PREFIX='mu.studio.navigation.v1:';
export const NAVIGATION_TTL=8*60*60*1000;
const areas=['items','items-v3','character','world','shops'];
const forbidden=/password|secret|token|cookie|session|auth|capabilit|preview|snapshot|operation|result|^(__proto__|prototype|constructor)$/i;
const guid=value=>typeof value==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value)&&value!=='00000000-0000-0000-0000-000000000000';
const name=value=>typeof value==='string'&&/^[a-zA-Z0-9]{3,10}$/.test(value);
export const navigationIdentity=value=>!!value&&name(value.accountName)&&name(value.characterName)&&guid(value.accountId)&&guid(value.characterId)&&Object.keys(value).every(key=>['accountName','accountId','characterName','characterId'].includes(key));
export const sameNavigationIdentity=(a,b)=>navigationIdentity(a)&&navigationIdentity(b)&&['accountName','accountId','characterName','characterId'].every(key=>a[key]===b[key]);
/** Reject control state and unbounded objects instead of quietly retaining a live read. */
export function safeNavigationValue(value){
 let entries=0;
 function visit(input,depth){
  if(depth>12||++entries>4000)return false;
  if(input===null||typeof input==='boolean')return true;
  if(typeof input==='string')return input.length<=64000;
  if(typeof input==='number')return Number.isFinite(input);
  if(Array.isArray(input))return input.length<=200&&input.every(item=>visit(item,depth+1));
  if(!input||typeof input!=='object')return false;
  const keys=Object.keys(input);return keys.length<=200&&keys.every(key=>key.length<=256&&!forbidden.test(key)&&visit(input[key],depth+1));
 }
 return visit(value,0);
}
export function createNavigationState({storage=globalThis.sessionStorage,owner,now=Date.now,onError=()=>{}}={}){
 if(typeof owner!=='string'||!/^[a-zA-Z0-9_.:-]{1,128}$/.test(owner))throw new Error('No se pudo vincular el contexto a la sesión de Studio.');
 const key=area=>{if(!areas.includes(area))throw new Error('Área de navegación no disponible.');return NAVIGATION_PREFIX+owner+':'+area;};
 let available=!!storage?.getItem&&!!storage?.setItem&&!!storage?.removeItem;
 const warn=()=>onError(new Error('Este navegador no pudo conservar el contexto o borrador de esta pestaña. Puedes consultar; no cierres la página si quieres conservar tus cambios sin guardar.'));
 function remove(area){try{storage?.removeItem(key(area));return true;}catch{available=false;warn();return false;}}
 return {
  get available(){return available;},
  get(area){
   try{
    const raw=storage?.getItem(key(area));if(!raw)return null;
    if(raw.length>131072)throw new Error('Oversized context.');
    const record=JSON.parse(raw),age=now()-record.updatedAt;
    if(!record||record.schemaVersion!==1||record.owner!==owner||!Number.isFinite(record.updatedAt)||age<0||age>NAVIGATION_TTL||Object.keys(record).sort().join(',')!=='owner,schemaVersion,updatedAt,value'||!safeNavigationValue(record.value))throw new Error('Invalid context.');
    return structuredClone(record.value);
   }catch{remove(area);warn();return null;}
  },
  set(area,value){
   if(!safeNavigationValue(value))throw new Error('El contexto contiene datos que no deben conservarse o excede el límite de esta pestaña.');
   const raw=JSON.stringify({schemaVersion:1,owner,updatedAt:now(),value});
   if(raw.length>131072)throw new Error('El borrador es demasiado grande para conservarlo entre pantallas. Descarta los cambios que ya no necesites.');
   try{if(!available)throw new Error('Storage unavailable.');storage.setItem(key(area),raw);if(storage.getItem(key(area))!==raw)throw new Error('Context write failed.');return true;}catch{available=false;warn();return false;}
  },
  remove,
  clear(){return areas.map(remove).every(Boolean);},
 };
}
/** Links carry only a destination suggestion; account membership is checked on arrival. */
export function navigationLocation(identity,view='character'){
 if(!navigationIdentity(identity))return '/studio/';
 const query=new URLSearchParams({account:identity.accountName,name:identity.characterName,view:view==='vault'?'vault':'character'});
 return '/studio/?'+query;
}

export const STUDIO_LANGUAGE_KEY='mu.studio.language.v1';
export const STUDIO_LANGUAGE_EVENT='studio-language-change';
const languageLabels={
 worldAdminSession:['Usa tu sesión Administrator de OpenMU.','Uses your OpenMU Administrator session.'],
 openMuSignIn:['Abrir acceso de OpenMU ↗','Open OpenMU sign-in ↗'],
 openMuAudit:['Auditoría de OpenMU ↗','OpenMU audit ↗'],
 home:['Inicio','Home'],activity:['Actividad','Activity'],compensation:['Compensación','Compensation'],economy:['Economía','Economy'],castleSiege:['Castle Siege','Castle Siege'],rules:['Reglas del juego','Game rules'],gameData:['Datos del juego','Game data'],operations:['Operación','Operations'],accounts:['Cuentas y personajes','Accounts and characters'],
 jump:['Buscar en Studio','Search Studio'],
 world:['Configuración del mundo','World settings'],shops:['Tiendas NPC','NPC Shops'],
 definitions:['Catálogo del juego','Game catalog'],community:['Guilds y Rankings','Guilds and Rankings'],
 history:['Historial y mantenimiento','History and maintenance'],logs:['Registros del servidor','Server logs'],admins:['Administradores','Admin users'],plugins:['Plugins y contenido','Plugins and content'],classicPanel:['Panel clásico','Classic panel'],
 manage:['Gestionar','Manage'],areas:['Áreas de Studio','Studio sections'],
 studioPlay:['Juego','Game'],studioAdmin:['Administración','Administration'],studioDaily:['Día a día','Day to day'],studioPlayers:['Jugadores','Players'],studioWorldGroup:['Mundo y reglas','World and rules'],originalPanels:['Otros paneles','Other panels'],
 audit:['Auditoría','Audit'],cashShop:['Cash Shop','Cash Shop'],openMuPanel:['Panel de OpenMU','OpenMU panel'],guide:['Guía del jugador','Player guide'],
 openMuCredits:['sven-n, MUnique y colaboradores','sven-n, MUnique and contributors'],
 showShopDirectory:['Mostrar tiendas de esta vista','Show shops in this view'],
 chooseCharacter:['Elige tu personaje','Choose a character'],login:['Entrar a Studio','Sign in to Studio'],
 worldTrail:['Studio / Mundo','Studio / World'],characterTrail:['Studio / Ficha del personaje','Studio / Character profile'],
 characterProfile:['Ficha del personaje','Character profile'],characterSettings:['Gestión del personaje','Character management'],
 characterSubtitle:['Stats, progreso y Skills con las reglas de OpenMU.','Stats, progression and Skills under OpenMU rules.'],
 worldSubtitle:['Rates, Drops, Spawns y NPC Shops. Cambios revisables, uno por vez.','Rates, Drops, Spawns and NPC Shops. Review one change at a time.'],
 refresh:['↻ Actualizar','↻ Refresh'],openClassicPanel:['Abrir panel clásico ↗','Open classic panel ↗'],
 historyTrail:['Studio / Historial','Studio / History'],localAdmin:['Administración local','Local administration'],
 historyTagline:['Trazabilidad y conservación','Audit and retention'],
 historySubtitle:['Consulta cada operación y conserva su evidencia al liberar el registro activo.','Review operations and keep their records when clearing space in the active log.'],
 backWorld:['Volver a Mundo','Back to World'],worldSection:['Mundo','World'],
 shopsTrail:['Studio / Mundo / Tiendas NPC','Studio / World / NPC Shops'],
 shopsSubtitle:['Organiza el surtido, elige sus Options y revisa antes de guardar.','Arrange the assortment, choose Options and review before saving.'],
 builtWith:['Basado en','Built with'],customizedWith:['Personalizado con','Customized with'],
 language:['Idioma de Studio','Studio language'],
 managementConnecting:['Conexión local a OpenMU','Local connection to OpenMU'],
 managementStudioRequired:['Acceso de Studio pendiente','Studio sign-in required'],
 managementOpenMuRequired:['Acceso de OpenMU pendiente','OpenMU sign-in required'],
 managementLocal:['Conectado a OpenMU · local','Connected to OpenMU · local'],
 managementPreview:['Candidata · sólo consulta','Candidate · read only'],
 managementQa:['QA temporal · candidato sin instalar','Temporary QA · uninstalled candidate'],
};
const navigationSelector='.sidebar, .shop-sidebar';
const languageHeaderSelector='main > :is(.topbar, .shop-topbar, .history-topbar)';
const languageBindings=new WeakMap();
const languageFallback=new WeakMap();
const allowedLanguage=value=>value==='es'||value==='en';

export function studioLanguage(document=globalThis.document){
 if(languageFallback.has(document))return languageFallback.get(document);
 try{
  const value=document?.defaultView?.localStorage?.getItem(STUDIO_LANGUAGE_KEY);
  if(allowedLanguage(value))return value;
 }catch{}
 return 'es';
}

export function studioText(key,language='es'){
 return Object.hasOwn(languageLabels,key)?languageLabels[key][language==='en'?1:0]:'';
}

function navigationLabel(link){
 const href=link.getAttribute('href');
 if(!href)return link.getAttribute('data-action')==='back-accounts'?'accounts':null;
 const [path,search='']=href.split('?');
 if(path==='/studio'||path==='/studio/')return new URLSearchParams(search).get('section')==='operations'?'operations':'accounts';
 return {'/':'classicPanel','/studio/world/':'world','/studio/character/':'characterProfile',
  '/studio/shops/':'shops','/studio/history/':'history'}[path]??null;
}

function translateLabel(node,key,language){
 const label=studioText(key,language);
 if(!label)return;
 const original=node.textContent??'';
 const prefix=original.match(/^[♙◎←]\s*/u)?.[0]??'';
 const suffix=original.endsWith(' ↗')&&!label.endsWith(' ↗')?' ↗':'';
 const caption=original===original.toUpperCase()&&original!==original.toLowerCase()?label.toUpperCase():label;
 const value=prefix+caption+suffix;
 if(original!==value)node.textContent=value;
 if(node.getAttribute('lang')!==language)node.setAttribute('lang',language);
}

export function renderStudioLanguage(document=globalThis.document){
 if(!document?.querySelectorAll)return 'es';
 const language=studioLanguage(document);
 document.documentElement?.setAttribute?.('lang',language);
 for(const node of document.querySelectorAll('[data-studio-i18n]'))translateLabel(node,node.dataset.studioI18n,language);
 for(const node of document.querySelectorAll('[data-studio-aria-label]')){
  const label=studioText(node.dataset.studioAriaLabel,language);
  if(label)node.setAttribute('aria-label',label);
 }
 for(const sidebar of document.querySelectorAll(navigationSelector)){
  for(const link of sidebar.querySelectorAll('.nav-item:not([data-studio-i18n]):not([data-studio-destination])'))translateLabel(link,navigationLabel(link),language);
  for(const nav of sidebar.querySelectorAll('nav[aria-label]')){
   nav.setAttribute('aria-label',studioText('areas',language));
  }
  const header=sidebar.parentElement?.querySelector(languageHeaderSelector);
  const host=header??sidebar;
  let control=host.querySelector('.studio-language');
  if(!control){
   control=document.createElement('div');
   control.className='studio-language'+(header?' studio-language--header':'');
   control.setAttribute('role','group');
   for(const [value,name] of [['es','Español'],['en','English']]){
    const button=document.createElement('button');
    button.type='button';
    button.className='button';
    button.dataset.studioLanguage=value;
    button.setAttribute('lang',value);
    button.setAttribute('aria-label',name);
    button.textContent=name;
    control.appendChild(button);
   }
   const footer=header?null:sidebar.querySelector('.sidebar-foot');
   if(footer)footer.before(control);
   else host.appendChild(control);
  }
  control.setAttribute('aria-label',studioText('language',language));
  control.setAttribute('lang',language);
  for(const button of control.querySelectorAll('[data-studio-language]')){
   button.setAttribute('aria-pressed',String(button.dataset.studioLanguage===language));
  }
 }
 return language;
}

export function bindStudioLanguage(document=globalThis.document){
 if(!document?.addEventListener||!document.documentElement)return ()=>{};
 if(languageBindings.has(document))return languageBindings.get(document);
 const windowObject=document.defaultView;
 const disposeJump=bindStudioJump(document,()=>studioLanguage(document));
 const announce=language=>{
  if(windowObject?.CustomEvent)document.dispatchEvent(new windowObject.CustomEvent(STUDIO_LANGUAGE_EVENT,{detail:{language}}));
 };
 const click=event=>{
  const button=event.target?.closest?.('.studio-language [data-studio-language]');
  const language=button?.dataset.studioLanguage;
  if(!allowedLanguage(language)||studioLanguage(document)===language)return;
  const restoreFocus=document.activeElement===button;
  languageFallback.set(document,language);
  try{windowObject?.localStorage?.setItem(STUDIO_LANGUAGE_KEY,language);}catch{}
  renderStudioLanguage(document);
  announce(language);
  if(button.isConnected===false){
   renderStudioLanguage(document);
   if(restoreFocus&&document.activeElement===document.body){
    document.querySelector('.studio-language [data-studio-language="'+language+'"]')?.focus({preventScroll:true});
   }
  }
 };
 const storage=event=>{
  if(event.key===STUDIO_LANGUAGE_KEY||event.key===null){
   languageFallback.delete(document);
   announce(renderStudioLanguage(document));
  }
 };
 const languageRegions=navigationSelector+', '+languageHeaderSelector+', [data-studio-i18n]';
 const changed=node=>node.nodeType===1&&(node.matches?.(languageRegions)||node.querySelector?.(languageRegions));
 const observer=windowObject?.MutationObserver?new windowObject.MutationObserver(records=>{
  if(records.some(record=>[...record.addedNodes].some(changed)))renderStudioLanguage(document);
 }):null;
 renderStudioLanguage(document);
 document.addEventListener('click',click);
 windowObject?.addEventListener('storage',storage);
 observer?.observe(document.documentElement,{subtree:true,childList:true});
 const dispose=()=>{
  disposeJump();
  document.removeEventListener('click',click);
  windowObject?.removeEventListener('storage',storage);
  observer?.disconnect();
  languageBindings.delete(document);
 };
 languageBindings.set(document,dispose);
 return dispose;
}


