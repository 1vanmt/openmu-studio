import {describe,expect,test} from 'bun:test';
import {parseRecipients,onlineCharacters,onlineAccounts,readReward,compensationRequest,compensationSummary,MAX_RECIPIENTS,MAX_COINS,liveZenChange,coinRecipients,coinRequest,coinChange,rewardLabel} from './public/studio/compensation-model.js';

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
 test('Zen for characters in the game goes through the live path; character selection is skipped',()=>{
  expect(compensationRequest(zen,{...offline('Hero',0),online:true,canUseLive:true})).toEqual({body:{action:'zen',characterName:'Hero',amount:1000},live:true});
  expect(compensationRequest(zen,{...offline('Hero',0),online:true,canUseLive:false}).skip).toMatch(/selección/);
 });
 test('Zen skips unreadable saved money and offline overflow',()=>{
  expect(compensationRequest(zen,{...offline('Hero',0),money:undefined}).skip).toBeTruthy();
  expect(compensationRequest(zen,offline('Hero',1999999500)).skip).toMatch(/máximo/);
 });
 test('live Zen review must move the live balance by exactly the amount',()=>{
  expect(liveZenChange({before:{money:10},after:{amount:1000,money:1010}},1000)).toEqual({before:10,after:1010});
  expect(()=>liveZenChange({before:{money:10},after:{amount:1000,money:1011}},1000)).toThrow();
  expect(()=>liveZenChange({before:{},after:{money:1000}},1000)).toThrow();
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

describe('compensation with WCoin and Goblin Points',()=>{
 const account=(id:string,loginName:string)=>({id,loginName});
 test('coin reward needs a known coin and an amount within the limit',()=>{
  expect(readReward({kind:'coins',coinType:'GoblinPoints',amount:'250'})).toEqual({kind:'coins',coinType:'GoblinPoints',amount:250});
  for(const amount of ['0','-5','1.5',String(MAX_COINS+1)])expect(()=>readReward({kind:'coins',coinType:'WCoinC',amount})).toThrow();
  expect(()=>readReward({kind:'coins',coinType:'Zen',amount:'5'})).toThrow();
  expect(rewardLabel({kind:'coins',coinType:'WCoinP',amount:15000})).toBe('15.000 WCoin (P)');
 });
 test('recipients are deduplicated by account, keeping every name that led there',()=>{
  const result=coinRecipients([
   {entry:'Hero',account:account('A1','alpha'),via:'character'},
   {entry:'alpha',account:account('a1','alpha'),via:'account'},
   {entry:'Mage',account:account('B2','beta'),via:'character'},
   {entry:'Nobody',account:null},
   {entry:'Broken',account:null,error:'HTTP 503'},
  ]);
  expect(result.accounts).toEqual([{accountId:'a1',loginName:'alpha',from:['Hero','alpha']},{accountId:'b2',loginName:'beta',from:['Mage']}]);
  expect(result.skipped.map(row=>row.name)).toEqual(['Nobody','Broken']);
  expect(result.skipped[1].message).toBe('HTTP 503');
 });
 test('online accounts come from the live list',()=>{
  expect(onlineAccounts({items:[{account:'alpha',character:'Hero'},{account:null},{character:'x'}]})).toEqual(['alpha']);
 });
 test('review and apply share the operation id; the apply carries the token',()=>{
  const reward={kind:'coins',coinType:'WCoinC',amount:300},target={accountId:'a1',loginName:'alpha'};
  expect(coinRequest(reward,target,'op')).toEqual({loginName:'alpha',accountId:'a1',coinType:'WCoinC',amount:300,operationId:'op',reason:'Compensación Studio',apply:false,confirmationToken:null});
  expect(coinRequest(reward,target,'op',{apply:true,confirmationToken:'t'})).toMatchObject({apply:true,confirmationToken:'t',operationId:'op'});
 });
 test('the reviewed balance must belong to the account and move by exactly the amount',()=>{
  const reward={kind:'coins',coinType:'WCoinC',amount:300},target={accountId:'a1',loginName:'alpha'};
  const side=(balance:number,extra={})=>({accountId:'a1',coinType:'WCoinC',online:true,balance,...extra});
  expect(coinChange({before:side(5),after:side(305)},reward,target)).toEqual({before:5,after:305,online:true});
  expect(()=>coinChange({before:side(5),after:side(306)},reward,target)).toThrow();
  expect(()=>coinChange({before:side(5,{accountId:'b2'}),after:side(305)},reward,target)).toThrow();
  expect(()=>coinChange({before:side(5),after:side(305,{coinType:'WCoinP'})},reward,target)).toThrow();
 });
});

describe('compensation in English',()=>{
 test('the same refusals are available in English and default to Spanish',()=>{
  expect(()=>readReward({kind:'zen',amount:'0'},[],'en')).toThrow('Enter a Zen amount');
  expect(()=>readReward({kind:'zen',amount:'0'})).toThrow('Indica una cantidad');
  expect(()=>readReward({kind:'coins',coinType:'Zen',amount:'5'},[],'en')).toThrow('Choose WCoin');
  expect(compensationRequest({kind:'zen',amount:1000},{...offline('Hero',0),online:true,canUseLive:false},'en').skip).toMatch(/character selection/);
  expect(compensationRequest({kind:'zen',amount:1000},offline('Hero',1999999500),'en').skip).toMatch(/maximum Zen/);
  expect(()=>liveZenChange({before:{},after:{money:1}},1,'en')).toThrow('in-game Zen');
  expect(coinRecipients([{entry:'Nobody',account:null}],'en').skipped[0].message).toContain('No account or character');
 });
});
