import {describe,expect,test} from 'bun:test';
import {WORLD_PAGE_SIZE,createWorldState,validWorldDropDescription,worldAction,worldAuthoringAction,worldDropHeading,worldMapAction,worldPercent,worldSectionUsesMap,worldText} from './public/studio/world-model.js';

describe('world text and percentages',()=>{
 test('worldText keeps the neutral part of a localized name',()=>{
  expect(worldText('Jewel of Bless||Joya')).toBe('Jewel of Bless');
  expect(worldText({valueInNeutralLanguage:'Kris'})).toBe('Kris');
  expect(worldText(null)).toBe('');
 });
 test('a saved chance becomes a clean percentage',()=>{
  expect(worldPercent(0.07)).toBe('7');
  expect(worldPercent(0.07000000000000001)).toBe('7');
  expect(worldPercent(0.0035)).toBe('0.35');
  expect(worldPercent(1)).toBe('100');
  expect(worldPercent(0)).toBe('0');
  expect(worldPercent(undefined)).toBe('—');
  expect(worldPercent('abc')).toBe('—');
 });
 test('a drop description is short single-line text without the separator',()=>{
  expect(validWorldDropDescription('Elite drops')).toBe(true);
  for(const bad of ['',' padded','a|b','x'.repeat(101),'line\nbreak',7])expect(validWorldDropDescription(bad as any)).toBe(false);
 });
});

describe('world actions and sections',()=>{
 test('known actions are recognised and unknown ones are not',()=>{
  expect(worldAction('worldRate')).toBe(true);
  expect(worldAction('worldDelete')).toBe(false);
  expect(worldMapAction('worldSpawn')).toBe(true);
  expect(worldMapAction('worldRate')).toBe(false);
 });
 test('authoring actions are a closed list',()=>{
  expect(worldAuthoringAction('worldGateCreate')).toBe(true);
  expect(worldAuthoringAction('constructor')).toBe(false);
 });
 test('only map-bound sections need a map',()=>{
  for(const section of ['spawns','gates','warps','drops','shops'])expect(worldSectionUsesMap(section)).toBe(true);
  for(const section of ['rates','events','monsters','kundun','boxes'])expect(worldSectionUsesMap(section)).toBe(false);
 });
 test('a new state starts on Rates, with no map chosen and the fixed page size',()=>{
  const state=createWorldState();
  expect(state).toMatchObject({section:'rates',offset:0,mapNumber:null,mapDefinitionId:null,mapScope:'choose'});
  expect(WORLD_PAGE_SIZE).toBe(25);
 });
});

describe('drop headings',()=>{
 test('a rule with one named Item is titled by that Item',()=>{
  expect(worldDropHeading({selectionMode:'explicit-list',items:[{name:'Jewel of Soul'}],itemsTotal:1,itemsTruncated:false,itemType:'Item'},'en')).toBe('Jewel of Soul');
 });
});
