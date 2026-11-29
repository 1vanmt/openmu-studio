import {createDashboard} from './dashboard.js';
import {createNavigation} from './navigation.js';
import {itemIconMarkup,bindItemIconFallback,inventoryItemPresentation} from './item-icons.js';
import {tileAt,pointAt} from './map-math.js';
import {catalogEntries,searchEntries,isVariantBox,variantName,itemCaption} from './item-variants.js';
import {createEquipmentEditor,renderEquipmentPreview} from './equipment-editor.js';
const $=id=>document.getElementById(id), esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const label=value=>typeof value==='string'?value.split('||')[0]:value?.valueInNeutralLanguage??value?.value?.split('||')[0]??'';
const fmt=value=>new Intl.NumberFormat('es').format(Math.round(value??0));
const state={catalog:{items:[],maps:[]},account:null,character:null,gift:null,offset:0,total:0,preview:null,view:"home",previewMode:false,history:[],guide:null,drafts:new Map(),accountRequest:0,accountSelectionRequest:0,characterRequest:0,selectionVersion:0,selectionPending:false,previewRequest:0,catalogLimit:40,favoritesOnly:false,favorites:readFavorites()};
function readFavorites(){try{const value=JSON.parse(localStorage.getItem('mu-panel-favorites-v1')??'[]');return new Set(Array.isArray(value)?value.filter(v=>typeof v==='string'&&v.length<100).slice(0,100):[]);}catch{return new Set();}}
const equipmentEditor=createEquipmentEditor({root:$('item-workbench'),getCharacter:()=>state.character,preview:body=>preview(body),onError:error=>toast(error.message,true)});
const dashboard=createDashboard({root:$('dashboard-content'),api,onNavigate:view=>changeView(view)});
const navigation=createNavigation({drawer:$('sidebar'),toggle:$('navigation-toggle'),closeButton:$('navigation-close'),scrim:$('navigation-scrim'),main:$('main-content')});
bindItemIconFallback(document);
let toastTimer,searchTimer;
const draftIds=['stat-money','stat-strength','stat-agility','stat-vitality','stat-energy','stat-leadership','progress-level','progress-master','progress-points','progress-master-points','map-select','coord-x','coord-y','new-level'];
const sectionIds={stats:draftIds.filter(id=>id.startsWith('stat-')),progression:draftIds.filter(id=>id.startsWith('progress-')),teleport:['map-select','coord-x','coord-y'],level:['new-level']};
const date=value=>{if(value===null||value===undefined||value==='')return 'Fecha no disponible';const d=new Date(value);return Number.isNaN(d.getTime())?'Fecha no disponible':d.toLocaleString('es-PE');};
const exact=value=>{try{return BigInt(String(value)).toLocaleString('es-PE');}catch{return String(value??'Sin dato');}};
function setStatus(message){$('data-status').textContent=message;}
function captureDraft(){const name=state.character?.character.name;if(!name)return;const values={};for(const id of draftIds){const input=$(id);if(id==='map-select'&&!input.options.length)continue;if(input.dataset.original!==undefined&&input.value!==input.dataset.original)values[id]=input.value;}if(Object.keys(values).length)state.drafts.set(name,values);else state.drafts.delete(name);renderDraftNotice();}
function fillInput(id,value){const input=$(id),original=String(value??0);input.dataset.original=original;input.value=state.drafts.get(state.character.character.name)?.[id]??original;}
function renderDraftNotice(){const count=Object.keys(state.drafts.get(state.character?.character.name)??{}).length;$('draft-notice').hidden=!count;if(count)$('draft-notice').querySelector('span').textContent=`${count} valor${count===1?'':'es'} preparado${count===1?'':'s'} sin guardar. Actualizar conserva tu borrador.`;}
for(const id of draftIds)$(id).addEventListener('input',captureDraft);
window.addEventListener('beforeunload',event=>{captureDraft();if(state.drafts.size){event.preventDefault();event.returnValue='';}});
$('discard-draft').onclick=()=>{state.drafts.delete(state.character?.character.name);renderCharacter();toast('Borradores del personaje descartados.');};
function toast(message,error=false){$('toast').textContent=message;$('toast').classList.toggle('error',error);$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,error?12000:6500);}
async function api(path,data){
 if(state.previewMode&&data&&['preview','apply'].includes(path))throw new Error('Esta vista es de consulta. Los cambios están deshabilitados aquí.');
 let response;try{response=await fetch('/api/'+path,{method:data?'POST':'GET',headers:data?{'Content-Type':'application/json'}:{},body:data?JSON.stringify(data):undefined});}catch{throw new Error('No se pudo conectar con el panel local. Comprueba que esté abierto y vuelve a actualizar.');}
 let value;try{value=await response.json();}catch{throw new Error('El panel devolvió una respuesta inesperada. Actualiza para volver a consultar.');}
 if(response.status===401&&path!=='login')showLogin();if(!response.ok)throw new Error(value.error||'No se pudo completar la acción.');return value;
}
async function action(button,work){if(button?.disabled)return;if(button)button.disabled=true;try{await work();}catch(error){toast(error.message,true);}finally{if(button)button.disabled=false;}}
function showLogin(){dashboard.invalidate();navigation.close({restoreFocus:false});$('login').hidden=false;$('shell').hidden=true;state.selectionVersion++;state.characterRequest++;state.accountSelectionRequest++;state.selectionPending=false;state.previewRequest++;state.preview=null;$('review').close();}
function beginSelection(){state.selectionVersion++;state.selectionPending=true;state.previewRequest++;state.preview=null;$('review').close();}
function icon(group,name=''){if(/ring/i.test(name))return'◉';if(/jewel|gem|stone/i.test(name))return'◆';if(/apple|potion/i.test(name))return'◒';return ({0:'⚔',1:'⚒',2:'♠',3:'⚑',4:'➶',5:'⚚',6:'⛨',7:'♜',8:'♙',9:'Ⅱ',10:'✋',11:'⌁',12:'⋈',13:'✧',14:'◆',15:'▤'})[group]??'✧';}
function attribute(character,name){return (character.attributes??[]).find(a=>a.name===name)?.value??0;}
function mapName(number){return state.catalog.maps.find(m=>m.number===number)?.name??`Mapa ${number}`;}
async function loadCatalog(){
 $('catalog-items').innerHTML='<p class="loading" role="status">Preparando el catálogo real de tu servidor…</p>';
 try{state.catalog=await api('catalog');const current=$('map-select').value;$('map-select').innerHTML=state.catalog.maps.map(m=>`<option value="${m.number}">${esc(m.name)}</option>`).join('');if(current)$('map-select').value=current;renderCatalog();if(state.character)renderCharacter();}
 catch(error){$('catalog-items').innerHTML='<div class="inline-error"><strong>No se pudo cargar el catálogo.</strong><p>Actualiza los datos para reintentar. Tus borradores se conservan.</p></div>';throw error;}
}
async function start(){const session=await api('session');state.previewMode=session.preview===true;$('preview-notice').hidden=!state.previewMode;$('preview-badge').hidden=!state.previewMode;$('shell').dataset.preview=String(state.previewMode);$('login').hidden=true;$('shell').hidden=false;changeView('home',{load:false,focus:false});setStatus('Cargando datos…');await dashboard.load();setStatus('Consulta: '+date(new Date()));}
$('login-form').addEventListener('submit',event=>{event.preventDefault();action(event.submitter,async()=>{const values=new FormData(event.target);try{await api('login',{username:values.get('username'),password:values.get('password')});}catch(error){$('login-error').textContent=error.message;throw error;}event.target.password.value='';$('login-error').textContent='';await start();}).catch(()=>{});});
$('logout').onclick=()=>action($('logout'),async()=>{await api('logout',{});showLogin();});
async function loadAccounts(){
 const request=++state.accountRequest,q=$('account-search').value;$('accounts').setAttribute('aria-busy','true');$('accounts').innerHTML='<p class="loading" role="status">Buscando cuentas…</p>';
 try{const result=await api('accounts?q='+encodeURIComponent(q)+'&offset='+state.offset);if(request!==state.accountRequest)return;state.total=result.total;$('account-count').textContent=`${result.total} cuenta${result.total===1?'':'s'}`;$('prev-accounts').disabled=state.offset===0;$('next-accounts').disabled=state.offset+20>=result.total;
 $('accounts').innerHTML=result.items.map(a=>`<button class="account-row ${state.account?.loginName===a.loginName?'selected':''}" data-account="${esc(a.loginName)}" aria-pressed="${state.account?.loginName===a.loginName}"><span class="account-avatar">${esc(a.loginName.slice(0,1).toUpperCase())}</span><span><strong>${esc(a.loginName)}</strong><small>${esc(a.state==='Normal'?'Jugador':a.state)}</small></span></button>`).join('')||'<div class="loading"><strong>No encontramos esa cuenta.</strong><p>Prueba el nombre del personaje o pulsa Ver todas.</p></div>';
 $('accounts').querySelectorAll('[data-account]').forEach(b=>b.onclick=()=>action(b,()=>selectAccount(b.dataset.account)));
 }catch(error){if(request===state.accountRequest)$('accounts').innerHTML='<div class="inline-error"><strong>No se pudieron consultar las cuentas.</strong><p>Comprueba Mundo y pulsa Actualizar datos para reintentar.</p></div>';throw error;}finally{if(request===state.accountRequest)$('accounts').setAttribute('aria-busy','false');}
}
async function selectAccount(name){
 captureDraft();beginSelection();++state.characterRequest;const request=++state.accountSelectionRequest,selectionVersion=state.selectionVersion;
 try{const account=await api('account?name='+encodeURIComponent(name));if(request!==state.accountSelectionRequest)return;state.account=account;
 $('accounts').querySelectorAll('[data-account]').forEach(b=>{b.classList.toggle('selected',b.dataset.account===name);b.setAttribute('aria-pressed',String(b.dataset.account===name));});
 const characters=account.characters??[];$('account-characters').innerHTML='<p class="eyebrow">PERSONAJES DE ESTA CUENTA</p>'+characters.map(c=>`<button class="character-row" data-character="${esc(c.name)}"><span>♙</span><span><strong>${esc(c.name)}</strong><small>${esc(label(c.characterClass))}</small></span></button>`).join('');
 $('account-characters').querySelectorAll('[data-character]').forEach(b=>b.onclick=()=>action(b,()=>selectCharacter(b.dataset.character)));
 if(characters.length)await selectCharacter(characters.find(c=>c.name===state.character?.character.name)?.name??characters[0].name);
 else{state.character=null;$('character-content').hidden=true;$('empty-character').hidden=false;$('account-characters').innerHTML+='<p class="small muted">Esta cuenta aún no tiene personajes. Crea uno dentro del juego.</p>';}
 }finally{if(request===state.accountSelectionRequest&&selectionVersion===state.selectionVersion)state.selectionPending=false;}
}
async function selectCharacter(name,{capture=true}={}){
 if(capture)captureDraft();beginSelection();const request=++state.characterRequest;setStatus('Consultando '+name+'…');
 try{const result=await api('character?name='+encodeURIComponent(name));if(request!==state.characterRequest)return;state.character=result;$('account-characters').querySelectorAll('[data-character]').forEach(b=>{b.classList.toggle('selected',b.dataset.character===name);b.setAttribute('aria-pressed',String(b.dataset.character===name));});renderCharacter();setStatus('Consulta: '+date(new Date()));}catch(error){if(request===state.characterRequest)setStatus('No se pudo actualizar · datos anteriores');throw error;}finally{if(request===state.characterRequest)state.selectionPending=false;}
}
function renderCharacter(){const data=state.character;if(!data)return;const c=data.character,live=data.live,online=!!data.canUseLive,level=live?.level??attribute(data,'Level'),map=live?.map??c.map,x=live?.x??live?.positionX??c.positionX,y=live?.y??live?.positionY??c.positionY;$('empty-character').hidden=true;$('character-content').hidden=false;$('character-card').innerHTML=`<div class="character-emblem">♙</div><div><h2>${esc(c.name)}</h2><p>${esc(label(c.characterClass))} · Level ${fmt(level)}</p><div class="character-metrics"><span>ZEN <strong>${fmt(data.money)}</strong></span><span>EXP <strong>${fmt(data.experience)}</strong></span><span>${esc(mapName(map))} <strong>${x}, ${y}</strong></span></div></div><span class="badge">${data.online?online?'● En el juego':'● Cuenta conectada':'○ Desconectado'}</span>`;$('item-count').textContent=`${data.inventoryTotal??0} objetos`;
 const attrs={money:data.money,strength:attribute(data,'Base Strength'),agility:attribute(data,'Base Agility'),vitality:attribute(data,'Base Vitality'),energy:attribute(data,'Base Energy'),leadership:attribute(data,'Base Leadership')};for(const[k,v]of Object.entries(attrs)){fillInput('stat-'+k,Math.round(v??0));}fillInput('new-level',Math.round(level||1));renderProgression();
 equipmentEditor.update(data);renderInventory();renderEquipment();$('travel-hint').textContent=online?'Haz clic en el mapa o escribe las coordenadas. OpenMU comprobará que el destino sea transitable.':'El personaje está desconectado. Puedes devolverlo a Lorencia (134, 134). Para elegir otro punto, entra al juego y actualiza.';if(!online){fillInput('map-select',0);fillInput('coord-x',134);fillInput('coord-y',134);}else if(state.catalog.maps.length){fillInput('map-select',map);fillInput('coord-x',x);fillInput('coord-y',y);}for(const id of sectionIds.stats)$(id).disabled=!!data.online;$('stats-form').querySelector('button[type=submit]').disabled=!!data.online;$('new-level').disabled=!data.canUseLive;$('level-form').querySelector('button[type=submit]').disabled=!data.canUseLive;captureDraft();updateMap();}
