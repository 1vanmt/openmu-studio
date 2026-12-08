import {expect,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runCensus,itemHolders,recheckSameId,economySample,createEconomyHistory} from './item-census';

const sword='AAAA0000-0000-0000-0000-000000000001',bless='00000080-000e-000d-0000-000000000000';
const item=(id:string,definitionId:string,extra:any={})=>({id,definitionId,group:definitionId===bless?14:0,number:definitionId===bless?13:0,name:{valueInNeutralLanguage:definitionId===bless?'Jewel of Bless':'Kris'},itemSlot:12,level:9,currentOptions:{excellentOptions:0},advancedOptions:{},...extra});
const exc={currentOptions:{excellentOptions:3,luck:true,skill:true,optionLevel:2},level:13};

function fakeOpenMu(){
 const calls:string[]=[];
 const data:any={
  accounts:[{loginName:'one'},{loginName:'two'}],
  one:{characters:[{name:'Alpha'},{name:'Beta'}]},two:{characters:[{name:'Gamma'}]},
  Alpha:{money:100,vaultMoney:1000,storageIdentity:{vaultId:'v1'},inventory:[item('i1',sword,{...exc,equipped:true}),item('j1',bless)],vault:[item('j2',bless)]},
  Beta:{money:50,vaultMoney:1000,storageIdentity:{vaultId:'v1'},inventory:[item('j3',bless)],vault:[item('j2',bless)]},
  Gamma:{money:7,vaultMoney:20,storageIdentity:{vaultId:'v2'},inventory:[item('i2',sword,exc),item('i1',sword,exc)],vault:[]},
 };
 const call=async(tool:string,args:any)=>{calls.push(tool);
  if(tool==='accounts_search')return {items:data.accounts,total:2};
  if(tool==='accounts_get')return data[args.loginName];
  if(tool==='characters_get'){if(!data[args.characterName])throw new Error('nope');return data[args.characterName];}
  throw new Error(tool);};
 return {call,calls,data};
}

test('reads every character once, counts each Vault once and sums Zen',async()=>{
 const {call}=fakeOpenMu();
 const census=await runCensus(call,{sleep:async()=>{}});
 expect([census.accounts,census.characters,census.zen,census.characterZen,census.vaultZen,census.partial]).toEqual([2,3,1177,157,1020,[]]);
 // j2 sits in the shared Vault of account one and is counted once.
 expect(census.holdings.filter(row=>row.id==='j2').length).toBe(1);
 expect(economySample(census).jewels['Jewel of Bless']).toBe(3);
});

test('flags the same Item id in two places and identical rare Items held by different characters',async()=>{
 const {call}=fakeOpenMu();
 const holders=itemHolders(await runCensus(call,{sleep:async()=>{}}),sword.toLowerCase());
 expect(holders.total).toBe(3);expect(holders.accounts).toBe(2);
 expect(holders.sameId.map(group=>group.map(row=>row.characterName))).toEqual([['Alpha','Gamma']]);
 expect(holders.identical.length).toBe(1);
 expect(holders.holders.find(row=>row.characterName==='Alpha')?.place).toBe('Equipment');
});

test('common Items are never reported as identical copies',async()=>{
 const {call}=fakeOpenMu();
 expect(itemHolders(await runCensus(call,{sleep:async()=>{}}),bless).identical).toEqual([]);
});

test('unreadable characters are listed as partial, not guessed',async()=>{
 const {call,data}=fakeOpenMu();
 data.two.characters.push({name:'Ghost'});
 const census=await runCensus(call,{sleep:async()=>{}});
 expect(census.partial).toEqual(['Personaje Ghost: no se pudo leer (nope).']);
 expect(census.characters).toBe(3);
});

test('an Item that moved during the census is not reported as a copy',async()=>{
 const {call,data}=fakeOpenMu();
 const result=itemHolders(await runCensus(call,{sleep:async()=>{}}),sword.toLowerCase());
 expect(result.sameId.length).toBe(1);
 // Gamma no longer holds i1 when it is read again.
 data.Gamma.inventory=data.Gamma.inventory.filter((item:any)=>item.id!=='i1');
 const checked=await recheckSameId(result,call);
 expect(checked.sameId).toEqual([]);expect(checked.moved.length).toBe(1);
});

test('the same id still in two places stays reported',async()=>{
 const {call}=fakeOpenMu();
 const checked=await recheckSameId(itemHolders(await runCensus(call,{sleep:async()=>{}}),sword.toLowerCase()),call);
 expect(checked.sameId.length).toBe(1);expect(checked.moved).toEqual([]);
});

test('accounts repeated across shifting pages and repeated characters are read once',async()=>{
 const {call,data}=fakeOpenMu();
 data.accounts=[{loginName:'one'},{loginName:'one'},{loginName:'two'}];
 data.two.characters.push({name:'alpha'});
 const census=await runCensus(call,{sleep:async()=>{}});
 expect([census.accounts,census.characters,census.zen]).toEqual([2,3,1177]);
});

test('waits and retries when OpenMU answers 429',async()=>{
 const {call}=fakeOpenMu();let failures=1;const waits:number[]=[];
 const limited=async(tool:string,args:any)=>{if(tool==='characters_get'&&failures-->0)throw new Error('OpenMU 429: ');return call(tool,args);};
 const census=await runCensus(limited,{sleep:async ms=>{waits.push(ms);}});
 expect(census.partial).toEqual([]);expect(census.characters).toBe(3);
 expect(waits).toContain(20_000);
});

test('economy history keeps one sample per hour',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'economy-'));
 try{
  const history=createEconomyHistory(join(dir,'economy.json'));
  const sample=(at:string,zen:number)=>({at,accounts:1,characters:1,zen,jewels:{},partial:false});
  await history.append(sample('2026-12-07T10:00:00Z',1));
  await history.append(sample('2026-12-07T10:30:00Z',2));
  await history.append(sample('2026-12-07T12:00:00Z',3));
  expect((await history.read()).map((row:any)=>row.zen)).toEqual([2,3]);
 }finally{await rm(dir,{recursive:true,force:true});}
});

test('Vault Zen is counted once per account and kept in the economy sample',async()=>{
 const {call}=fakeOpenMu();
 const sample=economySample(await runCensus(call,{sleep:async()=>{}}));
 expect([sample.zen,sample.characterZen,sample.vaultZen]).toEqual([1177,157,1020]);
});

test('an OpenMU without Vault Zen marks the census partial instead of guessing',async()=>{
 const {call,data}=fakeOpenMu();
 delete data.Alpha.vaultMoney;delete data.Beta.vaultMoney;
 const census=await runCensus(call,{sleep:async()=>{}});
 expect([census.zen,census.vaultZen]).toEqual([177,20]);
 expect(census.partial).toEqual(['OpenMU no devolvió el Zen de algún Vault; el total no lo incluye. Actualiza OpenMU.']);
 expect(economySample(census).partial).toBe(true);
});
