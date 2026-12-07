import {expect,test} from 'bun:test';
import {evolutionAvailable} from './public/studio/character-model.js';
import {verifySavedManagement} from './public/studio/management-model.js';
import {recoveryRequest} from './operation-reconciliation';

const dk='00000040-0004-0000-0000-000000000000',bk='00000040-0006-0000-0000-000000000000';
const evolution={currentClass:'Dark Knight',currentClassId:dk,nextClass:'Blade Knight',nextClassId:bk,nextClassActive:true,isMasterClass:false,evolutionReason:null};

test('only a reviewed first evolution is available',()=>{
 expect(evolutionAvailable(evolution)).toBe(true);
 for(const reason of ['masterEvolutionInGame','activeLegacyQuest','nextClassInactive','accountNotNormal'])expect(evolutionAvailable({...evolution,evolutionReason:reason})).toBe(false);
 expect(evolutionAvailable({...evolution,isMasterClass:true})).toBe(false);
 expect(evolutionAvailable({...evolution,nextClassActive:false})).toBe(false);
 expect(evolutionAvailable({...evolution,nextClassId:null})).toBe(false);
 expect(evolutionAvailable({...evolution,nextClassId:dk})).toBe(false);
 expect(evolutionAvailable(undefined)).toBe(false);
});

const identity={accountName:'qa',accountId:'a',characterName:'qaDk',characterId:'c'};
const snapshot={learnedSkills:[],learnedSkillsTotal:0,money:1};
const after={id:'c',identity,management:snapshot,classEvolution:{fromClassId:dk,fromClass:'Dark Knight',toClassId:bk,toClass:'Blade Knight'}};
const saved=(currentClassId:string)=>({identity,online:false,accountOnline:false,snapshot:structuredClone(snapshot),evolution:{...evolution,currentClassId}});

test('the saved class must be the reviewed class id',()=>{
 expect(verifySavedManagement(saved(bk),after,identity)).toBe(true);
 expect(()=>verifySavedManagement(saved(dk),after,identity)).toThrow();
 expect(()=>verifySavedManagement(saved(bk),{...after,classEvolution:{...after.classEvolution,toClassId:''}},identity)).toThrow();
});

test('recovery keeps only the class id of an evolution',()=>{
 const request=recoveryRequest({action:'characterEvolution',characterName:'qaDk',managementFingerprint:'f'.repeat(64),payload:{classId:bk,extra:1},skillOffset:0});
 expect(request).toEqual({action:'characterEvolution',characterName:'qaDk',managementFingerprint:'f'.repeat(64),payload:{classId:bk}});
});
