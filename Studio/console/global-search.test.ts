import {expect,test} from 'bun:test';
import {globalSearch,searchQuery} from './global-search';
import {searchEntries,searchNotice} from './public/studio/global-search-model.js';

const accounts:Record<string,any>={
 qaone:{loginName:'qaone',online:true,characters:[
  {name:'BladeQa',characterClass:{valueInNeutralLanguage:'Blade Knight'},attributes:[{name:'Level',value:220}]},
  {name:'Other',characterClass:'Dark Wizard||de=x',attributes:[]},
 ]},
 qablade:{loginName:'qablade',online:false,characters:[{name:'QaBladeElf',characterClass:'Fairy Elf',attributes:[{name:'Level',value:5}]}]},
};
function fakeCall(log:string[]){
 return async(tool:string,args:any)=>{
  log.push(tool+':'+JSON.stringify(args));
  if(tool==='accounts_search')return {items:[{id:'a1',loginName:'qaone',state:'Normal'},{id:'a2',loginName:'qablade',state:'TemporarilyBanned'}],total:2};
  if(tool==='accounts_get')return accounts[args.loginName];
  throw new Error('unexpected '+tool);
 };
}
const items=async()=>[{name:'Blade',group:0,number:2},{name:'Lighting Sword',group:0,number:3},{name:'Sword of Destruction',group:0,number:31},{name:'Bládé Guard',group:5,number:9}];

test('short queries do not reach OpenMU',async()=>{
 const log:string[]=[];
 expect(searchQuery(' a ')).toBe('');
 expect(searchQuery('x'.repeat(80)).length).toBe(60);
 const result=await globalSearch('b',fakeCall(log),items);
 expect(result.accounts).toEqual([]);
 expect(log).toEqual([]);
});

test('finds characters by name, accounts and Items, ranking prefix matches first',async()=>{
 const log:string[]=[];
 const result=await globalSearch('blade',fakeCall(log),items);
 expect(log[0]).toBe('accounts_search:{"text":"blade","offset":0,"limit":30}');
 expect(log.filter(entry=>entry.startsWith('accounts_get')).length).toBe(2);
 expect(result.characters.map(c=>c.name)).toEqual(['BladeQa','QaBladeElf']);
 expect(result.characters[0]).toEqual({name:'BladeQa',accountName:'qaone',className:'Blade Knight',level:220,online:true});
 expect(result.items.map(i=>i.code)).toEqual(['0/2','5/9']);
 expect(result.accounts.map(a=>a.loginName)).toEqual(['qaone','qablade']);
});

test('a failing account read or catalog does not break the rest',async()=>{
 const call=async(tool:string,args:any)=>{
  if(tool==='accounts_search')return {items:[{id:'a1',loginName:'qaone',state:'Normal'},{id:'a2',loginName:'qablade',state:'Normal'}],total:2};
  if(args.loginName==='qaone')throw new Error('gone');
  return accounts[args.loginName];
 };
 const result=await globalSearch('qa',call,async()=>{throw new Error('catalog down');});
 expect(result.characters.map(c=>c.name)).toEqual(['QaBladeElf']);
 expect(result.items).toEqual([]);
});

test('rows link to Studio pages with encoded parameters',async()=>{
 const result=await globalSearch('blade',fakeCall([]),items);
 const rows=searchEntries(result,'es');
 expect(rows.map(r=>r.kind)).toEqual(['character','character','account','account','item','item']);
 expect(rows[0].href).toBe('/studio/character/?account=qaone&name=BladeQa');
 expect(rows[0].detail).toBe('Blade Knight · Level 220 · cuenta qaone · en línea');
 expect(rows[3].href).toBe('/studio/?account=qablade&accountId=a2');
 expect(rows[3].detail).toBe('Cuenta · Bloqueo temporal');
 expect(rows[4].href).toBe('/studio/definitions/?item=0%2F2');
 expect(searchEntries({characters:[{name:'x'}],items:[{name:'bad',code:'../x'}]})).toEqual([]);
 expect(searchEntries(null)).toEqual([]);
});

test('a character is found even when its account is far down a long list of login matches',async()=>{
 // 40 accounts match "qa" by login name; the account that matched only through its character name sorts last.
 const logins=Array.from({length:40},(_,i)=>({id:'a'+i,loginName:'qa'+String(i).padStart(2,'0'),state:'Normal'}));
 const hidden={id:'z',loginName:'zzplayer',state:'Normal'};
 const reads:string[]=[];
 const call=async(tool:string,args:any)=>{
  if(tool==='accounts_search')return {items:[...logins.slice(0,29),hidden],total:41};
  reads.push(args.loginName);
  return args.loginName==='zzplayer'?{loginName:'zzplayer',online:false,characters:[{name:'QaHunter',characterClass:'Fairy Elf',attributes:[{name:'Level',value:99}]}]}:{loginName:args.loginName,characters:[]};
 };
 const result=await globalSearch('qa',call,items);
 expect(result.characters.map(c=>c.name)).toEqual(['QaHunter']);
 // accounts matched only by a character name are read first and the reads stay bounded
 expect(reads[0]).toBe('zzplayer');
 expect(reads.length).toBe(8);
 expect(result.charactersComplete).toBe(false);
 expect(searchNotice(result,'es')).toContain('puede faltar algún personaje');
});

test('a complete search says nothing; a failed catalog or search is reported, not shown as no results',async()=>{
 const complete=await globalSearch('blade',fakeCall([]),items);
 expect(complete.charactersComplete).toBe(true);
 expect(searchNotice(complete,'es')).toBe('');
 const noCatalog=await globalSearch('blade',fakeCall([]),async()=>{throw new Error('down');});
 expect(noCatalog.itemsUnavailable).toBe(true);
 expect(searchNotice(noCatalog,'en')).toContain('Item catalog did not answer');
 await expect(globalSearch('blade',async()=>{throw new Error('OpenMU 503');},items)).rejects.toThrow('OpenMU 503');
 expect(searchNotice(null,'es',503)).toContain('OpenMU no respondió');
 expect(searchNotice(null,'en',0)).toContain('Search failed');
 expect(searchNotice(null,'es',428)).toContain('Inicia sesión');
});
