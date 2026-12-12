import {describe,expect,test} from 'bun:test';
import {cashShopCoinCommand,studioCashShopCoins,verifyCoinChange} from './studio-cash-shop-coins';
import {readCoinAdjustment,coinAdjustmentRequest,COIN_LIMIT} from './public/studio/cash-shop-coins-model.js';
import {recoveryRequest,verifyOperationSaved} from './operation-reconciliation';

const accountId='0b8c1a52-7e2d-4c1f-9a51-2f4b7e9d1c00',operationId='4f0e7c1a-2b3d-4e5f-8a9b-0c1d2e3f4a5b',token='a'.repeat(64);
const base={loginName:'tester',accountId,coinType:'WCoinC',amount:500,operationId,reason:null,apply:false,confirmationToken:null};
const request=(cookie='OpenMU.AdminPanel.Auth=example; studio_session=not-forwarded',host='127.0.0.1:8091')=>new Request('http://'+host+'/api/studio-cash-shop/coins',{method:'POST',headers:{host,cookie}});
const state=(balance:number,online=false)=>({accountId,loginName:'tester',coinType:'WCoinC',online,serverId:online?0:null,balance});
const reply=(status:number,body:any)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}});
const later=()=>new Date(Date.now()+240_000).toISOString();

describe('coin command',()=>{
 test('accepts an exact account, known coin, nonzero signed amount and normalizes ids',()=>{
  const command=cashShopCoinCommand({...base,accountId:accountId.toUpperCase(),amount:-20,reason:'  refund  '});
  expect(command).toEqual({...base,amount:-20,reason:'refund'});
 });
 test('refuses unknown keys, coins, zero, overflow and token mismatches',()=>{
  for(const bad of [{...base,extra:1},{...base,coinType:'Zen'},{...base,amount:0},{...base,amount:2147483648},{...base,amount:1.5},
   {...base,accountId:'00000000-0000-0000-0000-000000000000'},{...base,apply:true},{...base,confirmationToken:token},{...base,loginName:'a\u0000b'},{...base,reason:'x'.repeat(201)}])
   expect(()=>cashShopCoinCommand(bad)).toThrow();
  expect(cashShopCoinCommand({...base,apply:true,confirmationToken:token}).confirmationToken).toBe(token);
 });
});

describe('coin bridge',()=>{
 test('reviews through the OpenMU cookie only, offline balance moves by exactly the amount',async()=>{
  const calls:any[]=[];
  const result:any=await studioCashShopCoins(request(),cashShopCoinCommand(base),async(url:any,init:any)=>{calls.push([String(url),init]);return reply(200,{change:{before:state(100),after:state(600)},confirmationToken:token,expiresAt:later()});});
  expect(result.before.balance).toBe(100);expect(result.after.balance).toBe(600);expect(result.confirmationToken).toBe(token);
  expect(calls[0][0]).toBe('http://127.0.0.1:8090/api/studio-cash-shop/coins');
  expect(calls[0][1].headers.Cookie).toBe('OpenMU.AdminPanel.Auth=example');
  expect(JSON.parse(calls[0][1].body)).toEqual(base);
 });
 test('applies for an online account and reports the live change',async()=>{
  const command=cashShopCoinCommand({...base,apply:true,confirmationToken:token});
  const result:any=await studioCashShopCoins(request(),command,async()=>reply(200,{status:'applied',change:{before:state(100,true),after:state(600,true)},historyRecorded:true}));
  expect(result).toMatchObject({status:'applied',before:{online:true,balance:100},after:{balance:600},historyRecorded:true,saved:true});
  // The game server applied the grant in memory but could not save it yet: Studio passes that on.
  const unsaved:any=await studioCashShopCoins(request(),command,async()=>reply(200,{status:'applied',change:{before:state(100,true),after:state(600,true)},historyRecorded:true,saved:false,persistence:'applied in memory, not yet saved'}));
  expect(unsaved.saved).toBe(false);
 });
 test('a balance that changed after the review is refused as a conflict, nothing applied',async()=>{
  const command=cashShopCoinCommand({...base,apply:true,confirmationToken:token});
  const error:any=await studioCashShopCoins(request(),command,async()=>reply(409,{error:'The live balance changed after the review.'})).catch(e=>e);
  expect(error.status).toBe(409);expect(error.message).toMatch(/cambió/);
 });
 test('an answer that moves a different amount, account or coin is uncertain',async()=>{
  for(const change of [{before:state(100),after:state(601)},{before:state(100),after:{...state(600),coinType:'WCoinP'}},{before:{...state(100),accountId:operationId},after:state(600)},{before:state(100),after:state(600,true)}]){
   const error:any=await studioCashShopCoins(request(),cashShopCoinCommand(base),async()=>reply(200,{change,confirmationToken:token,expiresAt:later()})).catch(e=>e);
   expect(error.status).toBe(503);
  }
 });
 test('caps: a balance outside 0..int max is never accepted',()=>{
  const command=cashShopCoinCommand({...base,amount:-200});
  expect(()=>verifyCoinChange({change:{before:state(100),after:state(-100)}},command)).toThrow();
  expect(()=>verifyCoinChange({change:{before:state(COIN_LIMIT),after:state(COIN_LIMIT+500)}},cashShopCoinCommand(base))).toThrow();
 });
 test('needs the OpenMU Administrator cookie and a loopback host',async()=>{
  const fetcher=async()=>reply(200,{});
  expect((await studioCashShopCoins(request('studio_session=x'),cashShopCoinCommand(base),fetcher).catch(e=>e)).status).toBe(428);
  expect((await studioCashShopCoins(request(undefined,'example.com:8091'),cashShopCoinCommand(base),fetcher).catch(e=>e)).status).toBe(403);
  expect((await studioCashShopCoins(request(),cashShopCoinCommand(base),async()=>reply(403,{})).catch(e=>e)).status).toBe(428);
 });
});

