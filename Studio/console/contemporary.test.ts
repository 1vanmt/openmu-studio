import {describe,expect,test} from 'bun:test';
import {isLorencia,lorenciaMapId,merchantMapPoints,positionMerchantMap} from './public/studio/contemporary.js';
import {renderShops} from './public/studio/shop-panel.js';
import {state} from './shop-test-fixtures';

const npc='00000600-00fb-0000-0000-000000000000';
const otherMap='00000300-0000-0001-0000-000000000000';
const point=(mapDefinitionId:string,x1=116,y1=141)=>({mapDefinitionId,x1,y1});
const merchant=(items:ReturnType<typeof point>[])=>({id:npc,locations:{items}});

describe('Lorencia merchant atlas',()=>{
 test('uses the exact canonical map identity',()=>{
  expect(isLorencia(lorenciaMapId)).toBe(true);
  expect(isLorencia(otherMap)).toBe(false);
  expect(merchantMapPoints([merchant([point(lorenciaMapId)])],otherMap)).toEqual([]);
 });

 test('shows only valid locations on the chosen map and deduplicates repeated positions',()=>{
  const row=merchant([point(lorenciaMapId),point(lorenciaMapId),point(otherMap),
   point(lorenciaMapId,-1,141),point(lorenciaMapId,116,256),point(lorenciaMapId,120,142)]);
  expect(merchantMapPoints([row],lorenciaMapId)).toEqual([{row,x:116,y:141},{row,x:120,y:142}]);
 });

 test('renders a merchant at its MU coordinates on the standalone grid',()=>{
  const shop=state();
  const location={...point(lorenciaMapId,64,192),spawnId:npc,direction:1};
  shop.layout=null;
  shop.mapScope='map';
  shop.mapDefinitionId=lorenciaMapId;
  shop.directory={items:[{...merchant([location]),name:'Vendor',number:1,itemCount:0}],total:1};
  const atlas=renderShops(shop).match(/<section class="studio-atlas"[\s\S]*?<\/section>/)?.[0];
  expect(atlas).toContain('class="studio-atlas-grid"');
  expect(atlas).toContain('data-map-x="64" data-map-y="192"');
  expect(atlas).toContain('Editar tienda de Vendor · X 64, Y 192');
  expect(atlas).not.toMatch(/<img\b/);

  const marker={dataset:{mapX:'64',mapY:'192'},style:{}};
  positionMerchantMap({querySelectorAll:()=>[marker]});
  expect(marker.style).toEqual({top:'25%',left:'75%'});
 });
});
