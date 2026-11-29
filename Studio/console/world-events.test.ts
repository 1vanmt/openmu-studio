import {expect,test} from 'bun:test';
import {readWorld} from './world-management';
import {worldRoutes} from './world-bridge';
import {eventLevelFilter,matchesEventTier,renderEventDirectory,verifyEventDirectory} from './public/studio/world-events.js';
import {createWorldState,worldPageQuery,worldReadStatus} from './public/studio/world-model.js';
import {mountWorldPanel} from './public/studio/world-panel.js';

const config='00000001-0001-0000-0000-000000000000';
const instance='bfae1d1a-6d23-446a-bab4-435d2f7a2eaf';
const tierId='7790dd35-a0a1-49bf-9926-0744e3c5c988';
const now='2026-11-14T18:00:00Z';
const next='2026-11-14T19:00:00Z';
const scope={configurationId:config,serverId:0};
const fixture=()=>({
 ...scope,observedAtUtc:now,channels:[{id:0,description:'Test',state:'Started'},{id:1,description:'Elsewhere',state:'Stopped'}],
 runtime:{instanceId:instance,timeZone:'UTC'},
 miniGames:[{type:'BloodCastle',name:'Blood Castle',runtime:{enabled:true,active:false,nextStartUtc:next},tierCount:1,tiers:[
  {id:tierId,level:1,active:true,rewardCount:1,rewards:[{type:'Item',amount:1,itemGroup:'<script>sample</script>'}],
   ticket:{name:'Invisibility Cloak',level:1}},
 ]}],
 editableInvasionSchedules:['GoldenInvasionPlugIn','RedDragonInvasionPlugIn'],
 invasions:[{type:'GoldenInvasionPlugIn',enabled:true,nextStartUtc:next},{type:'WhiteWizardInvasionPlugIn',enabled:false,nextStartUtc:null}],
 castleSiege:{status:'None',state:'Notify',stateEndTimeUtc:next,owner:'QA guild'},
});

test('Events uses a fixed read path and binds the returned configuration and channel',async()=>{
 const data=fixture();
 const query=new URLSearchParams({configurationId:config,serverId:'0'});
 expect(worldRoutes.events_read).toEqual({path:'events',method:'GET'});
 expect(await readWorld('events',query,async (operation,args)=>{
  expect(operation).toBe('events_read');expect(args).toEqual(scope);return data;
 })).toBe(data);
 for(const suffix of ['&serverId=1','&offset=0','&unexpected=x']){
  await expect(readWorld('events',new URLSearchParams(query+suffix),async()=>{throw new Error('must not call');})).rejects.toThrow('canal válido');
 }
 await expect(readWorld('events',query,async()=>({...data,serverId:1}))).rejects.toThrow('no confirmó');
 const state={...createWorldState(),section:'events',access:{configurationId:config}};
 expect([...worldPageQuery(state).entries()]).toEqual([...query.entries()]);
 expect(worldReadStatus(data,state).ready).toBe(true);
 expect(worldReadStatus(data,{...state,eventServerId:1}).ready).toBe(false);
});

test('Events renders bilingual schedule, definitions and original links with escaped metadata',()=>{
 const data=fixture();
 expect(verifyEventDirectory(data,scope)).toBe(data);
 const es=renderEventDirectory(data,{language:'es'});
 const en=renderEventDirectory(data,{language:'en'});
 expect(es).toContain('Calendario del canal');
 expect(en).toContain('Channel schedule');
 expect(en).toContain('Next scheduled start');
 expect(en).toContain('Excluded from this channel');
 expect(en).toContain('Invisibility Cloak +1');
 expect(en).toContain('QA guild');
 expect(en).toContain('/edit-config/MUnique.OpenMU.DataModel.Configuration.MiniGameDefinition/'+tierId);
 expect(en).toContain('&lt;script&gt;sample&lt;/script&gt;');
 expect(en).not.toContain('<script>');
 expect(en).toContain('data-event-schedule="GoldenInvasionPlugIn"');
 expect(en).toContain('data-event-schedule="RedDragonInvasionPlugIn"');
 expect(en).not.toContain('data-event-schedule="WhiteWizardInvasionPlugIn"');
 expect(renderEventDirectory(data,{readOnly:true})).not.toContain('data-event-schedule=');
 const wizardOnly=renderEventDirectory({...data,editableInvasionSchedules:['WhiteWizardInvasionPlugIn']});
 expect(wizardOnly).not.toContain('data-event-schedule="GoldenInvasionPlugIn"');
 expect(wizardOnly).toContain('data-event-schedule="WhiteWizardInvasionPlugIn"');
});