function renderInventory(){const inventory=state.character.inventory??[],grid=$('inventory-grid');grid.innerHTML=Array.from({length:64},()=>'<span class="grid-cell"></span>').join('');inventory.filter(item=>!item.equipped).forEach(item=>{const index=item.itemSlot-12;if(index<0||index>=64)return;const name=itemName(item),visual=inventoryItemPresentation(item,state.catalog.items),{width,height}=visual,button=document.createElement('button');button.className='inventory-item';button.style.gridColumn=`${index%8+1} / span ${width}`;button.style.gridRow=`${Math.floor(index/8)+1} / span ${height}`;button.innerHTML=itemIconMarkup(visual.image,icon(visual.image?.group,name));button.title=variantName(item)??itemCaption({...item,name});button.setAttribute('aria-label',button.title);button.onclick=()=>{equipmentEditor.select(item,'inventory');$('item-details').innerHTML=`<span class="empty-icon">${icon(visual.image?.group,name)}</span><h3>${esc(name)}</h3><dl><dt>${variantName(item)?'Variante':'Level'}</dt><dd>${esc(variantName(item)??('+'+item.level))}</dd><dt>Durability</dt><dd>${fmt(item.durability)}</dd><dt>Skill</dt><dd>${item.hasSkill?'Sí':'No'}</dd><dt>Options</dt><dd>${item.options?.length??0}</dd></dl><p class="small muted">Posición guardada: ${item.itemSlot}</p>`;};grid.append(button);});}
function renderCatalog(){
 const query=$('item-search').value,group=$('item-category').value;
 let matches=searchEntries(catalogEntries(state.catalog.items),query,group);
 if(state.favoritesOnly)matches=matches.filter(item=>state.favorites.has(item.key));
 if(!query.trim())matches.sort((a,b)=>Number(state.favorites.has(b.key))-Number(state.favorites.has(a.key))||Number(b.group===14)-Number(a.group===14)||a.displayName.localeCompare(b.displayName));
 const shown=matches.slice(0,state.catalogLimit);
 $('catalog-count').textContent=`${matches.length} opciones · mostrando ${shown.length}`;
 $('catalog-favorites').setAttribute('aria-pressed',String(state.favoritesOnly));
 $('catalog-more').hidden=shown.length>=matches.length;
 $('catalog-items').innerHTML=shown.map(item=>`<div class="catalog-choice"><button class="catalog-item ${state.gift?.key===item.key?'selected':''}" draggable="true" data-item="${esc(item.key)}" aria-label="Elegir ${esc(item.displayName)}">${itemIconMarkup(item,icon(item.group,item.displayName))}<strong>${esc(item.displayName)}</strong></button><button class="item-favorite" data-favorite="${esc(item.key)}" aria-label="Favorito: ${esc(item.displayName)}" aria-pressed="${state.favorites.has(item.key)}">${state.favorites.has(item.key)?'★':'☆'}</button></div>`).join('')||'<p class="loading">Sin resultados. Prueba otra búsqueda o desactiva Favoritos.</p>';
 $('catalog-items').querySelectorAll('[data-item]').forEach(button=>{
  button.onclick=()=>chooseGift(button.dataset.item);
  button.ondragstart=event=>{event.dataTransfer.setData('text/plain',button.dataset.item);event.dataTransfer.effectAllowed='copy';chooseGift(button.dataset.item);};
 });
 $('catalog-items').querySelectorAll('[data-favorite]').forEach(button=>button.onclick=()=>{
  const key=button.dataset.favorite;
  if(state.favorites.has(key))state.favorites.delete(key);
  else{if(state.favorites.size>=100){toast('Puedes guardar hasta 100 favoritos en este navegador.');return;}state.favorites.add(key);}
  try{localStorage.setItem('mu-panel-favorites-v1',JSON.stringify([...state.favorites]));}catch{}
  renderCatalog();
 });
}
function itemName(item){const known=variantName(item);if(known)return known;const name=label(item.name);if(name!=='Horn of Fenrir')return name;const variant=['Gold','Black','Blue'].find(color=>(item.options??[]).some(o=>String(o.name).includes(color+' Fenrir')));return name+' ('+(variant??'Red')+')';}
function chooseGift(key){
 state.gift=catalogEntries(state.catalog.items).find(item=>item.key===key||item.id===key);
 if(!state.gift)return;
 const item=state.gift,box=isVariantBox(item);
 $('gift-form').hidden=false;
 $('fenrir-variant-field').hidden=!(item.group===13&&item.number===37);
 $('fenrir-variant').value='red';
 $('gift-level-label').textContent=box?'Variante':'Item Level';
 $('gift-level').innerHTML=Array.from({length:item.maxLevel+1},(_,level)=>`<option value="${level}">${esc(variantName(item,level)??('+'+level+(level===0?' · Normal':'')))}</option>`).join('');
 $('gift-level').value=String(item.defaultLevel);
 updateGiftSummary();
 $('catalog-items').querySelectorAll('[data-item]').forEach(button=>button.classList.toggle('selected',button.dataset.item===item.key));
}
function updateGiftSummary(){
 if(!state.gift)return;
 const item=state.gift,level=Number($('gift-level').value);
 $('gift-summary').innerHTML=`<h3>${esc(isVariantBox(item)?variantName(item,level):item.name)}</h3>`;
 if(isVariantBox(item))item.key=`${item.id}@${level}`;
}
$('gift-level').onchange=()=>{updateGiftSummary();renderCatalog();};
$('catalog-favorites').onclick=()=>{state.favoritesOnly=!state.favoritesOnly;state.catalogLimit=40;renderCatalog();};
$('catalog-more').onclick=()=>{state.catalogLimit+=40;renderCatalog();};
$('catalog-clear').onclick=()=>{$('item-search').value='';$('item-category').value='';state.favoritesOnly=false;state.catalogLimit=40;renderCatalog();};
$('catalog-shortcuts').querySelectorAll('[data-query]').forEach(button=>button.onclick=()=>{
 $('item-search').value=button.dataset.query;$('item-category').value=button.dataset.group;state.catalogLimit=40;state.favoritesOnly=false;renderCatalog();
});
function renderProgression(){
 const data=state.character,p=data.progression??{level:attribute(data,'Level'),masterLevel:attribute(data,'Master Level'),experience:data.experience,masterExperience:data.masterExperience,levelUpPoints:data.levelUpPoints,masterLevelUpPoints:data.masterLevelUpPoints},rules=data.progressionRules;
 const supported=!!data.progression&&!!rules;
 fillInput('progress-level',p.level);fillInput('progress-master',p.masterLevel);fillInput('progress-points',p.levelUpPoints);fillInput('progress-master-points',p.masterLevelUpPoints);
 $('progress-level').min=String(p.level||1);$('progress-master').min=String(p.masterLevel||0);
 $('progress-level').max=String(rules?.maximumLevel??400);$('progress-master').max=String(rules?.maximumMasterLevel??200);
 $('progress-master').readOnly=!rules?.isMasterClass;$('progress-master-points').readOnly=!rules?.isMasterClass;
 $('progression-current').textContent=`Último guardado: Level ${fmt(p.level)} · Master Level ${fmt(p.masterLevel)} · EXP ${exact(p.experience)} · Master EXP ${exact(p.masterExperience)}`;
 $('progression-fields').disabled=!!data.online||!supported;
 $('progression-availability').textContent=data.online?'Sal de la cuenta de juego y actualiza los datos para editar el progreso.':!supported?'La lectura de progreso aún no está disponible en el servidor. Actualiza tras completar su instalación.':rules.isMasterClass?'Clase Master detectada. El servidor comprobará los límites antes de guardar.':'Este personaje aún no es una clase Master. Mantén Master Level y Master Points en 0.';
}
async function preview(body){
 if(!state.character)throw new Error('Selecciona primero un personaje.');
 if(state.selectionPending)throw new Error('Espera a que termine de cargar la selección y vuelve a revisar el cambio.');
 state.preview=null;$('review').close();
 const target=state.character,targetName=target.character.name,selectionVersion=state.selectionVersion,request=++state.previewRequest,gift=state.gift?{...state.gift}:null;
 const statOriginals=Object.fromEntries(sectionIds.stats.map(id=>[id,$(id).dataset.original]));
 const result=await api('preview',{...body,characterName:targetName});
 if(request!==state.previewRequest||selectionVersion!==state.selectionVersion||state.selectionPending||state.character?.character.name!==targetName)throw new Error('La selección cambió mientras se preparaba la vista previa. Revisa de nuevo el cambio para el personaje elegido.');
 $('review-title').textContent=result.title;
 const names={money:'Zen',strength:'Strength',agility:'Agility',vitality:'Vitality',energy:'Energy',leadership:'Leadership',level:'Level',masterLevel:'Master Level',experience:'EXP',masterExperience:'Master EXP',levelUpPoints:'Points disponibles',masterLevelUpPoints:'Master Points disponibles'};
 let fields={};
 if(body.action==='item'){fields={Objeto:variantName(gift??{},body.level)??gift?.name??'Objeto seleccionado',Destino:body.vault?'Vault de la cuenta':'Inventory · primer espacio libre'};if(!isVariantBox(gift??{}))fields.Level='+'+body.level;}
 if(body.action==='item'&&body.fenrirVariant)fields['Fenrir Variant']=({red:'Red',black:'Black',blue:'Blue',gold:'Gold'})[body.fenrirVariant];
 if(body.action==='teleport')fields={Mapa:mapName(body.mapNumber),'Coordenada X':body.x,'Coordenada Y':body.y};
 if(body.action==='stats')for(const[k,v]of Object.entries(body.changes))fields[names[k]]=`${fmt(Number(statOriginals['stat-'+k]))} → ${fmt(v)}`;
 if(body.action==='level')fields={'Level actual':target.live?.level??attribute(target,'Level'),'Level solicitado':body.level,'EXP y Points':'Conservan sus valores actuales'};
 if(body.action==='progression'){
  const before=result.before?.progression,after=result.after?.progression;
  if(!before||!after||!['level','masterLevel','experience','masterExperience','levelUpPoints','masterLevelUpPoints'].every(key=>before[key]!==undefined&&after[key]!==undefined)){state.preview=null;throw new Error('La vista previa no incluye el progreso completo. No se habilitó la confirmación.');}
  for(const key of ['level','masterLevel','experience','masterExperience','levelUpPoints','masterLevelUpPoints'])fields[names[key]]=`${exact(before[key])} → ${exact(after[key])}`;
 }
 if(body.action==='equipment'||body.action==='inventoryMove'||body.action==='equipmentAncient')fields=renderEquipmentPreview(result,body);
 $('review-diff').innerHTML=Object.entries(fields).map(([key,value])=>`<div class="diff-row"><span>${esc(key)}</span><strong>${esc(value)}</strong></div>`).join('');
 if(body.action==='level')$('review-diff').insertAdjacentHTML('beforeend','<p class="review-warning">Este ajuste administrativo no sincroniza EXP ni entrega Points. No equivale a subir jugando ni a ejecutar un Reset.</p>');
 if(body.action==='progression')$('review-diff').insertAdjacentHTML('beforeend','<p class="review-warning">La EXP se conserva si el Level no cambia. Al subir se usa el umbral del servidor. Se conservan Stats, Skills, Equipment y Resets.</p>');
 $('review-expiry').textContent=`Se aplicará una sola vez al confirmar.${result.expiresAt?' Vence: '+date(result.expiresAt)+'.':' La vista previa vence en unos minutos.'}`;
 state.preview={...result,body,targetName,selectionVersion};
 $('review').showModal();
}
function giftPayload(vault=$('gift-vault').checked){return {action:'item',itemId:state.gift.id,level:Number($('gift-level').value),vault,...(state.gift.group===13&&state.gift.number===37?{fenrirVariant:$('fenrir-variant').value}:{})};}
$('give-item').onclick=()=>action($('give-item'),async()=>{if(!state.gift)throw new Error('Elige un objeto.');await preview(giftPayload());});
const drop=$('drop-zone');drop.ondragover=event=>{event.preventDefault();event.dataTransfer.dropEffect='copy';drop.classList.add('over');};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=event=>{event.preventDefault();drop.classList.remove('over');const id=event.dataTransfer.getData('text/plain');if(!catalogEntries(state.catalog.items).some(i=>i.key===id||i.id===id))return;chooseGift(id);action(null,()=>preview(giftPayload(false)));};
drop.onclick=()=>{$('gift-catalog').scrollIntoView({behavior:'smooth',block:'start'});$('item-search').focus({preventScroll:true});};drop.setAttribute('role','button');drop.setAttribute('aria-label','Elegir un objeto del catálogo');drop.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();drop.click();}};
function updateMap(){const number=Number($('map-select').value||0),image=$('map-image');image.hidden=false;image.src='/maps/'+number+'.png';image.onerror=()=>{image.hidden=true;};$('map-label').textContent=`${mapName(number)} · ${$('coord-x').value}, ${$('coord-y').value}`;const canvas=$('map-canvas'),ctx=canvas.getContext('2d');ctx.clearRect(0,0,512,512);ctx.strokeStyle='#ffffff12';ctx.lineWidth=1;for(let v=0;v<=512;v+=64){ctx.beginPath();ctx.moveTo(v,0);ctx.lineTo(v,512);ctx.moveTo(0,v);ctx.lineTo(512,v);ctx.stroke();}const point=pointAt(Number($('coord-x').value),Number($('coord-y').value));const x=point.left,y=point.top;ctx.beginPath();ctx.arc(x,y,10,0,Math.PI*2);ctx.fillStyle='#e4c578';ctx.fill();ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();}
$('map-select').onchange=updateMap;$('coord-x').oninput=updateMap;$('coord-y').oninput=updateMap;
$('map-canvas').onclick=event=>{if(!state.character?.canUseLive){toast('Entra al juego para elegir un destino libre. Desconectado puedes usar Volver a Lorencia.',true);return;}const rect=event.currentTarget.getBoundingClientRect();const tile=tileAt(event.clientX,event.clientY,rect);$('coord-x').value=tile.x;$('coord-y').value=tile.y;captureDraft();updateMap();};
$('home').onclick=()=>{$('map-select').value='0';$('coord-x').value='134';$('coord-y').value='134';captureDraft();updateMap();};
$('teleport').onclick=()=>action($('teleport'),()=>preview({action:'teleport',mapNumber:Number($('map-select').value),x:Number($('coord-x').value),y:Number($('coord-y').value)}));
$('stats-form').onsubmit=event=>{event.preventDefault();action(event.submitter,async()=>{const changes={};for(const key of ['money','strength','agility','vitality','energy','leadership']){const input=$('stat-'+key);if(input.value!==input.dataset.original)changes[key]=Number(input.value);}await preview({action:'stats',changes});});};
$('progression-form').onsubmit=event=>{event.preventDefault();action(event.submitter,()=>preview({action:'progression',payload:{level:Number($('progress-level').value),masterLevel:Number($('progress-master').value),levelUpPoints:Number($('progress-points').value),masterLevelUpPoints:Number($('progress-master-points').value)}}));};
$('level-form').onsubmit=event=>{event.preventDefault();action(event.submitter,()=>preview({action:'level',level:Number($('new-level').value)}));};
$('cancel-review').onclick=()=>$('review').close();$('review').addEventListener('close',()=>{if(!$('review').open)state.preview=null;});
function appliedDraftValues(body){
 if(body.action==='stats')return Object.fromEntries(Object.entries(body.changes).map(([key,value])=>['stat-'+key,String(value)]));
 if(body.action==='progression'){const p=body.payload;return {'progress-level':String(p.level),'progress-master':String(p.masterLevel),'progress-points':String(p.levelUpPoints),'progress-master-points':String(p.masterLevelUpPoints)};}
 if(body.action==='teleport')return {'map-select':String(body.mapNumber),'coord-x':String(body.x),'coord-y':String(body.y)};
 if(body.action==='level')return {'new-level':String(body.level)};
 return {};
}
$('confirm-change').onclick=()=>action($('confirm-change'),async()=>{
 if(!state.preview)return;
 const {id,body,targetName:name,selectionVersion}=state.preview;state.preview=null;
 if(state.selectionPending||selectionVersion!==state.selectionVersion||state.character?.character.name!==name){$('review').close();throw new Error('La selección cambió. Revisa de nuevo el cambio para el personaje elegido antes de confirmar.');}
 $('review').close();
 let result;try{result=await api('apply',{id});}catch(error){toast(error.message+' La confirmación ya no se reutiliza; consulta el Historial y los valores actuales antes de repetir.',true);return;}
 captureDraft();const values=state.drafts.get(name)??{};for(const [key,value] of Object.entries(appliedDraftValues(body)))if(values[key]===value)delete values[key];if(Object.keys(values).length)state.drafts.set(name,values);else state.drafts.delete(name);
 if(state.selectionVersion!==selectionVersion||state.selectionPending||state.character?.character.name!==name){toast('Guardado. '+result.title);return;}
 try{await selectCharacter(name,{capture:false});toast('Guardado. '+result.title);}catch(error){toast('Cambio aplicado. No se pudo actualizar la consulta: '+error.message+' No repitas la operación; actualiza los datos.',true);}
});
$('test-accounts').onclick=()=>{captureDraft();clearTimeout(searchTimer);$('account-search').value='qa';state.offset=0;action($('test-accounts'),loadAccounts);};
$('account-search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{state.offset=0;action(null,loadAccounts);},350);};$('all-accounts').onclick=()=>{$('account-search').value='';state.offset=0;action(null,loadAccounts);};$('prev-accounts').onclick=()=>{state.offset=Math.max(0,state.offset-20);action(null,loadAccounts);};$('next-accounts').onclick=()=>{state.offset+=20;action(null,loadAccounts);};$('item-search').oninput=renderCatalog;$('item-category').onchange=renderCatalog;
function openTab(name,{focus=false}={}){const buttons=[...document.querySelectorAll('[data-tab]')];buttons.forEach(button=>{const active=button.dataset.tab===name;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;button.id='tab-'+button.dataset.tab;button.setAttribute('aria-controls',button.dataset.tab+'-tab');const panel=$(button.dataset.tab+'-tab');panel.hidden=!active;panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby',button.id);});if(focus)buttons.find(b=>b.dataset.tab===name)?.focus();}
document.querySelectorAll('[data-tab]').forEach(button=>{button.onclick=()=>openTab(button.dataset.tab);button.onkeydown=event=>{const buttons=[...document.querySelectorAll('[data-tab]')],index=buttons.indexOf(button);let next;if(event.key==='ArrowRight')next=(index+1)%buttons.length;if(event.key==='ArrowLeft')next=(index+buttons.length-1)%buttons.length;if(event.key==='Home')next=0;if(event.key==='End')next=buttons.length-1;if(next!==undefined){event.preventDefault();openTab(buttons[next].dataset.tab,{focus:true});}};});
openTab('inventory');
document.querySelectorAll('[data-open-tab]').forEach(button=>button.onclick=()=>openTab(button.dataset.openTab,{focus:true}));
$('quick-gift').onclick=()=>drop.click();
async function history(){
 $('history-list').setAttribute('aria-busy','true');$('history-list').innerHTML='<p class="loading">Consultando los últimos cambios…</p>';
 try{const result=await api('history');state.history=result.items;const selected=$('history-character').value,names=[...new Set(result.items.map(item=>item.character).filter(Boolean))].sort();$('history-character').innerHTML='<option value="">Todos los personajes</option>'+names.map(name=>`<option value="${esc(name)}">${esc(name)}</option>`).join('');if(names.includes(selected))$('history-character').value=selected;renderHistory();}
 catch(error){$('history-list').innerHTML='<div class="inline-error"><strong>No se pudo consultar el Historial.</strong><p>Pulsa Actualizar datos para reintentar. No se repitió ninguna operación.</p></div>';throw error;}finally{$('history-list').setAttribute('aria-busy','false');}
}
function renderHistory(){
 const q=$('history-search').value.trim().toLocaleLowerCase('es'),character=$('history-character').value,status=$('history-status').value;
 const matches=state.history.filter(item=>(!character||item.character===character)&&(!status||item.status===status)&&(!q||[item.title,item.error,item.character].join(' ').toLocaleLowerCase('es').includes(q)));
 $('history-count').textContent=`${matches.length} de ${state.history.length} registros recientes · una solicitud y su resultado pueden aparecer por separado`;
 $('history-list').innerHTML=matches.map(item=>`<article class="history-row"><div><p>${esc(item.title)}</p><small>${esc(item.character??'Personaje no indicado')} · ${esc(date(item.time))}</small>${item.error?'<p class="history-error">'+esc(item.error)+'</p>':''}${item.status==='revisar'?'<p class="history-warning">El resultado es incierto. Comprueba el Inventory o los valores guardados antes de repetir el cambio.</p>':''}${item.status==='iniciado'?'<p class="small muted">Se registró la solicitud. Busca su resultado posterior antes de repetirla.</p>':''}</div><span class="badge status-${esc(item.status)}">${esc(({aplicado:'Aplicado',iniciado:'Solicitado',revisar:'Resultado incierto'})[item.status]??item.status)}</span></article>`).join('')||`<div class="empty-state"><span class="empty-icon">◷</span><h2>${state.history.length?'No hay coincidencias':'Una historia por escribir'}</h2><p>${state.history.length?'Prueba otros filtros o pulsa Limpiar.':'Tus entregas y cambios aparecerán aquí después de confirmar.'}</p></div>`;
}
for(const id of ['history-search','history-character','history-status'])$(id).addEventListener(id==='history-search'?'input':'change',renderHistory);
$('history-clear').onclick=()=>{$('history-search').value='';$('history-character').value='';$('history-status').value='';renderHistory();};
function changeView(view,{load=true,focus=true}={}){if(!['home','characters','world','history'].includes(view))return;captureDraft();state.view=view;document.querySelectorAll('[data-view]').forEach(button=>{const active=button.dataset.view===view;button.classList.toggle('active',active);if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});for(const name of ['home','characters','world','history'])$(name+'-view').hidden=view!==name;$('breadcrumb').textContent=({home:'Inicio',characters:'Personajes',world:'Mundo',history:'Historial'})[view];navigation.close({restoreFocus:false});if(focus)$('main-content').focus();if(!load)return;if(view==='home')action(null,()=>dashboard.load());if(view==='characters')action(null,async()=>{await Promise.all([loadAccounts(),state.catalog.items.length?Promise.resolve():loadCatalog()]);});if(view==='history')action(null,history);if(view==='world')action(null,loadWorld);}
document.querySelectorAll('[data-view]').forEach(button=>button.onclick=()=>changeView(button.dataset.view));
$('refresh').onclick=()=>action($('refresh'),async()=>{captureDraft();if(state.view==='home'){await dashboard.load();return;}if(state.view==='history'){await history();return;}if(state.view==='world'){await loadWorld();return;}if(state.character)await selectCharacter(state.character.character.name);else await loadAccounts();if(!state.catalog.items.length)await loadCatalog();});
start().catch(error=>{showLogin();if(!/Inicia sesion/.test(error.message))$('login-error').textContent=error.message;});

function renderEquipment(){
 const data=state.character,items=(data.inventory??[]).filter(i=>i.equipped);
 const slots=['Staff / Weapon','Shield / Weapon','Helm','Armor','Pants','Gloves','Boots','Wings','Pet','Pendant','Ring 1','Ring 2'];
 $('equipment-count').textContent=`${items.length} equipado${items.length===1?'':'s'}`;
 $('equipment-grid').innerHTML=items.sort((a,b)=>a.itemSlot-b.itemSlot).map(i=>`<button class="gear-item" data-slot="${i.itemSlot}"><small>${slots[i.itemSlot]}</small><strong>${esc(itemName(i))}</strong><span>+${i.level} · ${i.options?.length??0} Options</span></button>`).join('')||'<p class="small muted">Sin Equipment equipado.</p>';
 $('equipment-grid').querySelectorAll('[data-slot]').forEach(button=>button.onclick=()=>{
  const item=items.find(i=>i.itemSlot===Number(button.dataset.slot));
  equipmentEditor.select(item,'inventory');
  $('equipment-detail').innerHTML=`<strong>${esc(itemName(item))} +${item.level}</strong><p>Durability ${fmt(item.durability)} · ${item.hasSkill?'Skill · ':''}${item.options?.length??0} Options</p><ul>${(item.options??[]).map(o=>`<li>${esc(o.name)}</li>`).join('')}</ul>`;
 });
 $('skill-count').textContent=`${data.skillsTotal??0} aprendidas · consulta`;
 $('learned-skill-list').innerHTML=(data.skills??[]).map(s=>`<span>${esc(label(s.name))}</span>`).join('')||'<p class="small muted">No hay Skills aprendidas en el último guardado.</p>';
 $('progress-summary').textContent=`Master Level ${fmt(attribute(data,'Master Level'))} · ${fmt(attribute(data,'Resets'))} Resets · ${fmt(data.levelUpPoints)} Points · ${fmt(data.masterLevelUpPoints)} Master Points`;
}



async function loadWorldProfile(){
 const container=$('world-profile');
 container.innerHTML='<p class="small muted">Consultando configuración…</p>';
 try{
  const profile=await api('world-profile'),live=profile.live,snapshot=profile.reviewSnapshot;
  const rate=value=>value==null?'Sin dato':`${new Intl.NumberFormat('es-PE',{maximumFractionDigits:4}).format(value)}x`;
  const value=n=>n==null?'Sin dato':fmt(n);
  const cells=[['EXP',rate(live.experienceRate)],['Master EXP',rate(live.masterExperienceRate)],['Max Level',value(live.maximumLevel)],['Max Master',value(live.maximumMasterLevel)],['Party',value(live.maximumPartySize)]];
  container.innerHTML=`<p class="small muted">${esc(live.message)}</p><div class="world-profile-grid">${cells.map(([name,amount])=>`<div><small>${name}</small><strong>${esc(amount)}</strong></div>`).join('')}</div><p class="small muted">Consulta: ${esc(date(live.checkedAt))}</p>`;
  if(snapshot?.status==='saved_review')container.insertAdjacentHTML('beforeend',`<div class="review-snapshot"><strong>Revisión guardada · ${esc(snapshot.reviewDate)}</strong><p>Reset jugable: ${snapshot.resetEnabled===null?'Sin dato':snapshot.resetEnabled?'Activado':'Desactivado'}</p><p>PvP en configuración revisada: ${snapshot.pvpEnabledOnReviewedChannels===null?'Sin dato':snapshot.pvpEnabledOnReviewedChannels?'Habilitado':'Desactivado'}</p><p>${esc(snapshot.message)}</p></div>`);
 }catch{container.innerHTML='<p class="small muted">No se pudo consultar el perfil. Pulsa Actualizar perfil para reintentar.</p>';}
}
$('refresh-world').onclick=()=>action($('refresh-world'),loadWorldProfile);

function resetCatalogResults(){state.catalogLimit=40;renderCatalog();}
$('item-search').oninput=resetCatalogResults;
$('item-category').onchange=resetCatalogResults;

function sizeLabel(bytes){if(!Number.isFinite(bytes)||bytes<0)return 'Tamaño no disponible';if(bytes<1024)return fmt(bytes)+' B';if(bytes<1024**2)return (bytes/1024).toFixed(1)+' KB';if(bytes<1024**3)return (bytes/1024**2).toFixed(1)+' MB';return (bytes/1024**3).toFixed(2)+' GB';}
async function loadMaintenance(){
 const container=$('maintenance');container.innerHTML='<p class="loading" role="status">Consultando servicios y respaldos locales…</p>';
 try{const data=await api('maintenance'),verification=data.restoreVerification??{status:'not_tested',message:'Todavía no se ha registrado una prueba de restauración.'};
 container.innerHTML=`<div class="service-list">${(data.services??[]).map(service=>`<div class="service-row"><div><strong>${esc(service.label)}</strong><small>${service.port?'Puerto '+esc(service.port):'Servicio local'}</small></div><span class="service-status service-${esc(service.status)}"><span aria-hidden="true">●</span> ${esc(({running:'En ejecución',stopped:'Detenido',unknown:'Sin confirmar'})[service.status]??'Sin confirmar')}</span></div>`).join('')||'<p class="small muted">No se recibieron datos de los servicios.</p>'}</div><p class="small muted section-note">Consulta: ${esc(date(data.checkedAt))}. El estado indica disponibilidad local; no confirma una prueba completa de juego.</p><div class="backup-section"><h3>Respaldos disponibles <span class="badge">${(data.backups??[]).length}</span></h3><div class="backup-list">${(data.backups??[]).map(backup=>`<div class="backup-row"><strong>${esc(backup.name)}</strong><small>${esc(date(backup.createdAt))} · ${esc(sizeLabel(backup.sizeBytes))}</small></div>`).join('')||'<p class="small muted section-note">No se encontraron respaldos en la carpeta local consultada.</p>'}</div></div><div class="restore-check restore-${esc(verification.status)}"><strong>Comprobación de restauración · ${esc(({verified:'Verificada',not_tested:'Sin prueba registrada',failed:'Requiere revisión'})[verification.status]??'Sin confirmar')}</strong><p>${esc(verification.message??'Sin información adicional.')}</p>${verification.checkedAt?'<small>'+esc(date(verification.checkedAt))+'</small>':''}</div>`;
 }catch(error){container.innerHTML='<div class="inline-error"><strong>No se pudo consultar el estado local.</strong><p>'+esc(error.message)+'</p><p>Pulsa Actualizar mundo para reintentar.</p></div>';}
}
async function loadWorld(){await Promise.allSettled([loadWorldProfile(),loadMaintenance(),loadPackageGuide(),loadBalanceOverview()]);}
$('refresh-world-all').onclick=()=>action($('refresh-world-all'),loadWorld);

function editorLink(value){try{const url=new URL(value);return url.origin==='http://127.0.0.1:8090'?url.href:null;}catch{return null;}}
async function loadPackageGuide(){
 $('package-guide').innerHTML='<p class="loading" role="status">Consultando la guía del paquete local…</p>';
 try{state.guide=await api('package-guide');renderPackageGuide();}
 catch(error){$('package-guide-intro').innerHTML='';$('guide-count').textContent='';$('package-guide').innerHTML='<div class="inline-error"><strong>No se pudo consultar la guía.</strong><p>'+esc(error.message)+'</p><p>Pulsa Actualizar mundo para reintentar.</p></div>';}
}
function renderPackageGuide(){
 const data=state.guide;if(!data)return;const query=$('guide-search').value.trim().toLocaleLowerCase('es');
 const features=(data.features??[]).filter(feature=>!query||[feature.title,feature.description,feature.status,feature.reason,feature.location,...(feature.requires??[])].join(' ').toLocaleLowerCase('es').includes(query));
 $('guide-count').textContent=`${features.length} de ${(data.features??[]).length} funciones · ${data.source??'Revisión del paquete'} · ${data.reviewedAt??'Sin fecha'}`;
 $('package-guide-intro').innerHTML=`<p class="hint guide-context">${esc(data.message)}</p>${data.identity?`<div class="world-identity"><span class="eyebrow">${esc(data.identity.status)}</span><h3>${esc(data.identity.title)}</h3><p>${esc(data.identity.description)}</p></div>`:''}${Array.isArray(data.visibilityGuide)&&data.visibilityGuide.length?`<details class="guide-explainer"><summary>¿Por qué algunas funciones no aparecen dentro del juego?</summary><ul>${data.visibilityGuide.map(value=>`<li>${typeof value==='string'?esc(value):`<strong>${esc(value.title)}</strong> · ${esc(value.reason)}`}</li>`).join('')}</ul></details>`:''}`;
 $('package-guide').innerHTML=`<div class="feature-grid">${features.map(feature=>{const link=editorLink(feature.editor);return `<article class="feature-card"><div class="feature-heading"><h3>${esc(feature.title)}</h3><span class="badge feature-${esc(feature.visibility??'not_verified')}">${esc(feature.status)}</span></div><p>${esc(feature.description)}</p><dl>${feature.location?`<dt>Dónde está</dt><dd>${esc(feature.location)}</dd>`:''}${feature.reason?`<dt>Para encontrarla</dt><dd>${esc(feature.reason)}</dd>`:''}${feature.requires?.length?`<dt>Requisitos</dt><dd>${feature.requires.map(value=>esc(value)).join(' · ')}</dd>`:''}</dl><div class="feature-next"><strong>Por comprobar</strong><p>${esc(feature.next)}</p></div>${link?`<a class="text-link" href="${esc(link)}" target="_blank" rel="noopener">Consultar en el panel avanzado ↗</a>`:''}</article>`;}).join('')||'<div class="empty-state"><h3>No hay funciones con esa búsqueda</h3><p>Prueba otro nombre o borra el filtro.</p></div>'}</div>${data.pending?.length?`<div class="guide-pending"><h3>Funciones pendientes de localizar</h3><ul>${data.pending.map(value=>`<li>${esc(value)}</li>`).join('')}</ul></div>`:''}`;
}
$('guide-search').oninput=renderPackageGuide;

async function loadBalanceOverview(){
 const container=$('balance-overview');container.setAttribute('aria-busy','true');container.innerHTML='<p class="loading" role="status">Consultando los valores guardados de las clases…</p>';
 try{const data=await api('balance-overview'),classes=Array.isArray(data.classes)?data.classes:[];
 if(data.status!=='available'||!classes.length){container.innerHTML=`<div class="balance-empty"><strong>Todavía no hay una base medida disponible.</strong><p>${esc(data.message??'Actualiza Mundo cuando estén preparados los personajes de prueba.')}</p>${data.checkedAt?`<small>Consulta: ${esc(date(data.checkedAt))}</small>`:''}</div>`;return;}
 const number=value=>value===null||value===undefined?'Sin dato':fmt(value),prepared=data.phase==='prepared_qa';
 const phaseTitle=prepared?'Perfiles QA preparados · Level 200':'Base inicial P0 · progreso natural';
 const phaseDetail=prepared?'Entrada y guardado comprobados; combate aparte.':'Entrada inicial y guardado comprobados; combate pendiente.';
 container.innerHTML=`<div class="balance-status"><span class="badge">${phaseTitle}</span><p><strong>${phaseDetail}</strong></p><p>${esc(data.message??'Los valores corresponden a una verificación guardada. Todavía no hay un veredicto de balance.')}</p></div><div class="balance-table-wrap"><table class="balance-table"><caption>Valores de la verificación · ${esc(date(data.checkedAt))} · ${classes.length} personajes</caption><thead><tr><th scope="col">Clase</th><th scope="col">Personaje</th><th scope="col">Level</th><th scope="col">EXP</th><th scope="col">Max HP</th><th scope="col">Max MP</th><th scope="col">Items</th><th scope="col">Skills</th></tr></thead><tbody>${classes.map(item=>`<tr><th scope="row" data-label="Clase">${esc(item.className??'Clase sin dato')}</th><td data-label="Personaje">${esc(item.character??'Sin personaje')}</td><td data-label="Level">${esc(number(item.level))}</td><td data-label="EXP">${esc(item.experience===null||item.experience===undefined?'Sin dato':exact(item.experience))}</td><td data-label="Max HP">${esc(number(item.maxHP))}</td><td data-label="Max MP">${esc(number(item.maxMP))}</td><td data-label="Items">${esc(number(item.itemCount))}</td><td data-label="Skills">${esc(number(item.skillCount))}</td></tr>`).join('')}</tbody></table></div><p class="small muted section-note">Verificación: ${esc(date(data.checkedAt))}. Es una consulta guardada, no un monitor en vivo. Estos valores no determinan el rendimiento en combate.</p>`;
 }catch(error){container.innerHTML='<div class="inline-error"><strong>No se pudo consultar la base de las clases.</strong><p>'+esc(error.message)+'</p><p>Pulsa Actualizar mundo para reintentar.</p></div>';}finally{container.setAttribute('aria-busy','false');}
}
