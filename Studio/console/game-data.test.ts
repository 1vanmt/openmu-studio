import {describe,expect,test} from 'bun:test';
import {prepareWorld,readWorld,readWorldState,verifyWorldApplied,worldActions,worldPreview} from './world-management';
import {createWorldBridge,worldRoutes} from './world-bridge';
import {readFileSync} from 'node:fs';
import {recoveryLocation} from './public/studio/operation-recovery.js';
import {gameDataWarningLines,gameDataWarnings} from './public/studio/game-data-model.js';
import {requestKeys} from './operation-reconciliation';
import {editorBody,gameDataDiff,gameDataKinds,gameDataRequest,gameDataValues,verifyGameDataPreview,verifyGameDataRead,verifySavedGameData} from './public/studio/game-data-model.js';
import {readForm,renderDrops,renderMonsterEditor,renderReview,renderRulesEditor,renderWarpEditor} from './public/studio/game-data-view.js';
import {verifySavedWorld} from './public/studio/management-model.js';
import {worldTarget} from './public/studio/world-model.js';
import {renderEventDirectory,verifyEventDirectory,eventFilters} from './public/studio/world-events.js';
import {editableEventSchedule} from './public/studio/world-event-schedule.js';

const cfg='11111111-1111-4111-8111-111111111111',monster='22222222-2222-4222-8222-222222222222',gate='33333333-3333-4333-8333-333333333333',warp='44444444-4444-4444-8444-444444444444';
const fp='a'.repeat(64),fp2='b'.repeat(64);
const monsterValues=()=>({moveRange:3,attackRange:1,viewRange:5,moveDelayMilliseconds:400,attackDelayMilliseconds:1600,maximumItemDrops:1,
 level:4,maximumHealth:60,minimumDamage:10,maximumDamage:13,defense:6,attackRate:28,defenseRate:6,
 iceResistance:null,poisonResistance:null,lightningResistance:null,fireResistance:null,earthResistance:null,windResistance:null,waterResistance:null});
const monsterState=(values=monsterValues(),fingerprint=fp)=>{
 const {moveRange,attackRange,viewRange,moveDelayMilliseconds,attackDelayMilliseconds,maximumItemDrops,...stats}=values;
 return {id:monster,number:3,name:'Spider',objectKind:'Monster',moveRange,attackRange,viewRange,moveDelayMilliseconds,attackDelayMilliseconds,maximumItemDrops,
  stats:Object.fromEntries(Object.entries(stats).filter(([,v])=>v!==null)),stateFingerprint:fingerprint};
};
const ruleValues=()=>({maximumLevel:400,maximumMasterLevel:200,minimumMonsterLevelForMasterExperience:95,preventExperienceOverflow:false,maximumCharactersPerAccount:5,
 maximumPartySize:5,maximumLetters:50,letterSendPrice:1000,infoRange:12,recoveryIntervalMilliseconds:3000,maximumInventoryMoney:2000000000,maximumVaultMoney:2000000000,
 clampMoneyOnPickup:false,shouldDropMoney:true,itemDropSeconds:60,maximumItemOptionLevelDrop:3,excellentItemDropLevelDelta:25,excellentDropLevelBonus:0,ancientDropLevelBonus:0,
 areaSkillHitsPlayer:false,duelMaximumScore:10,duelEntranceFee:30000,duelMinimumCharacterLevel:30,duelMaximumSpectators:10});

