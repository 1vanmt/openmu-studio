import {expect,test} from 'bun:test';
import {defenseCounts,npcStatus,ownerLine,siegeNpcName} from './public/studio/castle-siege-model.js';

test('siege NPCs show their OpenMU name, or the number when unknown',()=>{
 expect(siegeNpcName(216)).toBe('Crown');
 expect(siegeNpcName(277)).toBe('Castle Gate');
 expect(siegeNpcName(283)).toBe('Guardian Statue');
 expect(siegeNpcName(9999)).toBe('NPC #9999');
 expect(siegeNpcName('constructor' as any)).toBe('NPC #constructor');
});

test('an NPC without life is not reported as destroyed',()=>{
 expect(npcStatus({maximumHealth:0,currentHealth:0,isAlive:false})).toEqual({hasLife:false,state:'noLife'});
 expect(npcStatus({maximumHealth:100,currentHealth:0,isAlive:false}).state).toBe('destroyed');
 expect(npcStatus({maximumHealth:100,currentHealth:60,isAlive:true}).state).toBe('standing');
 expect(npcStatus(undefined).hasLife).toBe(false);
});

test('the defense count ignores NPCs that cannot be destroyed',()=>{
 const npcs=[{maximumHealth:0,isAlive:false},{maximumHealth:0,isAlive:false},{maximumHealth:10,isAlive:true},{maximumHealth:10,isAlive:false}];
 expect(defenseCounts(npcs)).toEqual({standing:1,total:2});
 expect(defenseCounts(null)).toEqual({standing:0,total:0});
});

test('the owner is a Guild, nobody, or a Guild that no longer exists',()=>{
 expect(ownerLine({isOccupied:true,ownerGuildName:'Dragons'})).toEqual({kind:'guild',name:'Dragons'});
 expect(ownerLine({isOccupied:false,ownerGuildName:''})).toEqual({kind:'none'});
 expect(ownerLine({isOccupied:true,ownerGuildName:''})).toEqual({kind:'deleted'});
 expect(ownerLine({isOccupied:true,ownerGuildName:null})).toEqual({kind:'deleted'});
 expect(ownerLine(null)).toEqual({kind:'none'});
});
