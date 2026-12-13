import {expect,test} from 'bun:test';
import {prepareSockets} from './equipment-sockets';
import {identity,ids,snapshot} from './item-fixtures';

const fingerprint='c'.repeat(64);
const item=()=>({id:ids.sword,definitionId:ids.box,name:'Kris||Kris',level:9,itemSlot:12,width:1,height:3,options:[],optionLinkIdentities:[],
 advancedOptions:{socketCount:0,socketOptions:[],socketBonusOptions:[]},
 editCapabilities:{socketDetails:{version:1,catalogFingerprint:fingerprint,binding:{identity:{...identity},itemId:ids.sword,definitionId:ids.box,storage:'inventory',itemLevel:9}}}});
const state=(over:any={})=>snapshot({inventory:[item()],inventoryTotal:1,...over});
const payload=(over:any={})=>({bonusMode:'preserve',catalogFingerprint:fingerprint,itemId:ids.sword,slots:[],socketCount:0,storage:'inventory',...over});
const body=(p:any={},over:any={})=>({action:'equipmentSockets',characterName:'qaDk',payload:payload(p),...over});

test('Sockets requests are closed: exact action, character and payload fields',()=>{
 expect(()=>prepareSockets(body({},{extra:1}),state())).toThrow('no corresponde');
 expect(()=>prepareSockets(body({},{action:'equipmentHarmony'}),state())).toThrow('no corresponde');
 expect(()=>prepareSockets(body({},{characterName:'qaOther'}),state())).toThrow('no corresponde');
 expect(()=>prepareSockets({action:'equipmentSockets',characterName:'qaDk',payload:{itemId:ids.sword,storage:'inventory'}},state())).toThrow('exactamente');
 expect(()=>prepareSockets({action:'equipmentSockets',characterName:'qaDk',payload:payload({extra:true})},state())).toThrow('exactamente');
 expect(()=>prepareSockets(null,state())).toThrow();
});

test('Sockets refuse another origin, a stale catalog or a character in the game',()=>{
 expect(()=>prepareSockets(body({storage:'vault'}),state())).toThrow('origen');
 expect(()=>prepareSockets(body({itemId:ids.box}),state())).toThrow('origen');
 expect(()=>prepareSockets(body({catalogFingerprint:'d'.repeat(64)}),state())).toThrow('catálogo Sockets cambió');
 expect(()=>prepareSockets(body(),state({inventoryTotal:5}))).toThrow();
});

test('an Item whose Socket links do not match its saved Options cannot be edited',()=>{
 const broken=item();
 broken.advancedOptions.socketOptions=[{id:'x',optionId:'y',level:1,index:0}] as any;
 expect(()=>prepareSockets(body(),state({inventory:[broken]}))).toThrow();
});