describe('game data contract',()=>{
 test('every kind has a fixed GET read and a POST change route on OpenMU',()=>{
  for(const kind of Object.values(gameDataKinds)){
   expect(worldRoutes['game_data_'+kind]).toEqual({path:'game-data/'+kind,method:'GET'});
   expect(worldRoutes['game_data_'+kind+'_change']).toEqual({path:'game-data/'+kind,method:'POST'});
  }
  expect(worldRoutes.game_data_warps).toEqual({path:'game-data-lists/warps',method:'GET'});
  expect(worldRoutes.game_data_exit_gates).toEqual({path:'game-data-lists/exit-gates',method:'GET'});
  for(const action of Object.keys(gameDataKinds)){expect(worldActions.has(action)).toBe(true);expect(requestKeys[action]).toEqual(['configurationId','targetId','expectedStateFingerprint','values']);}
 });
 test('a Monster review goes to OpenMU with exactly the checked values',()=>{
  const body={action:'worldMonster',configurationId:cfg,targetId:monster.toUpperCase(),expectedStateFingerprint:fp,values:monsterValues()};
  const prepared=prepareWorld(body);
  expect(prepared.tool).toBe('game_data_monster_change');
  expect(prepared.args).toEqual({configurationId:cfg,targetId:monster,expectedStateFingerprint:fp,values:monsterValues()});
  expect(prepared.target).toBe(monster);
  expect(worldTarget(body)).toBe(monster);
 });
 test('Monster bounds come from the data model: byte Levels, single precision, ordered damage',()=>{
  const ok=monsterValues();
  expect(gameDataValues('worldMonster',ok)).toEqual(ok);
  for(const [key,value] of [['level',256],['maximumHealth',0],['moveRange',256],['attackDelayMilliseconds',60001],['fireResistance',-1],['defense',Number.NaN],['level','4']])
   expect(()=>gameDataValues('worldMonster',{...ok,[key]:value})).toThrow();
  expect(()=>gameDataValues('worldMonster',{...ok,minimumDamage:20,maximumDamage:13})).toThrow('mínimo');
  expect(()=>gameDataValues('worldMonster',{...ok,defense:0.1})).toThrow('precisión');
  expect(()=>gameDataValues('worldMonster',{...ok,surprise:1})).toThrow('no permitidos');
  const {level,...missing}=ok;expect(()=>gameDataValues('worldMonster',missing)).toThrow();
 });
 test('game rules: characters and Party stay within the Season 6 client, duel Level within maximum Level',()=>{
  expect(gameDataValues('worldGameRules',ruleValues())).toEqual(ruleValues());
  for(const [key,value] of [['maximumCharactersPerAccount',6],['maximumPartySize',0],['maximumItemOptionLevelDrop',5],['maximumLevel',0],['shouldDropMoney','yes'],['duelMinimumCharacterLevel',401]])
   expect(()=>gameDataValues('worldGameRules',{...ruleValues(),[key]:value})).toThrow();
  const {duelMaximumScore,duelEntranceFee,duelMinimumCharacterLevel,duelMaximumSpectators,...noDuel}=ruleValues();
  expect(gameDataValues('worldGameRules',noDuel)).toEqual(noDuel);
  expect(()=>gameDataValues('worldGameRules',{...noDuel,duelMaximumScore})).toThrow();
  expect(()=>gameDataRequest({action:'worldGameRules',configurationId:cfg,targetId:monster,expectedStateFingerprint:fp,values:ruleValues()})).toThrow('configuración activa');
 });
 test('Warps: create needs no fingerprint, edits and removals need the read one',()=>{
  const values={mode:'create',index:120,name:' Lorencia Bar ',zen:2000,levelRequirement:10,gateId:gate.toUpperCase()};
  expect(gameDataRequest({action:'worldWarpEntry',configurationId:cfg,targetId:warp,expectedStateFingerprint:null,values}).values).toEqual({mode:'create',index:120,name:'Lorencia Bar',zen:2000,levelRequirement:10,gateId:gate});
  expect(()=>gameDataRequest({action:'worldWarpEntry',configurationId:cfg,targetId:warp,expectedStateFingerprint:fp,values})).toThrow();
  expect(()=>gameDataRequest({action:'worldWarpEntry',configurationId:cfg,targetId:warp,expectedStateFingerprint:null,values:{mode:'remove'}})).toThrow();
  expect(gameDataRequest({action:'worldWarpEntry',configurationId:cfg,targetId:warp,expectedStateFingerprint:fp,values:{mode:'remove'}}).values).toEqual({mode:'remove'});
  for(const name of ['','a||b','x\u0007','x'.repeat(101)])expect(()=>gameDataValues('worldWarpEntry',{...values,name})).toThrow();
  expect(()=>gameDataValues('worldWarpEntry',{...values,gateId:'00000000-0000-0000-0000-000000000000'})).toThrow();
 });
 test('Gates, Drop groups and Item drop Levels',()=>{
  expect(gameDataValues('worldExitGate',{x1:10,y1:10,x2:12,y2:12,direction:3})).toEqual({x1:10,y1:10,x2:12,y2:12,direction:3});
  expect(()=>gameDataValues('worldExitGate',{x1:12,y1:10,x2:10,y2:12,direction:3})).toThrow('Ordena');
  expect(()=>gameDataValues('worldExitGate',{x1:10,y1:10,x2:12,y2:12,direction:9})).toThrow();
  expect(gameDataValues('worldEnterGate',{levelRequirement:80,targetGateId:gate})).toEqual({levelRequirement:80,targetGateId:gate});
  expect(gameDataValues('worldDropGroupRemoval',{mode:'unlink',ownerKind:'map',ownerId:gate})).toEqual({mode:'unlink',ownerKind:'map',ownerId:gate});
  expect(()=>gameDataValues('worldDropGroupRemoval',{mode:'unlink',ownerKind:'quest',ownerId:gate})).toThrow();
  expect(()=>gameDataValues('worldDropGroupRemoval',{mode:'delete',ownerKind:'map'})).toThrow();
  expect(gameDataValues('worldItemDropLevel',{dropLevel:40,maximumDropLevel:null})).toEqual({dropLevel:40,maximumDropLevel:null});
  expect(()=>gameDataValues('worldItemDropLevel',{dropLevel:40,maximumDropLevel:39})).toThrow();
 });
 test('the review must start from the read state and end in exactly the requested values',()=>{
  const values={...monsterValues(),maximumHealth:80};
  const body={action:'worldMonster',configurationId:cfg,targetId:monster,expectedStateFingerprint:fp,values};
  const before=monsterState(),after=monsterState(values,fp2);
  expect(verifyGameDataPreview({before,after},body)).toBe(true);
  expect(()=>verifyGameDataPreview({before:monsterState(monsterValues(),fp2),after},body)).toThrow('estado leído');
  expect(()=>verifyGameDataPreview({before,after:monsterState({...values,maximumHealth:81},fp2)},body)).toThrow('formulario');
  expect(()=>verifyGameDataPreview({before,after:{...after,id:warp}},body)).toThrow();
  const preview=worldPreview({confirmationToken:'t',configurationId:cfg,action:'worldMonster',targetId:monster,restartRequired:true,loadedValuesVerified:false,change:{before,after}},body);
  expect(preview.after).toEqual(after);
  expect(()=>worldPreview({confirmationToken:'t',configurationId:cfg,action:'worldMonster',targetId:warp,restartRequired:true,loadedValuesVerified:false,change:{before,after}},body)).toThrow('destino');
  const applied={configurationId:cfg,action:'worldMonster',targetId:monster,restartRequired:true,loadedValuesVerified:false,change:{before,after}};
  const review={...applied,confirmationToken:'t'};
  expect(verifyWorldApplied(applied,review,prepareWorld(body).args)).toBe(true);
  expect(()=>verifyWorldApplied({...applied,change:{before,after:monsterState({...values,maximumHealth:90},fp2)}},review,prepareWorld(body).args)).toThrow();
 });
 test('a removed Warp reviews to nothing and saved reads must match the review exactly',()=>{
  const before={id:warp,index:1,name:'Arena',zen:2000,levelRequirement:50,gateId:gate,stateFingerprint:fp};
  const body={action:'worldWarpEntry',configurationId:cfg,targetId:warp,expectedStateFingerprint:fp,values:{mode:'remove'}};
  expect(verifyGameDataPreview({before,after:null},body)).toBe(true);
  expect(()=>verifyGameDataPreview({before,after:{...before,stateFingerprint:fp2}},body)).toThrow();
  expect(verifySavedGameData(null,null,{targetId:warp})).toBe(true);
  expect(()=>verifySavedGameData(before,null,{targetId:warp})).toThrow('No repitas');
  const scope={configurationId:cfg,action:'worldWarpEntry',targetId:warp};
  expect(verifySavedWorld({...scope,state:null},{...scope,after:null},{...body})).toBe(true);
  expect(()=>verifySavedWorld({...scope,state:before},{...scope,after:null},{...body})).toThrow('No repitas');
  expect(()=>verifySavedWorld({...scope,targetId:monster,state:null},{...scope,after:null},{...body})).toThrow();
 });
 test('reads are scoped to one object and verified before reaching the page',async()=>{
  const query=new URLSearchParams({configurationId:cfg,targetId:monster});
  const state=monsterState();
  const read=await readWorld('game-data/monster',query,async(tool,args)=>{expect(tool).toBe('game_data_monster');expect(args).toEqual({configurationId:cfg,targetId:monster});return {configurationId:cfg,action:'worldMonster',targetId:monster,state,spawns:[]};});
  expect(read.state).toEqual(state);
  await expect(readWorld('game-data/monster',query,async()=>({configurationId:cfg,action:'worldMonster',targetId:warp,state}))).rejects.toThrow('no confirmó');
  await expect(readWorld('game-data/monster',query,async()=>({configurationId:cfg,action:'worldMonster',targetId:monster,state:{...state,id:warp}}))).rejects.toThrow('no confirmó');
  await expect(readWorld('game-data/unknown',query,async()=>{throw new Error('must not call');})).rejects.toThrow();
  await expect(readWorld('game-data/monster',new URLSearchParams(query+'&extra=1'),async()=>{throw new Error('must not call');})).rejects.toThrow();
  const saved=await readWorldState(async(tool)=>{expect(tool).toBe('game_data_warp');return {configurationId:cfg,action:'worldWarpEntry',targetId:warp,state:null};},{configurationId:cfg,action:'worldWarpEntry',targetId:warp});
  expect(saved).toEqual({configurationId:cfg,action:'worldWarpEntry',targetId:warp,state:null});
  expect(()=>verifyGameDataRead({configurationId:cfg,action:'worldMonster',targetId:monster},{configurationId:cfg,action:'worldMonster',targetId:monster})).toThrow();
 });
 test('editor bodies carry the read fingerprint; game rules always target the configuration',()=>{
  expect(editorBody('worldMonster',cfg,{targetId:monster,state:{stateFingerprint:fp}},{})).toEqual({action:'worldMonster',configurationId:cfg,targetId:monster,expectedStateFingerprint:fp,values:{}});
  expect(editorBody('worldGameRules',cfg,{targetId:monster,state:{stateFingerprint:fp}},{}).targetId).toBe(cfg);
  expect(editorBody('worldWarpEntry',cfg,{targetId:warp,state:null},{}).expectedStateFingerprint).toBeNull();
 });
});