test('event directory rejects absent, unknown and duplicate editable invasions',()=>{
 const data=fixture();
 for(const editableInvasionSchedules of [undefined,['KanturuTowerWindowPlugIn'],['RedDragonInvasionPlugIn','RedDragonInvasionPlugIn']]){
  expect(()=>verifyEventDirectory({...data,editableInvasionSchedules},scope)).toThrow('no confirmó');
 }
});

test('an unavailable or changing channel cannot report a live event',()=>{
 const data=fixture();
 expect(()=>verifyEventDirectory({...data,runtime:null},scope)).toThrow('estado sin identificar');
 expect(()=>verifyEventDirectory({...data,runtime:{...data.runtime,instanceId:'bad'}},scope)).toThrow('calendario cambió');
 const unavailable={...data,runtime:null,invasions:null,castleSiege:null,miniGames:data.miniGames.map(game=>({...game,runtime:null}))};
 const html=renderEventDirectory(verifyEventDirectory(unavailable,scope),{language:'en'});
 expect(html).toContain('Local channel state is unavailable');
 expect(html).toContain('Saved rewards');
 expect(html).toContain('data-event-schedule="GoldenInvasionPlugIn"');
 expect(html).toContain('data-event-schedule="RedDragonInvasionPlugIn"');
 expect(html).not.toContain('data-event-schedule="WhiteWizardInvasionPlugIn"');
 expect(html).toContain('State unavailable');
 expect(html).not.toContain('Next scheduled start');
});

test('Kanturu only offers edits with a confirmed scheduler and shows the live tower deadline',()=>{
 const data=fixture(),kanturu={...data.miniGames[0],type:'Kanturu',name:'Kanturu',
  runtime:{...data.miniGames[0].runtime,towerOpenUntilUtc:next}};
 const snapshot={...data,miniGames:[kanturu],kanturuScheduleEditable:true};
 const html=renderEventDirectory(verifyEventDirectory(snapshot,scope),{language:'en'});
 expect(html).toContain('Tower open until');
 expect(html).toContain('data-event-schedule="Kanturu"');
 expect(renderEventDirectory({...snapshot,kanturuScheduleEditable:false})).not.toContain('data-event-schedule="Kanturu"');
 expect(()=>verifyEventDirectory({...snapshot,kanturuScheduleEditable:'yes'},scope)).toThrow('no confirmó');
});

test('the agenda prioritizes running events and then chronological starts across event types',()=>{
 const data=fixture();
 const bloodCastle=data.miniGames[0];
 const snapshot={
  ...data,miniGames:[bloodCastle,{...bloodCastle,type:'ChaosCastle',
   runtime:{...bloodCastle.runtime,active:true}}],
  invasions:[{type:'GoldenInvasionPlugIn',enabled:true,nextStartUtc:'2026-11-14T18:30:00Z'},data.invasions[1]],
 };
 const html=renderEventDirectory(verifyEventDirectory(snapshot,scope),{language:'en'});
 const rowOrder=[...html.matchAll(/data-event-type="([^"]+)"/g)].map(match=>match[1]);
 expect(rowOrder).toEqual(['ChaosCastle','GoldenInvasionPlugIn','BloodCastle','RedDragonInvasionPlugIn','WhiteWizardInvasionPlugIn']);
 expect(html).toContain('<time datetime="2026-11-14T18:30:00Z">');
 expect(html).toContain('Times are shown in your time zone.');
 expect(html).toContain('class="world-event-tiers" data-world-details="event-tiers-BloodCastle"><summary');
 expect(html).not.toContain('data-world-details="event-tiers-BloodCastle" open');
 const invasions=renderEventDirectory(snapshot,{filter:'invasions',language:'es'});
 expect(invasions).toContain('data-event-type="BloodCastle" hidden');
 expect(invasions).toContain('data-event-type="GoldenInvasionPlugIn">');
 expect(invasions).toContain('class="world-card world-event-siege" hidden');
});

