// Move a character to any map and tile: pick the map, then the point on its saved terrain.
// The review still goes through the normal teleport preview; the server re-checks the tile for offline characters.
import {openSpawnTerrain} from './world-spawn-terrain.js';

const guid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

/**
 * Maps that can be a destination: one entry per map number, so the number the server receives is unambiguous.
 * Offline, event maps and maps whose safe zone is another map (Blood Castle, Devil Square...) are refused by the server, so they never appear
 * (nor do maps whose home status is unknown). An online character is moved instantly and the server allows any catalog map.
 */
export function moveDestinations(maps,online=false){
 const byNumber=new Map();
 for(const map of Array.isArray(maps)?maps:[]){
  if(!guid(map?.id)||!Number.isInteger(map.number)||map.number<0||typeof map.name!=='string'||!map.name)continue;
  byNumber.set(map.number,byNumber.has(map.number)?null:map);
 }
 if(!online)for(const [number,map] of byNumber)if(map&&(map.event===true||map.home===false||map.home===null))byNumber.set(number,null);
 return [...byNumber.values()].filter(Boolean).sort((a,b)=>a.number-b.number);
}

export function openMoveCharacter({document,api,language,opener,current,online,characterName,onChoose}){
 const t=(es,en)=>language==='en'?en:es;
 const dialog=document.createElement('dialog');
 dialog.className='studio-account-review studio-move-dialog';
 dialog.setAttribute('aria-labelledby','studio-move-title');
 dialog.innerHTML=`<form><header><h2 id="studio-move-title">${t('Mover personaje','Move character')}</h2><button type="button" class="button ghost" data-close aria-label="${t('Cerrar','Close')}">×</button></header>
  <p data-who></p>
  <label>${t('Mapa de destino','Destination map')}<select name="map" disabled><option>${t('Cargando mapas…','Loading maps…')}</option></select></label>
  <p class="small muted">${online
   ?t('Está en el juego: se moverá al instante a la casilla que elijas.','In game: the character moves instantly to the tile you pick.')
   :t('Sin conexión: elige una casilla transitable; aparecerá allí al entrar.','Offline: pick a walkable tile; the character appears there at next login.')}</p>
  <p class="small" role="status" data-status></p>
  <footer><button type="button" class="button" data-close>${t('Cancelar','Cancel')}</button><button type="submit" class="button primary" disabled>${t('Elegir punto en el mapa','Pick a point on the map')}</button></footer></form>`;
 const form=dialog.querySelector('form'),select=form.elements.namedItem('map'),submit=form.querySelector('[type=submit]'),status=dialog.querySelector('[data-status]');
 dialog.querySelector('[data-who]').textContent=characterName+(Number.isInteger(current?.map)?' · '+t('ahora en','now at')+' ('+current.x+', '+current.y+')':'');
 let configurationId=null,destinations=[],handedOver=false;
 dialog.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>dialog.close()));
 dialog.addEventListener('close',()=>{dialog.remove();if(!handedOver&&opener?.isConnected)opener.focus({preventScroll:true});});
 form.addEventListener('submit',event=>{
  event.preventDefault();
  const map=destinations.find(entry=>entry.id===select.value);
  if(!map||!configurationId)return;
  handedOver=true;
  dialog.close();
  const here=current?.map===map.number&&Number.isInteger(current.x)&&Number.isInteger(current.y)?{x1:current.x,y1:current.y,x2:current.x,y2:current.y}:null;
  openSpawnTerrain({document,api,scope:{configurationId,mapDefinitionId:map.id},rows:[],initial:here,pointOnly:true,language,opener,
   title:t('Mover a ','Move to ')+map.name,adoptLabel:t('Revisar movimiento','Review move'),
   onAdopt:area=>onChoose({mapNumber:map.number,mapName:map.name,x:area.x1,y:area.y1})});
 });
 document.body.append(dialog);
 dialog.showModal();
 (async()=>{
  try{
   const [catalog,access]=await Promise.all([api('move-maps'),api('world/access')]);
   if(!guid(access?.configurationId))throw new Error(t('OpenMU no devolvió la configuración del mundo.','OpenMU did not return the world configuration.'));
   configurationId=access.configurationId;
   destinations=moveDestinations(catalog?.maps,online===true);
   if(!destinations.length)throw new Error(t('No hay mapas disponibles.','No maps available.'));
   select.replaceChildren(...destinations.map(map=>{const option=document.createElement('option');option.value=map.id;option.textContent=map.number+' · '+map.name;option.selected=map.number===(current?.map??0);return option;}));
   select.disabled=false;submit.disabled=false;select.focus();
  }catch(error){
   status.textContent=error.status===428?t('Inicia sesión como Administrator en OpenMU para ver el terreno de los mapas.','Sign in to OpenMU as Administrator to see map terrain.'):error.message;
  }
 })();
}
