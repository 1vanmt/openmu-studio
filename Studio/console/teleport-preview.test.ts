import {expect,test} from 'bun:test';
import {previewFields} from './public/studio/model.js';
import {moveDestinations} from './public/studio/move-character.js';

const data={identity:{accountName:'qaacc',accountId:'a1',characterName:'qaChar',characterId:'c1'},character:{name:'qaChar',id:'c1'},online:false,accountOnline:false};
const body={action:'teleport',characterName:'qaChar',mapNumber:0,x:134,y:134};
const result=(want:any=body)=>({id:'a'.repeat(48),title:'Mover',before:{id:'c1',x:141,y:123},after:{id:'c1',x:141,y:123,requestedValues:{mapNumber:want.mapNumber,x:want.x,y:want.y}}});

test('rescue preview shows the current position and destination',()=>{
 const fields=previewFields(result(),body,data,'es');
 expect(fields['Personaje']).toBe('qaChar');
 expect(fields['Posición actual']).toBe('(141, 123)');
 expect(fields['Destino']).toBe('Lorencia (134, 134)');
});
test('rescue preview refuses a different destination or character',()=>{
 expect(()=>previewFields(result({...body,x:140}),body,data,'es')).toThrow();
 const other=result();other.after.id='c2';
 expect(()=>previewFields(other,body,data,'es')).toThrow();
});
test('move preview names the chosen map',()=>{
 const move={...body,mapNumber:3,x:102,y:40};
 expect(previewFields(result(move),move,data,'es',{mapNames:{0:'Lorencia',3:'Noria'}})['Destino']).toBe('Noria (102, 40)');
 expect(previewFields(result(move),move,data,'en')['Destination']).toBe('Map 3 (102, 40)');
});
test('move destinations skip maps whose number is shared by variants',()=>{
 const id=(n:number)=>'aaaaaaaa-0000-0000-0000-'+String(n).padStart(12,'0');
 const maps=[{id:id(3),name:'Noria',number:3},{id:id(0),name:'Lorencia',number:0},{id:id(9),name:'Event',number:9},{id:id(10),name:'Event 2',number:9},{id:'bad',name:'X',number:4}];
 expect(moveDestinations(maps).map(m=>m.name)).toEqual(['Lorencia','Noria']);
});
test('move destinations drop event maps and maps whose safe zone is another map',()=>{
 const id=(n:number)=>'aaaaaaaa-0000-0000-0000-'+String(n).padStart(12,'0');
 const maps=[{id:id(0),name:'Lorencia',number:0,home:true,event:false},{id:id(11),name:'Blood Castle 1',number:11,home:false,event:false},{id:id(24),name:'Kalima 1',number:24,home:true,event:true},{id:id(3),name:'Noria',number:3,home:true,event:false}];
 expect(moveDestinations(maps).map(m=>m.name)).toEqual(['Lorencia','Noria']);
});
test('an online character can be moved to event and non-home maps; offline still filters them',()=>{
 const id=(n:number)=>'aaaaaaaa-0000-0000-0000-'+String(n).padStart(12,'0');
 const maps=[{id:id(0),name:'Lorencia',number:0,home:true,event:false},{id:id(11),name:'Blood Castle 1',number:11,home:false,event:false},{id:id(24),name:'Kalima 1',number:24,home:true,event:true},{id:id(3),name:'Noria',number:3,home:null,event:false}];
 expect(moveDestinations(maps,true).map(m=>m.name)).toEqual(['Lorencia','Blood Castle 1','Noria','Kalima 1'].sort((a,b)=>maps.find(m=>m.name===a)!.number-maps.find(m=>m.name===b)!.number));
 expect(moveDestinations(maps,false).map(m=>m.name)).toEqual(['Lorencia']);
});
