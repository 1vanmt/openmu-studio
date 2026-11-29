import {expect,test} from 'bun:test';
import {readWorld} from './world-management';
import {spawnRectangle,spawnTerrainCoverage,spawnTerrainFlags,spawnTerrainSelection,verifySpawnTerrain} from './public/studio/world-spawn-terrain.js';

const configurationId='00000000-0000-4000-8000-000000000001';
const mapDefinitionId='00000000-0000-4000-8000-000000000101';
const scope={configurationId,mapDefinitionId,catalogFingerprint:'a'.repeat(64)};
function terrain(){
 const pixels=new Uint8Array(16384);
 const x=9,y=3,tile=x*256+y;
 pixels[tile>>2]=3<<((tile&3)*2);
 pixels[16383]=1<<6;
 return {pixels,value:{...scope,identitySchemaVersion:1,identityResolution:'guid',mapName:'Lorencia',mapNumber:0,mapDiscriminator:0,mapIsActive:true,availability:'static',grid:Buffer.from(pixels).toString('base64')}};
}

test('the saved terrain grid preserves MU axes, Safezone, ordered rectangles and tile 255',()=>{
 const {pixels,value}=terrain();
 expect(verifySpawnTerrain(value,scope)).toBe(value);
 expect(spawnTerrainFlags(pixels,9,3)).toBe(3);
 expect(spawnTerrainFlags(pixels,3,9)).toBe(0);
 expect(spawnTerrainFlags(pixels,255,255)).toBe(1);
 const rect=spawnRectangle({x:10,y:5},{x:8,y:2});
 expect(rect).toEqual({x1:8,y1:2,x2:10,y2:5});
 expect(spawnTerrainSelection(pixels,rect)).toBe(true);
 expect(spawnTerrainSelection(pixels,spawnRectangle({x:3,y:9}))).toBe(false);
 expect(spawnTerrainSelection(pixels,spawnRectangle({x:256,y:255}))).toBe(false);
 expect(spawnTerrainSelection(pixels,spawnRectangle({x:255,y:255}))).toBe(true);
});

test('area coverage counts safe tiles among walkable tiles and preserves the adoption threshold',()=>{
 const pixels=new Uint8Array(16384);
 pixels[16383]=0b11100100; // X 255, Y 252–255: blocked, walkable, blocked, safe and walkable.
 const mixed={x1:254,y1:252,x2:255,y2:255};
 expect(spawnTerrainCoverage(pixels,mixed)).toEqual({total:8,walkable:2,safe:1});
 expect(spawnTerrainSelection(pixels,mixed)).toBe(true);

 const onlyBlocked=spawnRectangle({x:255,y:254});
 expect(spawnTerrainCoverage(pixels,onlyBlocked)).toEqual({total:1,walkable:0,safe:0});
 expect(spawnTerrainSelection(pixels,onlyBlocked)).toBe(false);
 expect(spawnTerrainCoverage(pixels,spawnRectangle({x:255,y:255}))).toEqual({total:1,walkable:1,safe:1});

 pixels.fill(0b01010101);
 expect(spawnTerrainCoverage(pixels,spawnRectangle({x:255,y:255},{x:0,y:0}))).toEqual({total:65536,walkable:65536,safe:0});
 expect(spawnTerrainCoverage(pixels,{...mixed,x2:253})).toBeNull();
 expect(spawnTerrainCoverage(pixels,{...mixed,y2:256})).toBeNull();
 expect(spawnTerrainCoverage(null,mixed)).toBeNull();
});

test('wrong same-number variants, changed catalog fingerprints and malformed grids fail closed',()=>{
 const {value}=terrain();
 expect(()=>verifySpawnTerrain({...value,mapDefinitionId:'00000000-0000-4000-8000-000000000102'},scope)).toThrow();
 expect(()=>verifySpawnTerrain({...value,catalogFingerprint:'b'.repeat(64)},scope)).toThrow();
 expect(()=>verifySpawnTerrain({...value,grid:value.grid.slice(4)},scope)).toThrow();
 expect(()=>verifySpawnTerrain({...value,grid:value.grid.slice(0,-3)+'B=='},scope)).toThrow();
 expect(()=>verifySpawnTerrain({...value,availability:'inactive'},scope)).toThrow();
 expect(()=>verifySpawnTerrain({...value,availability:'missing'},scope)).toThrow();
 expect(verifySpawnTerrain({...value,availability:'missing',grid:null},scope).grid).toBeNull();
 expect(verifySpawnTerrain({...value,availability:'variant'},scope).availability).toBe('variant');
});

test('bridge queries only the fixed terrain read for the canonical configuration and map',async()=>{
 const query=new URLSearchParams({configurationId,mapDefinitionId});
 const {value}=terrain();
 let invocations=0;
 const service=async(tool:string,args:Record<string,unknown>)=>{
  invocations++;
  expect(tool).toBe('spawn_terrain');
  expect(args).toEqual({configurationId,mapDefinitionId});
  return value;
 };
 expect((await readWorld('spawns/terrain',query,service)).grid).toBe(value.grid);
 query.set('mapNumber','0');
 await expect(readWorld('spawns/terrain',query,service)).rejects.toThrow();
 query.delete('mapNumber');
 query.append('mapDefinitionId',mapDefinitionId);
 await expect(readWorld('spawns/terrain',query,service)).rejects.toThrow();
 expect(invocations).toBe(1);
});
