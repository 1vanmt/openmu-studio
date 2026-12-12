import {expect,test} from 'bun:test';
import {rulesPayload,rulesSections} from './public/studio/rules-model.js';

const saved={progression:{maximumLevel:400,maximumMasterLevel:200,experienceRate:1,masterExperienceRate:1.5,preventExperienceOverflow:true,minimumMonsterLevelForMasterExperience:95},accounts:{maximumCharactersPerAccount:5,maximumPartySize:5,maximumLetters:50,letterSendPrice:1000},money:{maximumInventoryMoney:2000000000,maximumVaultMoney:2000000000,shouldDropMoney:true},drops:{itemDropSeconds:60,maximumItemOptionLevelDrop:3,excellentDropLevelBonus:25,ancientDropLevelBonus:30},pvp:{areaSkillHitsPlayer:false,duelConfigured:true,duelMaximumScore:10,duelEntranceFee:30000},reset:{feature:'disabled'}};
const rows=(sections:any,title:string)=>Object.fromEntries(sections.find((s:any)=>s.title===title).rows);

test('reads wrapped and unwrapped answers',()=>{expect(rulesPayload({result:saved})).toBe(saved);expect(rulesPayload(saved)).toBe(saved);expect(rulesPayload({error:'x'})).toBeNull();});
test('shows rules in MU terms',()=>{
 const s=rulesSections(saved,'es')!;
 expect(rows(s,'Progreso')['Level máximo']).toBe('400');
 expect(rows(s,'Progreso')['Master EXP']).toBe('x1.5');
 expect(rows(s,'Drops')['Option máxima en Drops']).toBe('+12');
 expect(rows(s,'Drops')['Tiempo del Item en el suelo']).toBe('1 min');
 expect(rows(s,'PvP')['Entrada al duelo']).toBe('30,000 Zen');
});
test('disabled Reset explains the counter and hides its rules',()=>{
 const reset=rulesSections(saved,'es')!.find(s=>s.title==='Reset')!;
 expect(reset.rows).toEqual([['Estado','Desactivado']]);
 expect(reset.hint).toContain('no tiene efecto');
});
test('enabled Reset lists its requirements',()=>{
 const r=rows(rulesSections({...saved,reset:{feature:'enabled',requiredLevel:400,levelAfterReset:10,resetLimit:null,requiredMoney:1000000,multiplyRequiredMoneyByResetCount:true,resetStats:true,pointsPerReset:1500,moveHome:true}},'en')!,'Reset');
 expect(r['Required Level']).toBe('400');expect(r['Reset limit']).toBe('No limit');expect(r['Required Zen']).toBe('1,000,000 × Resets');
});

test('Reset hints separate "disabled", "enabled without saved rules" and "unconfirmed", and point to Plugins',()=>{
 const reset=(feature:string)=>rulesSections({...saved,reset:{feature}},'es')!.find(s=>s.title==='Reset')!;
 expect(reset('disabled').hint).toContain('Plugins');
 expect(reset('unconfigured').hint).toContain('activo');
 expect(reset('unconfigured').hint).not.toContain('desactivado');
 expect(reset('unavailable').hint).toContain('No se pudo confirmar');
 expect(reset('enabled').hint).toBe('');
 expect(reset('disabled').link).toBe('/studio/plugins/');
 expect(rulesSections({...saved,reset:{feature:'disabled'}},'en')!.find(s=>s.title==='Reset')!.hint).toContain('configured in Plugins');
});