describe('review fixes',()=>{
 test('Monster delays drive AI timers: 0 and a few ms are refused, null keeps the saved value',()=>{
  const ok=monsterValues();
  for(const [key,value] of [['attackDelayMilliseconds',0],['attackDelayMilliseconds',999],['moveDelayMilliseconds',1],['moveDelayMilliseconds',399]])
   expect(()=>gameDataValues('worldMonster',{...ok,[key]:value})).toThrow();
  const kept={...ok,attackDelayMilliseconds:null,moveDelayMilliseconds:null};
  expect(gameDataValues('worldMonster',kept)).toEqual(kept);
  expect(()=>gameDataValues('worldMonster',{...ok,maximumItemDrops:null})).toThrow();
  const before=monsterState(),after=monsterState({...ok,attackDelayMilliseconds:0,maximumHealth:99},fp2);
  expect(verifyGameDataPreview({before,after},{action:'worldMonster',configurationId:cfg,targetId:monster,expectedStateFingerprint:fp,values:{...kept,maximumHealth:99}})).toBe(true);
 });
 test('the info range stays near the client view range and Party size mentions the restart',()=>{
  expect(()=>gameDataValues('worldGameRules',{...ruleValues(),infoRange:21})).toThrow();
  expect(gameDataValues('worldGameRules',{...ruleValues(),infoRange:20}).infoRange).toBe(20);
  expect(renderRulesEditor({state:{...ruleValues(),duel:null}},(a:string,b:string)=>b,false)).toContain('needs a restart');
 });
 test('a saved info range above 20 is kept (sent as null) instead of failing the whole Rules form',()=>{
  const kept={...ruleValues(),infoRange:null};
  expect(gameDataValues('worldGameRules',kept).infoRange).toBeNull();
  expect(()=>gameDataValues('worldGameRules',{...ruleValues(),infoRange:30})).toThrow();
  expect(()=>gameDataValues('worldGameRules',{...ruleValues(),maximumLetters:null})).toThrow();
  const {duelMaximumScore,duelEntranceFee,duelMinimumCharacterLevel,duelMaximumSpectators,...rules}=ruleValues();
  const state=(values:any,fingerprint:string)=>({id:cfg,...values,duel:{maximumScore:duelMaximumScore,entranceFee:duelEntranceFee,minimumCharacterLevel:duelMinimumCharacterLevel,maximumSpectators:duelMaximumSpectators},stateFingerprint:fingerprint});
  const before=state({...rules,infoRange:30},fp),after=state({...rules,infoRange:30,maximumLetters:51},fp2);
  const body={action:'worldGameRules',configurationId:cfg,targetId:cfg,expectedStateFingerprint:fp,values:{...kept,maximumLetters:51}};
  expect(verifyGameDataPreview({before,after},body)).toBe(true);
  // The editor marks the field as kept and widens its bounds so the browser accepts the saved value.
  const html=renderRulesEditor({state:{...rules,infoRange:30,duel:null}},(a:string,b:string)=>b,false);
  expect(html).toMatch(/name="infoRange"[^>]*data-gd-keep="30"[^>]*max="30"/);
  expect(html).toContain('saved 30: kept unless you change it');
 });
 test('readForm keeps typed values and sends unchanged kept fields as null',()=>{
  const input=(name:string,value:string,gdType:string,gdKeep?:string)=>({name,value,checked:false,dataset:{gdType,...(gdKeep===undefined?{}:{gdKeep})}});
  const form={querySelectorAll:()=>[input('infoRange','30','integer','30'),input('maximumLetters','51','integer'),input('maximumDropLevel','','nullable-number'),
   {name:'shouldDropMoney',value:'on',checked:true,dataset:{gdType:'boolean'}},input('attackDelayMilliseconds','1200','integer','1600')]};
  expect(readForm(form)).toEqual({infoRange:null,maximumLetters:51,maximumDropLevel:null,shouldDropMoney:true,attackDelayMilliseconds:1200});
 });
 test('OpenMU refusal reasons reach the admin for every game data route',async()=>{
  const request=new Request('http://127.0.0.1:8091/api/x',{headers:{host:'127.0.0.1:8091',cookie:'OpenMU.AdminPanel.Auth=abc123'}});
  for(const tool of ['game_data_monster_change','game_data_exit_gates','game_data_item-drop-level_change','game_data_warps']){
   const bridge=createWorldBridge(request,(async()=>new Response(JSON.stringify({error:'The arrival area overlaps an entrance Gate.'}),{status:400,headers:{'Content-Type':'application/json'}})) as unknown as typeof fetch);
   const error=await bridge.invoke(tool,{}).then(()=>null,(failure:Error)=>failure);
   expect(error?.message).toContain('overlaps an entrance Gate');
  }
 });
 test('Studio serves only files that exist and recovery opens the editor that made the change',()=>{
  const server=readFileSync(new URL('./server.ts',import.meta.url),'utf8');
  expect(server).not.toContain('game-data-review.js');expect(server).not.toContain('rules-editor.js');
  for(const file of ['game-data.html','game-data-app.js','game-data-model.js','game-data-view.js','game-data.css'])expect(readFileSync(new URL('./public/studio/'+file,import.meta.url),'utf8').length).toBeGreaterThan(0);
  expect(recoveryLocation({scope:'world',request:{action:'worldGameRules'}})).toBe('/studio/rules/');
  expect(recoveryLocation({scope:'world',request:{action:'worldExitGate'}})).toBe('/studio/game-data/');
  expect(recoveryLocation({scope:'world',request:{action:'worldRate'}})).toBe('/studio/world/');
 });
 test('rules warnings are counted, filtered and shown in both languages',()=>{
  const warnings={inventoriesAboveZenCap:2,vaultsAboveZenCap:0,accountsAboveCharacterSlots:3,warpsAboveMaximumLevel:4,gatesAboveMaximumLevel:0,duelLevelAboveMaximumLevel:false,partySizeNeedsRestart:true,extra:'<x>'};
  expect(gameDataWarnings(warnings)).not.toHaveProperty('extra');
  const en=gameDataWarningLines(warnings,(a:string,b:string)=>b);
  expect(en).toEqual(['2 characters hold more Zen in the Inventory than the new maximum.','3 accounts already have more characters than the new slots.','4 Warps require more Level than the new maximum.','The Party size applies after a server restart.']);
  expect(gameDataWarningLines(warnings,(a:string)=>a)[0]).toContain('Inventory');
  const review=renderReview({preview:{before:{a:1},after:{a:2},title:'Rules',warnings,expiresAt:new Date().toISOString()},applying:false,result:'',error:''},(a:string,b:string)=>b);
  expect(review).toContain('gd-warnings');expect(review).toContain('4 Warps');
 });
 test('bounds and counts are escaped',()=>{
  const html=renderDrops({query:{drops:''},drops:null,dropGroup:{state:{id:gate,description:'x',consumers:[],consumersTotal:0,characterLinks:0,otherUses:[],stateFingerprint:fp},items:[{id:warp,name:'Bless',dropLevel:1,maximumDropLevel:'<i>'}]},busy:false},(a:string,b:string)=>b);
  expect(html).toContain('&lt;i&gt;');expect(html).not.toContain('<i>');
 });
});

