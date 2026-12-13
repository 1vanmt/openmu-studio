import {expect,test} from 'bun:test';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runCensus,itemHolders,recheckSameId,economySample,createEconomyHistory,readFailure,loadCensus,saveCensus,validCensus,censusDelay,createCensusScheduler,CENSUS_SCHEDULE,type Census} from './item-census';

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
 expect(census.partial).toEqual(['Personaje Ghost: no se pudo leer (OpenMU devolvió una respuesta que Studio no pudo usar).']);
 expect(census.transientFailures).toBeUndefined();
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

test('failed reads are described in Spanish, never with the raw technical message',async()=>{
 expect(readFailure(new Error('fetch failed'))).toEqual({text:'OpenMU no respondía (¿se estaba reiniciando?)',transient:true});
 expect(readFailure(new Error('OpenMU 429 Too Many Requests')).transient).toBe(true);
 expect(readFailure(new Error('The operation timed out.')).text).toBe('OpenMU tardó demasiado en responder');
 expect(readFailure(new Error('OpenMU 503: unavailable')).transient).toBe(true);
 expect(readFailure(new Error('OpenMU 403 forbidden')).transient).toBe(false);
 expect(readFailure(new Error('Some English stack: at Foo.bar')).text).not.toContain('English');
 const {call}=fakeOpenMu();
 const flaky=async(tool:string,args:any)=>{if(tool==='characters_get'&&args.characterName==='Gamma')throw new Error('ECONNREFUSED 127.0.0.1:8090');return call(tool,args);};
 const census=await runCensus(flaky,{sleep:async()=>{}});
 expect(census.partial).toEqual(['Personaje Gamma: no se pudo leer (OpenMU no respondía (¿se estaba reiniciando?)).']);
 expect(census.partial.join(' ')).not.toContain('ECONNREFUSED');
 expect(census.transientFailures).toBe(1);
});

const sample=(over:Partial<Census>={}):Census=>({at:'2026-12-08T10:00:00.000Z',durationMs:60_000,accounts:1,characters:1,zen:5,characterZen:5,vaultZen:0,partial:[],holdings:[],...over});
const finished=Date.parse('2026-12-08T10:01:00.000Z');

test('a census cut short by a restarting OpenMU is retried after 10 minutes, a complete one after 6 hours',()=>{
 const cut=sample({partial:['x'],transientFailures:2});
 expect(censusDelay(null,0,finished)).toBe(CENSUS_SCHEDULE.firstMs);
 expect(censusDelay(cut,0,finished+1000)).toBe(CENSUS_SCHEDULE.retryMs-1000);
 expect(censusDelay(sample(),0,finished)).toBe(CENSUS_SCHEDULE.intervalMs);
 // permanent failures do not trigger the quick retries
 expect(censusDelay(sample({partial:['x']}),0,finished)).toBe(CENSUS_SCHEDULE.intervalMs);
 // bounded: after three incomplete runs in a row it waits the normal interval
 expect(censusDelay(cut,4,finished)).toBe(CENSUS_SCHEDULE.intervalMs);
 // a run that threw is retried after 10 minutes, also when an older census exists
 expect(censusDelay(sample(),1,finished,true)).toBe(CENSUS_SCHEDULE.retryMs);
 expect(censusDelay(null,1,finished,true)).toBe(CENSUS_SCHEDULE.retryMs);
 expect(censusDelay(null,4,finished,true)).toBe(CENSUS_SCHEDULE.intervalMs);
});

test('the scheduler retries incomplete censuses at most three times, then resumes the normal interval',()=>{
 let current:Census|null=null,clock=finished;const waits:number[]=[];
 const timers={setTimeout:(_fn:()=>void,ms:number)=>{waits.push(ms);return waits.length;},clearTimeout:()=>{}};
 const scheduler=createCensusScheduler({run:async()=>{},current:()=>current,now:()=>clock,timers});
 scheduler.start();
 scheduler.after(false);scheduler.after(false);scheduler.after(false);scheduler.after(false);
 expect(waits).toEqual([CENSUS_SCHEDULE.firstMs,CENSUS_SCHEDULE.retryMs,CENSUS_SCHEDULE.retryMs,CENSUS_SCHEDULE.retryMs,CENSUS_SCHEDULE.intervalMs]);
 current=sample();scheduler.after(true);
 expect(scheduler.failures).toBe(0);
 expect(waits.at(-1)).toBe(CENSUS_SCHEDULE.intervalMs);
});

test('a census too large to save removes the older saved one so it is not shown as latest after a restart',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'studio-census-'));
 const warn=console.warn;console.warn=()=>{};
 try{
  const file=join(folder,'census-latest.json');
  expect(await saveCensus(file,sample())).toBe(true);
  expect(await Bun.file(file).exists()).toBe(true);
  expect(await saveCensus(file,sample({partial:['x'.repeat(17*1024*1024)]}))).toBe(false);
  expect(await Bun.file(file).exists()).toBe(false);
  expect(await loadCensus(file)).toBeNull();
 }finally{console.warn=warn;await rm(folder,{recursive:true,force:true});}
});

test('the last census is saved and restored after a Studio restart; a damaged file is set aside',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'studio-census-'));
 try{
  const file=join(folder,'census-latest.json');
  expect(await loadCensus(file)).toBeNull();
  const saved=sample({partial:['Cuenta a: no se pudo leer (x).'],transientFailures:1});
  expect(await saveCensus(file,saved)).toBe(true);
  expect(await loadCensus(file)).toEqual(saved);
  expect(validCensus({...saved,zen:-1})).toBe(false);
  expect(validCensus({...saved,holdings:[{id:1}]})).toBe(false);
  await Bun.write(file,'{"schemaVersion":1,"census":{"at":"nope"}}');
  expect(await loadCensus(file)).toBeNull();
  expect(await Bun.file(file+'.corrupt').exists()).toBe(true);
 }finally{await rm(folder,{recursive:true,force:true});}
});