describe('Cash Shop page adjustment',()=>{
 const balances={wCoinC:5000,wCoinP:0,goblinPoints:2147483600};
 test('reads signed whole amounts and keeps the balance inside its limits',()=>{
  expect(readCoinAdjustment({coinType:'WCoinC',amount:'-1.000',reason:' fix '},balances)).toEqual({coinType:'WCoinC',amount:-1000,reason:'fix'});
  expect(readCoinAdjustment({coinType:'WCoinP',amount:'+25',reason:''},balances)).toEqual({coinType:'WCoinP',amount:25,reason:null});
  expect(()=>readCoinAdjustment({coinType:'WCoinC',amount:'-5001'},balances)).toThrow('range');
  expect(()=>readCoinAdjustment({coinType:'GoblinPoints',amount:'48'},balances)).toThrow('range');
  for(const amount of ['0','abc','1.5e3','',String(COIN_LIMIT+1)])expect(()=>readCoinAdjustment({coinType:'WCoinC',amount},balances)).toThrow('amount');
  expect(()=>readCoinAdjustment({coinType:'Zen',amount:'1'},balances)).toThrow('coin');
 });
 test('builds the exact request for the selected account',()=>{
  const adjustment=readCoinAdjustment({coinType:'WCoinC',amount:'5'},balances);
  expect(coinAdjustmentRequest({loginName:'tester',accountId:accountId.toUpperCase()},adjustment,operationId)).toEqual({...base,amount:5});
  expect(cashShopCoinCommand(coinAdjustmentRequest({loginName:'tester',accountId},adjustment,operationId,{apply:true,confirmationToken:token})).apply).toBe(true);
 });
});

describe('online Zen operations',()=>{
 test('keep only the amount in the recovery record',()=>{
  expect(recoveryRequest({action:'zen',characterName:'Hero',amount:1000,tool:'players_add_money'})).toEqual({action:'zen',characterName:'Hero',amount:1000});
 });
 test('resolve as a confirmed live receipt only for the same live identity',async()=>{
  const identity={accountName:'tester',accountId,characterName:'Hero',characterId:operationId};
  const receipt:any={status:'applied',scope:'items',request:{action:'zen',characterName:'Hero',amount:1000},review:{},identity,proof:{legacyLive:true}};
  const snapshot={attributes:[],attributesTotal:0,learnedSkills:[],learnedSkillsTotal:0,questStates:[],questStatesTotal:0};
  let live:any={characterId:operationId,account:'tester',character:'Hero'};
  const call=async(tool:string,args:any)=>{
   if(tool==='accounts_get')return {id:accountId,loginName:'tester',characters:[{id:operationId,name:'Hero'}]};
   if(tool==='characters_get'&&args.management)return {schemaVersion:1,identity,character:{id:operationId,name:'Hero'},online:true,accountOnline:true,snapshot};
   if(tool==='characters_get')return {online:true,character:{id:operationId,name:'Hero'},inventory:[],inventoryTotal:0,vault:null,vaultTotal:null};
   if(tool==='players_get')return {player:live};
   throw new Error(tool);
  };
  expect(await verifyOperationSaved(receipt,call)).toBe('receipt_confirmed_live');
  live={...live,characterId:accountId};
  expect(await verifyOperationSaved(receipt,call).catch(e=>e)).toBeInstanceOf(Error);
 });
});
