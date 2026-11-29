import {mapGuid} from './map-identity-model.js';
import {pointAt} from '../map-math.js';

export const lorenciaMapId='00000300-0000-0000-0000-000000000000';

export function isLorencia(id){
 return typeof id==='string'&&id.toLowerCase()===lorenciaMapId;
}

export function merchantMapPoints(rows,mapId){
 if(!isLorencia(mapId))return [];
 return rows.flatMap(row=>{
  if(!mapGuid(row.id))return [];
  const locations=(row.locations?.items??[]).filter(location=>
   isLorencia(location.mapDefinitionId)&&[location.x1,location.y1].every(value=>Number.isInteger(value)&&value>=0&&value<=255));
  const unique=new Map(locations.map(location=>[location.x1+':'+location.y1,location]));
  return [...unique.values()].map(location=>({row,x:location.x1,y:location.y1}));
 });
}

export function positionMerchantMap(root){
 for(const marker of root.querySelectorAll('.studio-atlas-marker')){
  const point=pointAt(Number(marker.dataset.mapX),Number(marker.dataset.mapY),100);
  marker.style.top=point.top+'%';
  marker.style.left=point.left+'%';
 }
}

export function highlightMerchantMap(root,target){
 const directory=root.querySelector('.studio-atlas-directory');
 if(!directory)return;
 const merchant=target?.closest?.('[data-shop-action="merchant"]');
 const selected=merchant&&directory.contains(merchant)?merchant.dataset.id:null;
 for(const row of directory.querySelectorAll('[data-shop-action="merchant"]')){
  row.toggleAttribute('data-atlas-active',!!selected&&row.dataset.id===selected);
 }
}
