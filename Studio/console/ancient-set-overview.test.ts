import {expect,test} from 'bun:test';
import {ancientSetCoverage,ancientSetOverviewMarkup,storedAncientGroups} from './public/studio/ancient-set-overview.js';

const id=(number:number)=>`00000000-0000-0000-0000-${String(number).padStart(12,'0')}`;
const groupId=id(1), otherGroupId=id(2);
const member=(number:number,name:string,equipmentSlots:number[])=>({linkId:id(100+number),definitionId:id(200+number),name,discriminator:1,equipmentSlots});
const members=[member(1,'Dragon Armor',[3]),member(2,'Dragon Pants',[4]),member(3,'Dragon Gloves',[5]),member(4,'Dragon Boots',[6]),member(5,'Ring of Ice',[10,11]),member(6,'Pendant',[9]),member(7,'Dragon Helm',[2])];
const group={id:groupId,name:'<Hyon>',setLevel:9,memberCount:members.length,complete:true,members};
const alternate={...members[0],linkId:id(201),discriminator:2};
const secondary={id:otherGroupId,name:'Vicious',setLevel:0,memberCount:1,complete:true,members:[alternate]};
const copy=(part:typeof members[number],number:number,itemSlot:number,level=9,durability=11)=>({
 id:id(300+number),definitionId:part.definitionId,itemSlot,width:1,height:1,level,durability,
 advancedOptions:{ancientSets:[{setId:groupId,linkId:part.linkId,discriminator:part.discriminator}]},
});

function fixture(){
 const wrongVariant=copy(members[6],6,2);
 wrongVariant.advancedOptions.ancientSets=[{setId:otherGroupId,linkId:id(801),discriminator:2}];
 const otherArmor=copy(alternate,8,13);
 otherArmor.advancedOptions.ancientSets[0].setId=otherGroupId;
 const baseOnly=copy(members[6],9,14);
 baseOnly.advancedOptions.ancientSets=[];
 const inventory=[copy(members[0],1,3),copy(members[1],2,4,8),copy(members[2],3,5,9,0),copy(members[3],4,8),copy(members[4],5,12),copy(members[5],7,204),wrongVariant,otherArmor,baseOnly];
 const vault=[copy(members[4],10,10,12),copy(members[0],11,11,15)];
 return {
  character:{name:'QAAncient',id:id(900)},identity:{characterName:'QAAncient',characterId:id(900),accountName:'qa',accountId:id(901)},
  ancientSetCatalog:structuredClone({total:2,groups:[group,secondary]}),online:true,accountOnline:true,
  inventory,inventoryTotal:inventory.length,vault,vaultTotal:vault.length,
  storageRules:{equipmentSlots:12,rowSize:8,inventoryStart:12,inventoryEnd:76,vaultEnd:120,inventorySegments:[{start:12,end:76}],vaultSegments:[{start:0,end:120}],storeSegment:{start:204,end:236}},
 };
}

test('compares exact Ancient membership and uses each definition once across copies and storages',()=>{
 const data=fixture();
 const coverage=ancientSetCoverage(data,groupId)!;
 expect(coverage.complete).toBe(true);
 expect(coverage.pieces.map(piece=>piece.status)).toEqual(['equipped','underLevel','broken','wrongSlot','inventory','store','missing']);
 expect(coverage.pieces[0].matches.map(match=>match.status)).toEqual(['equipped','vault']);
 expect(coverage.pieces[4].matches.map(match=>match.status)).toEqual(['inventory','vault']);
 expect(ancientSetCoverage(data,otherGroupId)!.pieces.map(piece=>piece.status)).toEqual(['inventory']);
 expect(storedAncientGroups(data,data.inventory[0]).map(set=>set.id)).toEqual([groupId]);
 expect(storedAncientGroups(data,data.inventory[7]).map(set=>set.id)).toEqual([otherGroupId]);
 expect(storedAncientGroups(data,data.inventory[8])).toEqual([]);
});

test('partial storage and malformed memberships never become missing pieces',()=>{
 const data=fixture();
 data.inventory[6].advancedOptions.ancientSets=[{setId:otherGroupId,linkId:members[6].linkId,discriminator:1}];
 const coverage=ancientSetCoverage(data,groupId)!;
 expect(coverage.complete).toBe(false);
 expect(coverage.pieces[6].status).toBe('unknown');
 expect(ancientSetCoverage({...data,inventoryTotal:45},groupId)!.pieces.map(piece=>piece.status)).toEqual(Array(7).fill('unknown'));
 const duplicated=fixture();
 duplicated.vault[1].id=duplicated.inventory[0].id;
 expect(ancientSetCoverage(duplicated,groupId)!.complete).toBe(false);
 expect(ancientSetCoverage(duplicated,groupId)!.pieces.every(piece=>piece.status==='unknown')).toBe(true);
});

test('caps and malformed definitions remain visible, with an accessible selector and safe end-user copy',()=>{
 const data=fixture();
 data.ancientSetCatalog.total=101;
 data.ancientSetCatalog.groups[0].memberCount=8;
 const english=ancientSetOverviewMarkup(data,groupId,'en');
 expect(english).toContain('Partial catalog · 2 / 101 sets');
 expect(english).toContain('Partial coverage');
 expect(english).toContain('1 / 8');
 expect(english).toContain('&lt;Hyon&gt;');
 expect(english).not.toContain('<Hyon>');
 expect(english).toContain('Vault +15');
 expect(ancientSetOverviewMarkup(data,otherGroupId,'es')).toContain('faltantes confirmadas');
 expect(ancientSetOverviewMarkup({...data,ancientSetCatalog:undefined},groupId,'es')).toContain('no está disponible');
});