test('changing the Events filter redraws presentation without reading again or preparing a review',async()=>{
 const state={...createWorldState(),section:'events',access:{configurationId:config},data:fixture()};
 let html='';
 const events=new Map();
 const root={set innerHTML(value:string){html=value;},addEventListener(type:string,handler:Function){events.set(type,handler);},
  removeEventListener(type:string){events.delete(type);}};
 const unexpected=()=>{throw Error('filter must not read or prepare');};
 const controller=mountWorldPanel({root,api:unexpected,onPreview:unexpected,onInvalidate:unexpected,
  onError:unexpected,getState:()=>state});
 const change=events.get('change');
 await change({type:'change',target:{id:'world-event-filter',value:'invasions'},stopPropagation(){}});
 expect(html).toContain('data-event-type="BloodCastle" hidden');
 expect(html).toContain('data-event-type="GoldenInvasionPlugIn">');
 await change({type:'change',target:{id:'world-event-filter',value:'siege'},stopPropagation(){}});
 expect(html).toContain('<ul class="world-agenda" hidden');
 expect(html).toContain('class="world-card world-event-siege"><h3>Castle Siege');
 expect(state.data).toBeDefined();
 controller.dispose();
});

test('Level lookup checks inclusive saved ranges, enabled status and Master separately',()=>{
 const tier={active:true,master:true,minimumLevel:100,maximumLevel:150,minimumSpecialLevel:75,maximumSpecialLevel:112};
 expect(matchesEventTier(tier,eventLevelFilter('100','standard',true)!)).toBe(true);
 expect(matchesEventTier(tier,eventLevelFilter('150','standard',true)!)).toBe(true);
 expect(matchesEventTier(tier,eventLevelFilter('150','special',true)!)).toBe(false);
 expect(matchesEventTier(tier,eventLevelFilter('75','special',true)!)).toBe(true);
 expect(matchesEventTier(tier,eventLevelFilter('112','special',false)!)).toBe(false);
 expect(matchesEventTier({...tier,active:false},eventLevelFilter('100','standard',true)!)).toBe(false);
 expect(matchesEventTier({...tier,minimumLevel:null},eventLevelFilter('100','standard',true)!)).toBe(false);
 for(const input of ['','0','-1','10.5','1e2','2147483648'])expect(eventLevelFilter(input,'standard',true)).toBeNull();
 expect(eventLevelFilter('100','wrong',true)).toBeNull();
});

test('Level lookup filters tiers without hiding invasions in the all-events view',()=>{
 const data=fixture();
 const event=data.miniGames[0];
 const first={...event.tiers[0],minimumLevel:100,maximumLevel:150,master:false};
 const following={...first,id:instance,level:2,minimumLevel:151,maximumLevel:200};
 const updated={...data,miniGames:[{...event,tiers:[first,following],tierCount:2}]};
 const levelFilter=eventLevelFilter('150','standard',false);
 const html=renderEventDirectory(updated,{levelFilter,language:'en',readOnly:true});
 expect(html).toContain('Matching Level tiers · 1');
 expect(html).toContain('1 matching tier across 1 mini-game.');
 expect(html).not.toContain('event-tier-'+instance);
 expect(html).toContain('data-event-type="GoldenInvasionPlugIn">');
 expect(html).not.toContain('data-event-schedule=');
 const empty=renderEventDirectory(updated,{levelFilter:eventLevelFilter('201','standard',false),filter:'games',language:'es'});
 expect(empty).toContain('Ningún tramo coincide');
 expect(empty).toContain('data-event-type="BloodCastle" hidden');
 const partial={...updated,miniGames:[{...updated.miniGames[0],tierCount:101}]};
 const limited=renderEventDirectory(partial,{levelFilter:eventLevelFilter('201','standard',false),filter:'games',language:'en'});
 expect(limited).toContain('up to 100 tiers per mini-game. More may exist.');
});