describe('game data views',()=>{
 const es=(a:string)=>a,en=(_:string,b:string)=>b;
 test('Monster editor is bilingual, escapes names and links each spawn to its map',()=>{
  const data={configurationId:cfg,targetId:monster,state:{...monsterState(),name:'<b>Spider</b>'},respawnSeconds:10,spawnsTotal:1,
   spawns:[{id:gate,mapDefinitionId:gate,mapNumber:0,mapName:'Lorencia',discriminator:0,x1:1,y1:2,x2:3,y2:4,quantity:5,trigger:'Automatic'}]};
  const html=renderMonsterEditor({monster:data,busy:false,hostname:'127.0.0.1'},es),english=renderMonsterEditor({monster:data,busy:false,hostname:'127.0.0.1'},en);
  expect(html).toContain('&lt;b&gt;Spider');expect(html).not.toContain('<b>Spider');
  expect(html).toContain('Dónde aparece');expect(english).toContain('Where it spawns');
  expect(html).toContain('/studio/world/?configurationId='+cfg+'&amp;mapDefinitionId='.replace('&amp;','&'));
  expect(html).toContain('section=spawns');
  expect(html).toContain('name="fireResistance"');
 });
 test('rules editor keeps Reset in Plugins and the Warp editor offers removal only for saved Warps',()=>{
  const rules=renderRulesEditor({state:{...ruleValues(),duel:{maximumScore:10,entranceFee:1,minimumCharacterLevel:2,maximumSpectators:3}}},en,false);
  expect(rules).toContain('Reset, in Plugins');expect(rules).toContain('name="duelEntranceFee"');expect(rules).toContain('Players per Party');
  const fresh=renderWarpEditor({warp:{state:null,nextIndex:7},exitGates:{},maps:[],busy:false},en);
  expect(fresh).toContain('data-gd-mode="create"');expect(fresh).not.toContain('data-gd-remove');
  const saved=renderWarpEditor({warp:{state:{index:1,name:'Arena',zen:1,levelRequirement:1,gateId:gate}},exitGates:{},maps:[],busy:false},en);
  expect(saved).toContain('data-gd-remove');
 });
 test('a Drop group in use cannot be deleted; review lists changed fields',()=>{
  const group={id:gate,description:'Jewels',consumers:[{kind:'map',ownerId:monster,references:1}],consumersTotal:1,characterLinks:0,otherUses:[],stateFingerprint:fp};
  const html=renderDrops({query:{drops:''},drops:null,dropGroup:{state:group,items:[]},busy:false,mapNames:{[monster]:'0 · Lorencia'}},en);
  expect(html).toMatch(/data-gd-delete-group disabled/);expect(html).toContain('data-gd-unlink="map"');expect(html).toContain('0 · Lorencia');
  expect(gameDataDiff({a:1,b:{c:2},stateFingerprint:fp},{a:1,b:{c:3},stateFingerprint:fp2})).toEqual([['b.c',2,3]]);
  const review=renderReview({preview:{before:{a:1},after:{a:2},title:'Monster',expiresAt:new Date().toISOString()},applying:false,result:'',error:''},en);
  expect(review).toContain('Apply change');expect(review).toContain('controlled channel restart');
 });
});

