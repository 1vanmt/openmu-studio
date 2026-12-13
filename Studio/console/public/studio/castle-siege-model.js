// Castle Siege readings in plain words: NPC names (OpenMU's default definitions) and the owner line.
const NAMES={
 215:['Shield','Shield'],216:['Crown','Crown'],217:['Crown Switch 1','Crown Switch 1'],218:['Crown Switch 2','Crown Switch 2'],219:['Castle Gate Switch','Castle Gate Switch'],
 220:['Guard','Guard'],221:['Slingshot Attack','Slingshot Attack'],222:['Slingshot Defense','Slingshot Defense'],223:['Senior','Senior'],224:['Guardsman','Guardsman'],
 277:['Castle Gate','Castle Gate'],278:['Life Stone','Life Stone'],283:['Guardian Statue','Guardian Statue'],285:['Guardian','Guardian'],
 286:['Battle Guard 1','Battle Guard 1'],287:['Battle Guard 2','Battle Guard 2'],288:['Canon Tower','Canon Tower'],
};
/** The default OpenMU name of a siege NPC, or its number when the definition is not one of the defaults. */
export function siegeNpcName(number){return Object.hasOwn(NAMES,number)?NAMES[number][0]:'NPC #'+number;}

/** What each NPC row shows. An NPC without life (Crown, switches) is not "destroyed"; it cannot be. */
export function npcStatus(npc){
 const hasLife=Number.isFinite(npc?.maximumHealth)&&npc.maximumHealth>0;
 return {hasLife,state:!hasLife?'noLife':npc.isAlive?'standing':'destroyed'};
}
/** Standing and total for NPCs that have life. */
export function defenseCounts(npcs){
 const rows=(Array.isArray(npcs)?npcs:[]).filter(npc=>npcStatus(npc).hasLife);
 return {standing:rows.filter(npc=>npc.isAlive).length,total:rows.length};
}
/** The owner tile: a Guild name, "no owner", or an owner whose Guild was deleted. */
export function ownerLine(snapshot){
 if(!snapshot?.isOccupied)return {kind:'none'};
 const name=typeof snapshot.ownerGuildName==='string'?snapshot.ownerGuildName.trim():'';
 return name?{kind:'guild',name}:{kind:'deleted'};
}
