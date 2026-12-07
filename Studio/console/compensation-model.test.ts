import {describe,expect,test} from 'bun:test';
import {parseRecipients,onlineCharacters,readReward,compensationRequest,compensationSummary,MAX_RECIPIENTS} from './public/studio/compensation-model.js';

const catalog=[{id:'bless',name:'Jewel of Bless',group:14,number:13,maxLevel:0},{id:'sword',name:'Kris',group:0,number:0,maxLevel:15}];
const offline=(name:string,money:number)=>({character:{name},online:false,canUseLive:false,money});

describe('compensation recipients',()=>{
 test('splits, dedupes case-insensitively and reports invalid names',()=>{
  expect(parseRecipients('Alpha, beta\nALPHA;  gamma x bad-name')).toEqual({names:['Alpha','beta','gamma'],invalid:['x','bad-name'],duplicates:['ALPHA'],overLimit:false});
 });
 test('caps the list and says so',()=>{
  const many=Array.from({length:MAX_RECIPIENTS+1},(_,i)=>'char'+i).join(' ');
  const parsed=parseRecipients(many);
  expect(parsed.names.length).toBe(MAX_RECIPIENTS);expect(parsed.overLimit).toBe(true);
 });
 test('online rows without live data are skipped',()=>{
  expect(onlineCharacters({items:[{account:'a',character:'Hero'},{account:'b',character:null},{account:'c'}]})).toEqual(['Hero']);
  expect(onlineCharacters(null)).toEqual([]);
 });
});

describe('compensation reward',()=>{
 test('Zen amount must be a positive whole number within the limit',()=>{
  expect(readReward({kind:'zen',amount:'5000'})).toEqual({kind:'zen',amount:5000});
  for(const amount of ['0','-1','1.5','abc','2000000001'])expect(()=>readReward({kind:'zen',amount})).toThrow();
 });
 test('Item must come from the catalog with a Level in range',()=>{
  expect(readReward({kind:'item',itemId:'sword',level:'7'},catalog)).toEqual({kind:'item',itemId:'sword',itemName:'Kris',level:7});
  expect(readReward({kind:'item',itemId:'bless',level:''},catalog).level).toBe(0);
  expect(()=>readReward({kind:'item',itemId:'bless',level:'1'},catalog)).toThrow();
  expect(()=>readReward({kind:'item',itemId:'missing'},catalog)).toThrow();
  expect(()=>readReward({kind:'item',itemId:'odd',level:'3'},[{id:'odd',name:'Odd',group:1,number:1}])).toThrow();
 });
});

describe('compensation request per character',()=>{
 const zen={kind:'zen',amount:1000};
 test('Zen adds to the saved value of an offline character',()=>{
  expect(compensationRequest(zen,offline('Hero',250))).toEqual({body:{action:'stats',characterName:'Hero',changes:{money:1250}},before:250,after:1250});
 });
 test('Zen skips online characters, unreadable money and overflow',()=>{
  expect(compensationRequest(zen,{...offline('Hero',0),online:true,canUseLive:true}).skip).toMatch(/Conectado/);
  expect(compensationRequest(zen,{...offline('Hero',0),money:undefined}).skip).toBeTruthy();
  expect(compensationRequest(zen,offline('Hero',1999999500)).skip).toMatch(/máximo/);
 });
 test('Items go to offline or live characters, not to character selection',()=>{
  const item={kind:'item',itemId:'bless',itemName:'Jewel of Bless',level:0};
  expect(compensationRequest(item,offline('Hero',0)).body).toEqual({action:'item',characterName:'Hero',itemId:'bless',level:0});
  expect(compensationRequest(item,{...offline('Hero',0),online:true,canUseLive:true}).body?.action).toBe('item');
  expect(compensationRequest(item,{...offline('Hero',0),online:true,canUseLive:false}).skip).toBeTruthy();
 });
 test('summary counts every status',()=>{
  expect(compensationSummary([{status:'ready'},{status:'applied'},{status:'skipped'},{status:'failed'},{status:'pending'}])).toEqual({total:5,ready:1,skipped:1,applied:1,failed:1,pending:1});
 });
});