describe('Happy Hour and Wandering Merchant schedules',()=>{
 const base={configurationId:cfg,serverId:0,observedAtUtc:'2026-11-14T18:00:00Z',channels:[{id:0,state:'Started'}],runtime:null,miniGames:[],invasions:null,castleSiege:null,editableInvasionSchedules:[]};
 test('periodic plugins are editable timetables with a link to Plugins for their other settings',()=>{
  expect(editableEventSchedule('HappyHourPlugIn')).toBe(true);
  expect(editableEventSchedule('WanderingMerchantsPlugIn')).toBe(true);
  expect(eventFilters).toContain('periodic');
  const data={...base,editablePeriodicSchedules:['HappyHourPlugIn','WanderingMerchantsPlugIn']};
  expect(verifyEventDirectory(data,{configurationId:cfg,serverId:0})).toBe(data);
  const html=renderEventDirectory(data,{language:'en'});
  expect(html).toContain('data-event-schedule="HappyHourPlugIn"');expect(html).toContain('Wandering Merchant');expect(html).toContain('href="/studio/plugins/"');
  expect(renderEventDirectory(data,{language:'es'})).toContain('Happy Hour y mercaderes');
 });
 test('older OpenMU without the list still works; unknown names are refused',()=>{
  expect(verifyEventDirectory({...base},{configurationId:cfg,serverId:0})).toBeTruthy();
  expect(()=>verifyEventDirectory({...base,editablePeriodicSchedules:['BloodCastle']},{configurationId:cfg,serverId:0})).toThrow();
  expect(()=>verifyEventDirectory({...base,editablePeriodicSchedules:['HappyHourPlugIn','HappyHourPlugIn']},{configurationId:cfg,serverId:0})).toThrow();
 });
});
