import {expect,test} from 'bun:test';
import {displayRecipeChance,estimateRecipeAttempts,fixedRecipeTerms} from './public/studio/recipe-attempt-planner.js';

const settings={money:123456,successPercent:75,maximumSuccessPercent:50,moneyPerFinalSuccessPercentage:0,ingredientsTotal:1,outputsTotal:1};
const terms=fixedRecipeTerms({mode:'static',settings});

test('fixed terms follow the stored cap and the per-attempt Zen rule',()=>{
 expect(terms).toEqual({rate:50,zen:123456});
 expect(estimateRecipeAttempts(terms,2)?.chance).toBeCloseTo(0.7599,12);
 expect(estimateRecipeAttempts(terms,2)?.zen).toBe(246912);
 expect(fixedRecipeTerms({mode:'static',settings:{...settings,successPercent:230,maximumSuccessPercent:0}})?.rate).toBe(100);
 expect(fixedRecipeTerms({mode:'static',settings:{...settings,money:0,maximumSuccessPercent:0}})).toEqual({rate:75,zen:0});
});

test('only configured static mixes with bounded saved fields are estimable',()=>{
 for(const mode of ['variable','handler','unconfigured'])expect(fixedRecipeTerms({mode,settings})).toBeNull();
 expect(fixedRecipeTerms({mode:'static',handler:'CustomCraft',settings})).toBeNull();
 for(const change of [{money:-1},{money:2147483648},{successPercent:256},{maximumSuccessPercent:-1},{successPercent:12.5},
  {moneyPerFinalSuccessPercentage:1},{ingredientsTotal:0},{outputsTotal:0}]){
  expect(fixedRecipeTerms({mode:'static',settings:{...settings,...change}})).toBeNull();
 }
});

test('attempts are whole and bounded; omitted or invalid inputs yield no amounts',()=>{
 for(const n of [0,101,-1,1.5,NaN,Infinity])expect(estimateRecipeAttempts(terms,n)).toBeNull();
 expect(estimateRecipeAttempts(null,2)).toBeNull();
 expect(estimateRecipeAttempts({rate:100,zen:2147483647},100)).toEqual({chance:1,zen:214748364700});
 expect(estimateRecipeAttempts({rate:0,zen:0},1)).toEqual({chance:0,zen:0});
});

test('individual rolls match the pinned integer RNG including both endpoints',()=>{
 for(const [rate,chance] of [[0,0],[1,0.02],[50,0.51],[98,0.99],[99,1],[100,1]]){
  expect(estimateRecipeAttempts({rate,zen:0},1)?.chance).toBeCloseTo(chance,12);
 }
});

test('very likely rolls never display as certain in Spanish or English',()=>{
 for(const lang of ['es','en']){
  const likely={rate:98,zen:0};
  const text=displayRecipeChance(estimateRecipeAttempts(likely,100),likely,lang);
  expect(text).toStartWith('> ');
  expect(text).not.toContain('100');
  for(const rate of [99,100]){
   const certain={rate,zen:0};
   expect(displayRecipeChance(estimateRecipeAttempts(certain,1),certain,lang)).toMatch(/^100\s*%$/);
  }
 }
});
