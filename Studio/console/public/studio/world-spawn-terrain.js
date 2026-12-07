import {tileAt} from '../map-math.js';
import {mapScopeStatus} from './map-identity-model.js';

const size=256;
const byteCount=size*size/4;
const coordinates=['x1','y1','x2','y2'];
const mapModes=['static','variant','missing','inactive'];
const validTile=value=>Number.isInteger(value)&&value>=0&&value<size;

export function verifySpawnTerrain(value,scope){
 const {ready,message}=mapScopeStatus(value,scope);
 if(!ready)throw Error(message);
 const good=mapModes.includes(value.availability)
  &&typeof value.mapName==='string'&&value.mapName.length>0&&value.mapName.length<=200
  &&Number.isInteger(value.mapNumber)&&Number.isInteger(value.mapDiscriminator)
  &&value.mapIsActive===(value.availability!=='inactive');
 if(!good)throw Error('El terreno no confirma los datos guardados del mapa.');
 if(!['static','variant'].includes(value.availability)){
  if(value.grid!==null)throw Error('OpenMU devolvió datos para un terreno no disponible.');
  return value;
 }
 if(typeof value.grid!=='string'||value.grid.length!==Math.ceil(byteCount/3)*4
  ||!/^[A-Za-z0-9+/]{21845}[AQgw]==$/.test(value.grid)
  ||atob(value.grid).length!==byteCount)throw Error('OpenMU devolvió un terreno de tamaño inválido.');
 return value;
}

export function spawnTerrainFlags(bytes,x,y){
 const tile=x*size+y;
 return bytes[tile>>2]>>>((tile&3)*2)&3;
}

export function spawnRectangle(first,second=first){
 return {x1:Math.min(first.x,second.x),y1:Math.min(first.y,second.y),x2:Math.max(first.x,second.x),y2:Math.max(first.y,second.y)};
}

const validRectangle=row=>row&&coordinates.every(key=>validTile(row[key]))&&row.x1<=row.x2&&row.y1<=row.y2;

export function spawnTerrainCoverage(bytes,rectangle){
 if(!bytes||!validRectangle(rectangle))return null;
 const total=(rectangle.x2-rectangle.x1+1)*(rectangle.y2-rectangle.y1+1);
 let walkable=0,safe=0;
 for(let x=rectangle.x1;x<=rectangle.x2;x++){
  for(let y=rectangle.y1;y<=rectangle.y2;y++){
   const flags=spawnTerrainFlags(bytes,x,y);
   if(flags&1){
    walkable++;
    if(flags&2)safe++;
   }
  }
 }
 return {total,walkable,safe};
}

export function spawnTerrainSelection(bytes,rectangle){
 return (spawnTerrainCoverage(bytes,rectangle)?.walkable??0)>0;
}

const labelRange=area=>area.x1===area.x2&&area.y1===area.y2?`X ${area.x1}, Y ${area.y1}`:`X ${area.x1}, Y ${area.y1} → X ${area.x2}, Y ${area.y2}`;

export function renderSpawnTerrainLauncher(language,blocked){
 const name=language==='en'?'Choose on map':'Elegir en el mapa';
 return `<button type="button" class="button ghost world-terrain-launch" data-world-spawn-terrain ${blocked?'disabled':''}>${name}</button>`;
}

