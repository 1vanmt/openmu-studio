// Turns OpenMU's saved game rules into the rows an admin reads, in MU terms.
// Read only: nothing here changes the server.

const yesNo=(value,l)=>value===true?l('Sí','Yes'):value===false?'No':'—';
const number=(value,language)=>Number.isFinite(value)?new Intl.NumberFormat(language==='en'?'en-US':'es-PE').format(value):'—';
const rate=value=>Number.isFinite(value)?'x'+(Math.round(value*100)/100):'—';
const seconds=(value,l)=>!Number.isFinite(value)?'—':value>=60&&value%60===0?value/60+' '+l('min','min'):value+' s';

/** Accepts the OpenMU answer whether or not it is wrapped in { result }. */
export function rulesPayload(value){
 const body=value&&typeof value==='object'&&value.result&&typeof value.result==='object'?value.result:value;
 return body&&typeof body==='object'&&body.progression&&typeof body.progression==='object'?body:null;
}

export const resetLabel={enabled:['Activo','Enabled'],disabled:['Desactivado','Disabled'],unconfigured:['Activo sin reglas guardadas','Enabled without saved rules'],unavailable:['Sin confirmar','Unconfirmed']};

/**
 * @param {any} value OpenMU rules answer.
 * @param {'es'|'en'} language
 * @returns {{title:string,hint:string,rows:[string,string][]}[]|null}
 */
export function rulesSections(value,language='es'){
 const rules=rulesPayload(value);if(!rules)return null;
 const l=(es,en)=>language==='en'?en:es,n=v=>number(v,language);
 const p=rules.progression??{},a=rules.accounts??{},m=rules.money??{},d=rules.drops??{},v=rules.pvp??{},r=rules.reset??{};
 const resetState=resetLabel[r.feature]??resetLabel.unavailable,resetOn=r.feature==='enabled';
 return [
  {title:l('Progreso','Progression'),hint:l('Rates en Configuración del mundo → Rates.','Edit rates in World settings → Rates.'),rows:[
   [l('Level máximo','Maximum Level'),n(p.maximumLevel)],
   ['Master Level '+l('máximo','maximum'),n(p.maximumMasterLevel)],
   [l('Tasa de EXP','EXP rate'),rate(p.experienceRate)],
   ['Master EXP',rate(p.masterExperienceRate)],
   [l('Monstruo mínimo para Master EXP','Minimum monster Level for Master EXP'),n(p.minimumMonsterLevelForMasterExperience)],
   [l('Limita la EXP sobrante al subir de Level','Caps leftover EXP on Level up'),yesNo(p.preventExperienceOverflow,l)],
  ]},
  {title:l('Cuentas y Party','Accounts and Party'),hint:'',rows:[
   [l('Personajes por cuenta','Characters per account'),n(a.maximumCharactersPerAccount)],
   [l('Jugadores por Party','Players per Party'),n(a.maximumPartySize)],
   [l('Cartas guardadas','Stored letters'),n(a.maximumLetters)],
   [l('Precio por carta','Price per letter'),n(a.letterSendPrice)+' Zen'],
  ]},
  {title:'Zen',hint:'',rows:[
   [l('Máximo en Inventory','Maximum in Inventory'),n(m.maximumInventoryMoney)],
   [l('Máximo en Vault','Maximum in Vault'),n(m.maximumVaultMoney)],
   [l('Los monstruos sueltan Zen','Monsters drop Zen'),yesNo(m.shouldDropMoney,l)],
  ]},
  {title:'Drops',hint:l('Probabilidades por monstruo en Configuración del mundo → Drops.','Per-monster odds in World settings → Drops.'),rows:[
   [l('Tiempo del Item en el suelo','Item time on the ground'),seconds(d.itemDropSeconds,l)],
   [l('Option máxima en Drops','Maximum dropped Option'),Number.isFinite(d.maximumItemOptionLevelDrop)?'+'+d.maximumItemOptionLevelDrop*4:'—'],
   [l('Bonus de Level para Excellent','Excellent drop Level bonus'),n(d.excellentDropLevelBonus)],
   [l('Bonus de Level para Ancient','Ancient drop Level bonus'),n(d.ancientDropLevelBonus)],
  ]},
  {title:'PvP',hint:'',rows:[
   [l('Skills de área golpean a jugadores','Area Skills hit players'),yesNo(v.areaSkillHitsPlayer,l)],
   [l('Duelos','Duels'),v.duelConfigured?l('Configurados','Configured'):l('Sin configurar','Not configured')],
   ...(v.duelConfigured?[[l('Puntos para ganar un duelo','Points to win a duel'),n(v.duelMaximumScore)],[l('Entrada al duelo','Duel entrance fee'),n(v.duelEntranceFee)+' Zen']]:[]),
  ]},
  {title:'Reset',link:'/studio/plugins/',hint:resetOn?'':r.feature==='unconfigured'
    ?l('El Reset está activo pero OpenMU no tiene reglas guardadas, así que no se pueden mostrar sus requisitos. Se configuran en Plugins.','Reset is enabled but OpenMU has no saved rules, so its requirements cannot be shown. They are configured in Plugins.')
    :r.feature==='disabled'
    ?l('Con Reset desactivado, el contador Resets de un personaje no tiene efecto en el juego. Se activa y configura en Plugins.','With Reset disabled, a character’s Resets counter has no effect in game. It is enabled and configured in Plugins.')
    :l('No se pudo confirmar el estado del Reset. Comprueba Plugins.','The Reset status could not be confirmed. Check Plugins.'),rows:[
   [l('Estado','Status'),language==='en'?resetState[1]:resetState[0]],
   ...(resetOn?[
    [l('Level requerido','Required Level'),n(r.requiredLevel)],
    [l('Level después del Reset','Level after Reset'),n(r.levelAfterReset)],
    [l('Límite de Resets','Reset limit'),r.resetLimit===null||r.resetLimit===undefined?l('Sin límite','No limit'):n(r.resetLimit)],
    [l('Zen requerido','Required Zen'),n(r.requiredMoney)+(r.multiplyRequiredMoneyByResetCount?' × Resets':'')],
    [l('Reinicia Stats','Resets Stats'),yesNo(r.resetStats,l)],
    [l('Puntos por Reset','Points per Reset'),n(r.pointsPerReset)],
    [l('Vuelve a la ciudad','Moves home'),yesNo(r.moveHome,l)],
   ]:[]),
  ]},
 ];
}
