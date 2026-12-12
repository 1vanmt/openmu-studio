import {expect,test} from 'bun:test';
import {historyForOperation,sameIdentity,verifySavedManagement,verifySavedWorld} from './public/studio/management-model.js';

const identity={accountName:'qaacc',accountId:'a1',characterName:'qaDk',characterId:'c1'};
const snapshot=()=>({learnedSkills:[{id:'row1',skillId:'s1',number:41,name:'Twisting Slash',level:0}],learnedSkillsTotal:1,money:50,stats:[{key:'strength',value:30}]});
const saved=(over:any={})=>({identity,online:false,accountOnline:false,snapshot:snapshot(),...over});
const after=(management:any=snapshot())=>({id:'c1',identity,management});

test('identities match only when all four fields are present and equal',()=>{
 expect(sameIdentity(identity,{...identity})).toBe(true);
 expect(sameIdentity(identity,{...identity,characterId:'c2'})).toBe(false);
 expect(sameIdentity(identity,{...identity,accountName:''})).toBe(false);
 expect(sameIdentity(null,identity)).toBe(false);
});

test('a saved read confirms the reviewed change only when everything matches',()=>{
 expect(verifySavedManagement(saved(),after(),identity)).toBe(true);
 const changedMoney=snapshot();changedMoney.money=60;
 expect(()=>verifySavedManagement(saved(),after(changedMoney),identity)).toThrow('todavía no coincide');
 const lostSkill=saved();lostSkill.snapshot.learnedSkills=[];lostSkill.snapshot.learnedSkillsTotal=0;
 expect(()=>verifySavedManagement(lostSkill,after(),identity)).toThrow();
});

test('a saved read of an account in the game or another character confirms nothing',()=>{
 expect(()=>verifySavedManagement(saved({online:true}),after(),identity)).toThrow('No repitas');
 expect(()=>verifySavedManagement(saved({accountOnline:true}),after(),identity)).toThrow('No repitas');
 expect(()=>verifySavedManagement(saved({identity:{...identity,characterId:'c2'}}),after(),identity)).toThrow('No repitas');
 expect(()=>verifySavedManagement(saved(),{...after(),id:'c2'},identity)).toThrow('No repitas');
 expect(()=>verifySavedManagement(saved(),{id:'c1',identity},identity)).toThrow('No repitas');
});

test('a new Skill is matched by its fields and an incomplete Skill read is refused',()=>{
 const expected=snapshot();expected.learnedSkills=[...expected.learnedSkills,{id:null as any,skillId:'s2',number:42,name:'Rageful Blow',level:0}];expected.learnedSkillsTotal=2;
 const current=saved();current.snapshot.learnedSkills=[...expected.learnedSkills.slice(0,1),{id:'row2',skillId:'s2',number:42,name:'Rageful Blow',level:0}];current.snapshot.learnedSkillsTotal=2;
 expect(verifySavedManagement(current,after(expected),identity)).toBe(true);
 const incomplete=saved();incomplete.snapshot.learnedSkillsTotal=3;
 expect(()=>verifySavedManagement(incomplete,after(expected),identity)).toThrow('Skills está incompleta');
 const missing=saved();
 expect(()=>verifySavedManagement(missing,after(expected),identity)).toThrow();
});

test('history proves a character change only for the same operation, status and character',()=>{
 const operation={id:'op1',scope:'items',identity};
 const row={id:'op1',status:'aplicado',scope:'items',character:'qaDk'};
 expect(historyForOperation({items:[row]},operation)).toBe(true);
 expect(historyForOperation({items:[{...row,status:'pendiente'}]},operation)).toBe(false);
 expect(historyForOperation({items:[{...row,character:'qaOther'}]},operation)).toBe(false);
 expect(historyForOperation({items:[{...row,id:'op2'}]},operation)).toBe(false);
 expect(historyForOperation(null,operation)).toBe(false);
});

test('a saved world read must match the reviewed configuration, action and target',()=>{
 const result={configurationId:'cfg',action:'worldUnknown',targetId:'t1',after:{x:1}};
 expect(()=>verifySavedWorld(null,result,{action:'worldUnknown'})).toThrow('No repitas');
 expect(()=>verifySavedWorld({configurationId:'other',action:'worldUnknown',targetId:'t1',state:{x:1}},result,{action:'worldUnknown'})).toThrow('No repitas');
 expect(()=>verifySavedWorld({configurationId:'cfg',action:'worldUnknown',targetId:'t2',state:{x:1}},result,{action:'worldUnknown'})).toThrow('No repitas');
 expect(()=>verifySavedWorld({configurationId:'cfg',action:'worldUnknown',targetId:'t1'},result,{action:'worldUnknown'})).toThrow('No repitas');
 expect(()=>verifySavedWorld({configurationId:'cfg',action:'worldUnknown',targetId:'t1',state:{x:1}},result,{action:'other'})).toThrow('No repitas');
});
