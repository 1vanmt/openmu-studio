import {expect,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runCensus,itemHolders,economySample,createEconomyHistory} from './item-census';

const sword='AAAA0000-0000-0000-0000-000000000001',bless='00000080-000e-000d-0000-000000000000';
const item=(id:string,definitionId:string,extra:any={})=>({id,definitionId,group:definitionId===bless?14:0,number:definitionId===bless?13:0,name:{valueInNeutralLanguage:definitionId===bless?'Jewel of Bless':'Kris'},itemSlot:12,level:9,currentOptions:{excellentOptions:0},advancedOptions:{},...extra});
const exc={currentOptions:{excellentOptions:3,luck:true,skill:true,optionLevel:2},level:13};

function fakeOpenMu(){
 const calls:string[]=[];
 const data:any={
  accounts:[{loginName:'one'},{loginName:'two'}],
  one:{characters:[{name:'Alpha'},{name:'Beta'}]},two:{characters:[{name:'Gamma'}]},
  Alpha:{money:100,storageIdentity:{vaultId:'v1'},inventory:[item('i1',sword,{...exc,equipped:true}),item('j1',bless)],vault:[item('j2',bless)]},
  Beta:{money:50,storageIdentity:{vaultId:'v1'},inventory:[item('j3',bless)],vault:[item('j2',bless)]},
  Gamma:{money:7,storageIdentity:{vaultId:'v2'},inventory:[item('i2',sword,exc),item('i1',sword,exc)],vault:[]},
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
 expect([census.accounts,census.characters,census.zen,census.partial]).toEqual([2,3,157,[]]);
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
