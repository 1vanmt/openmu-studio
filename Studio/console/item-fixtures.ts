// Small offline character snapshot shared by the Item model tests. Not a game fixture: only the storage geometry is real.
const id=(n:number)=>'aaaaaaaa-0000-0000-0000-'+String(n).padStart(12,'0');
export const ids={account:id(1),character:id(2),configuration:id(3),box:id(4),inventory:id(5),vault:id(6),sword:id(7)};
export const identity={accountName:'qaacc',accountId:ids.account,characterName:'qaDk',characterId:ids.character};
export function snapshot(overrides:any={}){
 return {
  identity:{...identity},character:{id:ids.character,name:'qaDk'},online:false,accountOnline:false,
  inventory:[],inventoryTotal:0,vault:[],vaultTotal:0,
  storageIdentity:{inventoryId:ids.inventory,vaultId:ids.vault},
  storageRules:{equipmentSlots:12,rowSize:8,inventoryStart:12,inventoryEnd:76,vaultEnd:120,inventorySegments:[{start:12,end:76}],vaultSegments:[{start:0,end:120}]},
  ...overrides};
}
export const kundun=(overrides:any={})=>({id:ids.box,name:'Box of Kundun',group:14,number:11,width:1,height:1,maxLevel:12,...overrides});
