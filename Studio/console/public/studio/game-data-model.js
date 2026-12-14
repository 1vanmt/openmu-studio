// Shared contract of the reviewed game data editors: Monsters, game rules, Warps, Gates, Drop groups and Item drop Levels.
// Used by the browser page and by the Studio server, which validates every request again before OpenMU sees it.

const guidPattern=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const fingerprintPattern=/^[a-f0-9]{64}$/i;
export const gameDataGuid=value=>typeof value==='string'&&guidPattern.test(value)&&!/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(value);
const plain=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const stable=value=>JSON.stringify(value,(_,v)=>plain(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);

/** Studio action → OpenMU game data kind. */
export const gameDataKinds=Object.freeze({
 worldMonster:'monster',worldGameRules:'rules',worldWarpEntry:'warp',worldEnterGate:'enter-gate',worldExitGate:'exit-gate',
 worldDropGroupRemoval:'drop-group',worldItemDropLevel:'item-drop-level',
});
export const gameDataAction=action=>typeof action==='string'&&Object.hasOwn(gameDataKinds,action);
export const gameDataTitles=Object.freeze({
 worldMonster:['Monster','Monster'],worldGameRules:['Reglas del juego','Game rules'],worldWarpEntry:['Warp','Warp'],
 worldEnterGate:['Destino de la Gate','Gate target'],worldExitGate:['Salida de la Gate','Gate exit'],
 worldDropGroupRemoval:['Grupo de Drop','Drop group'],worldItemDropLevel:['Rango de Level de Drop del Item','Item drop Level range'],
});

/** Bounds of the Monster stats. Level stays within byte Levels; attributes are stored with single precision. */
export const monsterStatFields=Object.freeze([
 ['level',0,255,['Level','Level']],['maximumHealth',1,2000000000,['HP máximo','Maximum HP']],
 ['minimumDamage',0,2000000000,['Daño mínimo','Minimum damage']],['maximumDamage',0,2000000000,['Daño máximo','Maximum damage']],
 ['defense',0,2000000000,['Defensa','Defense']],['attackRate',0,2000000000,['Attack rate','Attack rate']],['defenseRate',0,2000000000,['Defense rate','Defense rate']],
 ['iceResistance',0,255,['Resistencia al hielo','Ice resistance']],['poisonResistance',0,255,['Resistencia al veneno','Poison resistance']],
 ['lightningResistance',0,255,['Resistencia al rayo','Lightning resistance']],['fireResistance',0,255,['Resistencia al fuego','Fire resistance']],
 ['earthResistance',0,255,['Resistencia a la tierra','Earth resistance']],['windResistance',0,255,['Resistencia al viento','Wind resistance']],
 ['waterResistance',0,255,['Resistencia al agua','Water resistance']],
]);
export const monsterFields=Object.freeze([
 ['moveRange',0,255,['Rango de movimiento','Move range']],['attackRange',0,255,['Rango de ataque','Attack range']],['viewRange',0,255,['Rango de visión','View range']],
 ['moveDelayMilliseconds',400,60000,['Pausa al moverse (ms)','Move delay (ms)']],['attackDelayMilliseconds',1000,60000,['Pausa entre ataques (ms)','Attack delay (ms)']],
 ['maximumItemDrops',0,255,['Items máximos por muerte','Maximum Items per kill']],
]);
/** Delays drive the Monster timers: 0 freezes the AI and a few ms flood the CPU. Null keeps the saved value, which may predate the bounds. */
export const keptMonsterFields=Object.freeze(['moveDelayMilliseconds','attackDelayMilliseconds']);
/** Rules sent as null when unchanged: OpenMU keeps the saved value, which may be above today's bound (an older infoRange). */
export const keptRuleFields=Object.freeze(['infoRange']);
/** Game rule fields: [key, kind, minimum, maximum, label]. Maximum null means the saved maximum Level. */
export const gameRuleFields=Object.freeze([
 ['maximumLevel','integer',1,32767,['Level máximo','Maximum Level'],'progression'],
 ['maximumMasterLevel','integer',0,32767,['Master Level máximo','Maximum Master Level'],'progression'],
 ['minimumMonsterLevelForMasterExperience','integer',0,255,['Level mínimo del Monster para Master EXP','Minimum Monster Level for Master EXP'],'progression'],
 ['preventExperienceOverflow','boolean',0,1,['Limita la EXP sobrante al subir de Level','Cap leftover EXP on Level up'],'progression'],
 ['maximumCharactersPerAccount','integer',1,5,['Personajes por cuenta','Characters per account'],'accounts'],
 ['maximumPartySize','integer',1,5,['Jugadores por Party (requiere reinicio)','Players per Party (needs a restart)'],'accounts'],
 ['maximumLetters','integer',0,10000,['Cartas guardadas','Stored letters'],'accounts'],
 ['letterSendPrice','integer',0,2147483647,['Precio por carta (Zen)','Price per letter (Zen)'],'accounts'],
 ['infoRange','integer',1,20,['Distancia de visión de jugadores (también tolerancia de las Gates)','Player view distance (also the Gate tolerance)'],'accounts'],
 ['recoveryIntervalMilliseconds','integer',100,3600000,['Intervalo de recuperación (ms)','Recovery interval (ms)'],'accounts'],
 ['maximumInventoryMoney','integer',0,2147483647,['Zen máximo en Inventory','Maximum Zen in Inventory'],'money'],
 ['maximumVaultMoney','integer',0,2147483647,['Zen máximo en Vault','Maximum Zen in Vault'],'money'],
 ['clampMoneyOnPickup','boolean',0,1,['Recorta el Zen recogido al máximo','Clamp picked up Zen to the maximum'],'money'],
 ['shouldDropMoney','boolean',0,1,['Los Monsters sueltan Zen','Monsters drop Zen'],'money'],
 ['itemDropSeconds','integer',1,86400,['Segundos del Item en el suelo','Seconds an Item stays on the ground'],'drops'],
 ['maximumItemOptionLevelDrop','integer',1,4,['Option máxima en Drops (1 = +4 … 4 = +16)','Maximum dropped Option (1 = +4 … 4 = +16)'],'drops'],
 ['excellentItemDropLevelDelta','integer',0,255,['Diferencia de Level para Excellent','Excellent drop Level delta'],'drops'],
 ['excellentDropLevelBonus','integer',0,255,['Bonus de Level para Excellent','Excellent drop Level bonus'],'drops'],
 ['ancientDropLevelBonus','integer',0,255,['Bonus de Level para Ancient','Ancient drop Level bonus'],'drops'],
 ['areaSkillHitsPlayer','boolean',0,1,['Skills de área golpean a jugadores','Area Skills hit players'],'pvp'],
]);
export const duelFields=Object.freeze([
 ['duelMaximumScore','maximumScore',1,1000,['Puntos para ganar un duelo','Points to win a duel']],
 ['duelEntranceFee','entranceFee',0,2147483647,['Entrada al duelo (Zen)','Duel entrance fee (Zen)']],
 ['duelMinimumCharacterLevel','minimumCharacterLevel',0,32767,['Level mínimo para duelos','Minimum Level for duels']],
 ['duelMaximumSpectators','maximumSpectators',0,1000,['Espectadores por sala','Spectators per room']],
]);

const fail=message=>{throw new Error(message);};
const whole=(value,minimum,maximum)=>Number.isSafeInteger(value)&&value>=minimum&&value<=maximum;
function exactKeys(values,keys){
 if(!plain(values)||Object.keys(values).length!==keys.length||keys.some(key=>!Object.hasOwn(values,key)))fail('El formulario contiene campos no permitidos o incompletos. / The form has unexpected or missing fields.');
}
function integer(values,key,minimum,maximum){
 if(!whole(values[key],minimum,maximum))fail(`${key}: introduce un número entero entre ${minimum} y ${maximum}. / Enter a whole number from ${minimum} to ${maximum}.`);
 return values[key];
}
function warpName(value){
 const name=typeof value==='string'?value.trim():'';
 if(!name||name.length>100||/[\u0000-\u001f\u007f-\u009f]/u.test(name)||name.includes('||'))fail('Introduce un nombre de 1 a 100 caracteres. / Enter a name of 1 to 100 characters.');
 return name;
}
/** Normalizes and checks the complete values of an editor; throws on anything OpenMU would refuse. */
export function gameDataValues(action,values){
 if(action==='worldMonster'){
  exactKeys(values,[...monsterFields.map(([key])=>key),...monsterStatFields.map(([key])=>key)]);
  const result={};
  for(const [key,minimum,maximum]of monsterFields)result[key]=keptMonsterFields.includes(key)&&values[key]===null?null:integer(values,key,minimum,maximum);
  for(const [key,minimum,maximum]of monsterStatFields){
   const value=values[key];
   if(value!==null&&(typeof value!=='number'||!Number.isFinite(value)||value<minimum||value>maximum))fail(`${key}: introduce un número entre ${minimum} y ${maximum}. / Enter a number from ${minimum} to ${maximum}.`);
   if(value!==null&&Math.fround(value)!==value)fail(`${key}: OpenMU guarda este valor con precisión simple; usa ${Math.fround(value)}. / OpenMU stores it with single precision; use ${Math.fround(value)}.`);
   result[key]=value;
  }
  if(result.minimumDamage!==null&&result.maximumDamage!==null&&result.minimumDamage>result.maximumDamage)fail('El daño mínimo no puede superar el máximo. / Minimum damage must not exceed maximum damage.');
  return result;
 }
 if(action==='worldGameRules'){
  const duel=plain(values)&&duelFields.some(([key])=>Object.hasOwn(values,key));
  exactKeys(values,[...gameRuleFields.map(([key])=>key),...(duel?duelFields.map(([key])=>key):[])]);
  const result={};
  for(const [key,kind,minimum,maximum]of gameRuleFields){
   if(kind==='boolean'){if(typeof values[key]!=='boolean')fail(key+': elige sí o no. / Choose yes or no.');result[key]=values[key];}
   else result[key]=keptRuleFields.includes(key)&&values[key]===null?null:integer(values,key,minimum,maximum);
  }
  if(duel)for(const [key,,minimum,maximum]of duelFields)result[key]=integer(values,key,minimum,key==='duelMinimumCharacterLevel'?result.maximumLevel:maximum);
  return result;
 }
 if(action==='worldWarpEntry'){
  const mode=values?.mode;
  if(mode==='remove'){exactKeys(values,['mode']);return {mode};}
  if(!['create','edit'].includes(mode))fail('Elige crear, editar o retirar. / Choose create, edit or remove.');
  exactKeys(values,['mode','index','name','zen','levelRequirement','gateId']);
  if(!gameDataGuid(values.gateId))fail('Elige la Gate de destino. / Choose the destination Gate.');
  return {mode,index:integer(values,'index',0,65535),name:warpName(values.name),zen:integer(values,'zen',0,2147483647),levelRequirement:integer(values,'levelRequirement',0,32767),gateId:values.gateId.toLowerCase()};
 }
 if(action==='worldEnterGate'){
  exactKeys(values,['levelRequirement','targetGateId']);
  if(!gameDataGuid(values.targetGateId))fail('Elige la salida de destino. / Choose the target exit.');
  return {levelRequirement:integer(values,'levelRequirement',0,32767),targetGateId:values.targetGateId.toLowerCase()};
 }
 if(action==='worldExitGate'){
  exactKeys(values,['x1','y1','x2','y2','direction']);
  const result={x1:integer(values,'x1',0,255),y1:integer(values,'y1',0,255),x2:integer(values,'x2',0,255),y2:integer(values,'y2',0,255),direction:integer(values,'direction',0,8)};
  if(result.x1>result.x2||result.y1>result.y2)fail('Ordena las coordenadas del área. / Order the area coordinates.');
  return result;
 }
 if(action==='worldDropGroupRemoval'){
  if(values?.mode==='delete'){exactKeys(values,['mode']);return {mode:'delete'};}
  exactKeys(values,['mode','ownerKind','ownerId']);
  if(values.mode!=='unlink'||!['map','monster'].includes(values.ownerKind)||!gameDataGuid(values.ownerId))fail('Elige el mapa o Monster que se desvincula. / Choose the map or Monster to unlink.');
  return {mode:'unlink',ownerKind:values.ownerKind,ownerId:values.ownerId.toLowerCase()};
 }
 if(action==='worldItemDropLevel'){
  exactKeys(values,['dropLevel','maximumDropLevel']);
  const dropLevel=integer(values,'dropLevel',0,255);
  if(values.maximumDropLevel!==null)integer(values,'maximumDropLevel',dropLevel,255);
  return {dropLevel,maximumDropLevel:values.maximumDropLevel};
 }
 return fail('Acción no disponible. / Action not available.');
}

/** Builds a reviewed request from the current editor and its read state. */
export function editorBody(action,configurationId,read,values){
 const targetId=action==='worldGameRules'?configurationId:read?.targetId;
 return {action,configurationId,targetId,expectedStateFingerprint:read?.state?.stateFingerprint??null,values};
}

/** Checks a complete request body and returns it normalized. */
export function gameDataRequest(body){
 if(!plain(body)||!gameDataAction(body.action)||Object.keys(body).some(key=>!['action','configurationId','targetId','expectedStateFingerprint','values'].includes(key))
  ||!gameDataGuid(body.configurationId)||!gameDataGuid(body.targetId)
  ||!(body.expectedStateFingerprint===null||typeof body.expectedStateFingerprint==='string'&&fingerprintPattern.test(body.expectedStateFingerprint)))
  fail('Actualiza el objeto antes de revisar el cambio. / Refresh the object before reviewing the change.');
 const creating=body.action==='worldWarpEntry'&&body.values?.mode==='create';
 if(creating!==(body.expectedStateFingerprint===null))fail('Actualiza el objeto antes de revisar el cambio. / Refresh the object before reviewing the change.');
 if(body.action==='worldGameRules'&&body.targetId.toLowerCase()!==body.configurationId.toLowerCase())fail('Las reglas pertenecen a la configuración activa. / Rules belong to the active configuration.');
 return {action:body.action,configurationId:body.configurationId.toLowerCase(),targetId:body.targetId.toLowerCase(),expectedStateFingerprint:body.expectedStateFingerprint,values:gameDataValues(body.action,body.values)};
}

/** A saved state of the exact target, or null when it does not exist. */
export function gameDataState(state,request){
 if(state===null)return true;
 return plain(state)&&typeof state.id==='string'&&state.id.toLowerCase()===request.targetId.toLowerCase()&&typeof state.stateFingerprint==='string'&&fingerprintPattern.test(state.stateFingerprint);
}

/** Checks a read of one object against the requested scope. */
export function verifyGameDataRead(data,{action,configurationId,targetId}){
 if(!plain(data)||data.configurationId!==configurationId||data.action!==action||data.targetId!==targetId||!Object.hasOwn(data,'state')||!gameDataState(data.state,{targetId}))
  fail('OpenMU no confirmó el objeto pedido. Actualiza. / OpenMU did not confirm the requested object. Refresh.');
 return data;
}

const expectedAfter={
 worldMonster:(after,values)=>monsterFields.every(([key])=>values[key]===null&&keptMonsterFields.includes(key)?Number.isInteger(after[key]):after[key]===values[key])&&monsterStatFields.every(([key])=>(after.stats?.[key]??null)===values[key]),
 worldGameRules:(after,values)=>gameRuleFields.every(([key])=>values[key]===null&&keptRuleFields.includes(key)?Number.isInteger(after[key]):after[key]===values[key])&&(after.duel===null?!Object.hasOwn(values,'duelMaximumScore'):duelFields.every(([key,field])=>after.duel?.[field]===values[key])),
 worldWarpEntry:(after,values)=>['index','name','zen','levelRequirement'].every(key=>after[key]===values[key])&&String(after.gateId).toLowerCase()===values.gateId,
 worldEnterGate:(after,values)=>after.levelRequirement===values.levelRequirement&&String(after.targetGateId).toLowerCase()===values.targetGateId,
 worldExitGate:(after,values)=>['x1','y1','x2','y2','direction'].every(key=>after[key]===values[key]),
 worldDropGroupRemoval:(after,values)=>Array.isArray(after.consumers)&&!after.consumers.some(row=>row.kind===values.ownerKind&&String(row.ownerId).toLowerCase()===values.ownerId),
 worldItemDropLevel:(after,values)=>after.dropLevel===values.dropLevel&&after.maximumDropLevel===values.maximumDropLevel,
};
/** The review must change the exact read object into exactly the requested values. */
export function verifyGameDataPreview(result,body){
 const request=gameDataRequest(body),{before,after}=result;
 const removing=request.values.mode==='remove'||request.values.mode==='delete',creating=request.values.mode==='create';
 if(creating?before!==null:!gameDataState(before,request)||before===null||before.stateFingerprint.toLowerCase()!==String(request.expectedStateFingerprint).toLowerCase())fail('La revisión no parte del estado leído. / The review does not start from the read state.');
 if(removing?after!==null:after===null||!gameDataState(after,request)||!expectedAfter[request.action](after,request.values))fail('La revisión no coincide con los valores del formulario. / The review does not match the form values.');
 if(before&&after&&stable(before)===stable(after))fail('La revisión no cambia nada. / The review changes nothing.');
 return true;
}

/** The saved state after applying must equal the reviewed state exactly. */
export function verifySavedGameData(saved,expected,request){
 if(!gameDataState(saved,request)||stable(saved)!==stable(expected??null))fail('El estado guardado ya no coincide con la revisión. No repitas el cambio. / The saved state no longer matches the review. Do not repeat the change.');
 return true;
}

const warningKeys=['inventoriesAboveZenCap','vaultsAboveZenCap','accountsAboveCharacterSlots','warpsAboveMaximumLevel','gatesAboveMaximumLevel','duelLevelAboveMaximumLevel','partySizeNeedsRestart'];
/** Keeps only the known review warnings of OpenMU, as counts or flags. */
export function gameDataWarnings(value){
 if(!plain(value))return null;
 const result={};
 for(const key of warningKeys)if(Number.isSafeInteger(value[key])&&value[key]>=0||typeof value[key]==='boolean')result[key]=value[key];
 return result;
}
/** Bilingual lines for the warnings that apply. */
export function gameDataWarningLines(warnings,t){
 const w=gameDataWarnings(warnings);if(!w)return [];
 const lines=[];
 if(w.inventoriesAboveZenCap>0)lines.push(t(`${w.inventoriesAboveZenCap} personajes tienen más Zen en el Inventory que el nuevo máximo.`,`${w.inventoriesAboveZenCap} characters hold more Zen in the Inventory than the new maximum.`));
 if(w.vaultsAboveZenCap>0)lines.push(t(`${w.vaultsAboveZenCap} cuentas tienen más Zen en el Vault que el nuevo máximo.`,`${w.vaultsAboveZenCap} accounts hold more Zen in the Vault than the new maximum.`));
 if(w.accountsAboveCharacterSlots>0)lines.push(t(`${w.accountsAboveCharacterSlots} cuentas ya tienen más personajes que los nuevos espacios.`,`${w.accountsAboveCharacterSlots} accounts already have more characters than the new slots.`));
 if(w.warpsAboveMaximumLevel>0)lines.push(t(`${w.warpsAboveMaximumLevel} Warps piden más Level que el nuevo máximo.`,`${w.warpsAboveMaximumLevel} Warps require more Level than the new maximum.`));
 if(w.gatesAboveMaximumLevel>0)lines.push(t(`${w.gatesAboveMaximumLevel} Gates piden más Level que el nuevo máximo.`,`${w.gatesAboveMaximumLevel} Gates require more Level than the new maximum.`));
 if(w.duelLevelAboveMaximumLevel)lines.push(t('El Level mínimo de duelos supera el nuevo máximo.','The minimum duel Level exceeds the new maximum.'));
 if(w.partySizeNeedsRestart)lines.push(t('El tamaño de Party se aplica tras reiniciar el servidor.','The Party size applies after a server restart.'));
 return lines;
}

/** Short changed-field summary for a review card. */
export function gameDataDiff(before,after){
 const rows=[];
 const walk=(prefix,left,right)=>{
  const keys=[...new Set([...Object.keys(left??{}),...Object.keys(right??{})])].filter(key=>key!=='stateFingerprint'&&key!=='impactRevision');
  for(const key of keys){
   const a=left?.[key],b=right?.[key],name=prefix?prefix+'.'+key:key;
   if(plain(a)||plain(b))walk(name,plain(a)?a:{},plain(b)?b:{});
   else if(stable(a)!==stable(b))rows.push([name,a,b]);
  }
 };
 if(before===null||after===null)return [];
 walk('',before,after);
 return rows.slice(0,40);
}