export function openSpawnTerrain({document,api,scope,rows,initial,pointOnly=false,language,opener,onAdopt,title=null,adoptLabel=null}){
 const t=(es,en)=>language==='en'?en:es;
 const dialog=document.createElement('dialog');
 const heading='spawn-terrain-title';
 dialog.className='world-terrain-dialog';
 dialog.setAttribute('aria-labelledby',heading);
 dialog.innerHTML=`<header class="world-terrain-header"><div><h2 id="${heading}">${title??t('Elegir coordenadas','Choose coordinates')}</h2><p data-map-name></p></div><button type="button" class="button" data-close>${t('Cerrar','Close')}</button></header>
 <p class="world-terrain-status" role="status" data-status>${t('Leyendo el terreno guardado…','Loading saved terrain…')}</p>
 <div hidden data-picker>
  <div class="world-terrain-tools"><div class="world-terrain-modes" role="group" aria-label="${t('Tipo de selección','Selection mode')}"><button type="button" class="button" data-point aria-pressed="true">${t('Punto','Point')}</button>${pointOnly?'':`<button type="button" class="button" data-area aria-pressed="false">${t('Área','Area')}</button>`}</div><label>Zoom <select data-zoom><option value="1">1×</option><option value="2" selected>2×</option><option value="3">3×</option><option value="4">4×</option></select></label><div class="world-terrain-key"><span class="walkable">${t('Transitable','Walkable')}</span><span class="safe">${t('Zona segura','Safe zone')}</span><span class="blocked">${t('No transitable','Blocked')}</span><span class="saved">${t('Spawn guardado','Saved Spawn')}</span></div></div>
  <p class="world-terrain-help" id="spawn-terrain-instructions">${pointOnly?t('Haz clic en una casilla transitable. Con teclado usa flechas y Enter. Eje horizontal Y, vertical X.','Click a walkable tile. Use arrow keys and Enter with the keyboard. Y is horizontal and X is vertical.'):t('Para un punto, haz clic una vez. Para un área, elige dos esquinas. Con teclado usa flechas y Enter. Eje horizontal Y, vertical X.','Click once for a point. Choose two corners for an area. Use arrow keys and Enter with the keyboard. Y is horizontal and X is vertical.')}</p>
  <div class="world-terrain-viewport" data-viewport><div class="world-terrain-canvas" data-stage><canvas width="256" height="256" aria-hidden="true" data-base></canvas><canvas width="256" height="256" tabindex="0" data-overlay aria-label="${t('Mapa de coordenadas de OpenMU','OpenMU coordinate map')}" aria-describedby="spawn-terrain-instructions"></canvas></div></div>
  <div class="world-terrain-readout" aria-live="polite"><span data-cursor></span><strong data-selection></strong></div>
 </div>
 <footer class="world-terrain-footer"><button class="button primary" type="button" data-adopt disabled>${adoptLabel??t('Usar en el borrador','Use in draft')}</button></footer>`;
 const field=selector=>dialog.querySelector(selector);
 const status=field('[data-status]'),adopt=field('[data-adopt]'),picker=field('[data-picker]');
 const stage=field('[data-stage]'),viewport=field('[data-viewport]'),overlay=field('[data-overlay]');
 const saved=rows.filter(validRectangle);
 let closed=false,mode='point',bytes=null,canAdopt=false,corner=null;
 let selection=validRectangle(initial)&&(!pointOnly||initial.x1===initial.x2&&initial.y1===initial.y2)?initial:null;
 let coverage=null;
 let cursor=selection?{x:selection.x1,y:selection.y1}:{x:128,y:128};
 function selectArea(rectangle){
  selection=rectangle;
  coverage=spawnTerrainCoverage(bytes,rectangle);
 }
 const outline=(context,area,color)=>{
  context.strokeStyle=color;
  context.lineWidth=1;
  context.strokeRect(area.y1-.5,area.x1-.5,area.y2-area.y1+2,area.x2-area.x1+2);
 };
 function paint(){
  const context=overlay.getContext('2d');
  context.clearRect(0,0,size,size);
  for(const row of saved)outline(context,row,'#e49b44');
  if(selection)outline(context,selection,'#c4b5fd');
  context.strokeStyle='#ffffff';
  context.lineWidth=.75;
  context.strokeRect(cursor.y-1,cursor.x-1,3,3);
  const flag=spawnTerrainFlags(bytes,cursor.x,cursor.y);
  field('[data-cursor]').textContent=`X ${cursor.x}, Y ${cursor.y} · ${flag&1?(flag&2?t('Zona segura','Safe zone'):t('Transitable','Walkable')):t('No transitable','Blocked')}`;
  let selectionText=corner?t('Elige la segunda esquina.','Choose the second corner.'):t('Elige una ubicación','Choose a location');
  if(coverage){
   const {walkable,total,safe}=coverage;
   selectionText=labelRange(selection);
   if(total>1){
    selectionText+=' · '+t(`${walkable} de ${total} casillas transitables (${safe} en zona segura)`,`${walkable} of ${total} tiles walkable (${safe} in a safe zone)`);
   }else if(!walkable){
    selectionText+=' · '+t('Sin celdas transitables','No walkable tiles');
   }
  }
  field('[data-selection]').textContent=selectionText;
  adopt.disabled=!coverage?.walkable||!canAdopt||!!corner;
 }
 function center(){
  const zoom=Number(field('[data-zoom]').value);
  stage.style.setProperty('--spawn-terrain-zoom',String(zoom));
  viewport.scrollTo({left:(cursor.y+.5)*zoom-viewport.clientWidth/2,top:(cursor.x+.5)*zoom-viewport.clientHeight/2});
 }
 function choose(point){
  if(!canAdopt)return;
  cursor=point;
  if(mode==='point')selectArea(spawnRectangle(cursor));
  else if(!corner){corner=cursor;selectArea(null);}
  else{selectArea(spawnRectangle(corner,cursor));corner=null;}
  paint();
 }
 function close(){
  if(closed)return;
  closed=true;
  if(dialog.open)dialog.close();
  dialog.remove();
  if(opener?.isConnected)opener.focus({preventScroll:true});
 }
 field('[data-close]').addEventListener('click',close);
 dialog.addEventListener('close',close);
 overlay.addEventListener('click',e=>choose(tileAt(e.clientX,e.clientY,overlay.getBoundingClientRect())));
 overlay.addEventListener('keydown',event=>{
  if(!bytes)return;
  const delta={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[event.key];
  if(delta){
   event.preventDefault();
   const position=value=>Math.min(size-1,Math.max(0,value));
   cursor={x:position(cursor.x+delta[0]),y:position(cursor.y+delta[1])};
   center();paint();
  }
  if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(cursor);}
 });
 field('[data-zoom]').addEventListener('change',center);
 for(const name of ['point','area']){
  field('[data-'+name+']')?.addEventListener('click',()=>{
   if(mode===name)return;
   mode=name;corner=null;selectArea(null);
   field('[data-point]').setAttribute('aria-pressed',String(mode==='point'));
   field('[data-area]')?.setAttribute('aria-pressed',String(mode==='area'));
   paint();
  });
 }
 adopt.addEventListener('click',()=>{
  if(closed||adopt.disabled||!canAdopt||!spawnTerrainSelection(bytes,selection))return;
  const area={...selection};
  close();
  onAdopt(area);
 });
 document.body.append(dialog);
 dialog.showModal();
 const ready=(async()=>{
  try{
   const query=new URLSearchParams({configurationId:scope.configurationId,mapDefinitionId:scope.mapDefinitionId});
   const terrain=verifySpawnTerrain(await api('world/spawns/terrain?'+query),scope);
   if(closed)return;
   field('[data-map-name]').textContent=terrain.mapName+(terrain.mapDiscriminator>0?' · '+t('variante','variant')+' '+terrain.mapDiscriminator:'');
   if(terrain.grid===null){
    status.textContent=terrain.availability==='inactive'?t('Este mapa está inactivo.','This map is inactive.'):t('OpenMU no tiene un terreno completo guardado para este mapa.','OpenMU has no complete saved terrain for this map.');
    return;
   }
   const data=atob(terrain.grid);
   bytes=Uint8Array.from(data,value=>value.charCodeAt(0));
   selectArea(selection);
   const context=field('[data-base]').getContext('2d'),image=context.createImageData(size,size);
   let position=0;
   const palette=[[37,48,53],[116,148,131],[37,48,53],[82,182,179]];
   for(let x=0;x<size;x++){
    for(let y=0;y<size;y++){
     const color=palette[spawnTerrainFlags(bytes,x,y)];
     image.data[position++]=color[0];image.data[position++]=color[1];image.data[position++]=color[2];image.data[position++]=255;
    }
   }
   context.putImageData(image,0,0);
   canAdopt=terrain.availability==='static';
   status.textContent=canAdopt?(saved.length?t('Terreno guardado. Los Spawns marcados corresponden a esta página.','Saved terrain. Markers cover this page’s Spawns.'):t('Terreno guardado.','Saved terrain.'))
    :t('Vista del terreno base. Este mapa usa variantes de evento que pueden cambiar su terreno.','Base terrain preview. Event variants can change this map’s terrain.');
   field('[data-point]').disabled=!canAdopt;
   if(field('[data-area]'))field('[data-area]').disabled=!canAdopt;
   picker.hidden=false;
   center();paint();
  }catch{
   if(!closed)status.textContent=t('No se pudo comprobar el terreno seleccionado. Cierra la vista y actualiza el mapa.','Unable to verify the selected terrain. Close this view and refresh the map.');
  }
 })();
 return {dialog,close,ready};
}
