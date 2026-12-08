import {expect,test} from 'bun:test';
import {handleStudioPlugins} from './studio-plugins';
import {
 buildSettingsPatch,chatCommandRows,checkContentPage,checkPluginList,checkPluginSettings,contentQuery,contentRestrictCommand,contentSetCommand,
 filterPlugins,pagePlugins,parseFieldValue,pluginActiveCommand,pluginSettingsCommand,settingsQuery,verifyContentChange,verifyPluginChange,versionCaption,
} from './public/studio/plugins-model.js';

const id='94fdc146-70ba-4c98-b053-1ddf408a2201';
const other='94fdc146-70ba-4c98-b053-1ddf408a2202';
const config='94fdc146-70ba-4c98-b053-1ddf408a2209';
const token='A'.repeat(64),fp='B'.repeat(64),fp2='C'.repeat(64);
const json=(value:unknown,status=200)=>Response.json(value,{status});
const ctx={json};
const request=(path:string,init:RequestInit={},cookie='OpenMU.AdminPanel.Auth=example; studio_session=not-forwarded')=>
 new Request('http://127.0.0.1:8091/api/studio-plugins/'+path,{...init,headers:{host:'127.0.0.1:8091',cookie,...(init.body?{'Content-Type':'application/json'}:{})}});

const command={command:'/item',name:'Item',description:'Creates an item',usage:'/item <group> <number>',minimumStatus:'GameMaster',
 parameters:[{name:'Group',shortName:'g',type:'Byte',required:true,values:[]}]};
const plugin=(over:Record<string,unknown>={})=>({id,name:'Item chat command',description:null,typeName:'MUnique.OpenMU.ItemChatCommandPlugIn',point:'Chat commands',
 configured:true,active:true,liveActive:true,hasCustomConfiguration:false,editableSettings:0,eventSchedule:false,chatCommand:null,...over});
const list=(plugins:unknown[])=>({configurationId:config,total:plugins.length,plugins});
const settings={pluginId:id,name:'Bots',active:true,stateFingerprint:fp,hiddenFields:['Message'],fields:[
 {name:'Enabled',caption:'Enabled',description:null,kind:'boolean',type:'Boolean',nullable:false,value:true},
 {name:'MaxBots',caption:'Max bots',description:'How many',kind:'integer',type:'Int32',nullable:false,value:5,minimum:0,maximum:50},
 {name:'Rate',caption:'Rate',description:null,kind:'number',type:'Double',nullable:false,value:1.5},
 {name:'Mode',caption:'Mode',description:null,kind:'enum',type:'BotMode',nullable:true,value:'Idle',values:['Idle','Hunt']},
 {name:'Interval',caption:'Interval',description:null,kind:'timespan',type:'TimeSpan',nullable:false,value:'00:05:00'},
]};

test('request commands accept only the exact reviewed shapes',()=>{
 expect(pluginActiveCommand({pluginId:id.toUpperCase(),active:false,apply:false})).toEqual({pluginId:id,active:false,apply:false});
 expect(pluginActiveCommand({pluginId:id,active:true,apply:true,confirmationToken:token.toLowerCase()}).confirmationToken).toBe(token);
 for(const bad of [{pluginId:id,active:true,apply:true},{pluginId:id,active:'yes',apply:false},{pluginId:'00000000-0000-0000-0000-000000000000',active:true,apply:false},
  {pluginId:id,active:true,apply:false,extra:1},{pluginId:id,active:true,apply:false,confirmationToken:token}])expect(()=>pluginActiveCommand(bad)).toThrow();
 const patch=pluginSettingsCommand({pluginId:id,patch:{b:1,a:'00:01:00',c:null,d:true},apply:false});
 expect(Object.keys(patch.patch)).toEqual(['a','b','c','d']);
 for(const bad of [{},{__proto__:1},{a:{nested:1}},{a:[1]},{a:'x y'},{a:Infinity},{'bad-name':1},Object.fromEntries(Array.from({length:51},(_,i)=>['f'+i,1]))])
  expect(()=>pluginSettingsCommand({pluginId:id,patch:bad,apply:false})).toThrow();
 expect(contentRestrictCommand({target:'Season6Episode3',apply:false}).target).toBe('Season6Episode3');
 expect(contentRestrictCommand({target:'Version095d',apply:false}).target).toBe('Version095d');
 expect(()=>contentRestrictCommand({target:'Unknown;drop',apply:false})).toThrow();
 expect(contentSetCommand({activateIds:[other.toUpperCase(),id],deactivateIds:[],apply:false}).activateIds).toEqual([id,other]);
 for(const bad of [{activateIds:[],deactivateIds:[]},{activateIds:[id],deactivateIds:[id]},{activateIds:[id,id],deactivateIds:[]},{activateIds:['x'],deactivateIds:[]},
  {activateIds:Array.from({length:5001},()=>id),deactivateIds:[]}])expect(()=>contentSetCommand({...bad,apply:false})).toThrow();
});

test('queries are bounded and normalized',()=>{
 expect(contentQuery(new URLSearchParams({type:'Items',text:'  box ',offset:'100'})).toString()).toBe('type=Items&state=all&offset=100&text=box');
 for(const bad of ['type=Gold','type=Items&offset=50','type=Items&offset=01','type=Items&state=x','type=Items&limit=5','type=Items&type=Maps','type=Items&text=%0A'])
  expect(()=>contentQuery(new URLSearchParams(bad))).toThrow();
 expect(settingsQuery(new URLSearchParams({id:id.toUpperCase()})).get('id')).toBe(id);
 expect(()=>settingsQuery(new URLSearchParams({id,x:'1'}))).toThrow();
});

test('responses must match the OpenMU contract',()=>{
 const good=list([plugin({chatCommand:command}),plugin({id:other,configured:false,active:null,liveActive:false,hasCustomConfiguration:true,editableSettings:2})]);
 expect(checkPluginList(good)).toBe(good);
 expect(()=>checkPluginList(list([plugin(),plugin()]))).toThrow();
 expect(()=>checkPluginList(list([plugin({configured:false})]))).toThrow();
 expect(()=>checkPluginList(list([plugin({editableSettings:2})]))).toThrow();
 expect(()=>checkPluginList({...list([plugin()]),total:2})).toThrow();
 expect(checkPluginSettings(settings,id)).toBe(settings);
 expect(()=>checkPluginSettings({...settings,pluginId:other},id)).toThrow();
 expect(()=>checkPluginSettings({...settings,fields:[{...settings.fields[3],value:'Other'}]},id)).toThrow();
 expect(()=>checkPluginSettings({...settings,fields:[{...settings.fields[0],kind:'text',value:'secret'}]},id)).toThrow();
 const query=contentQuery(new URLSearchParams({type:'Maps',state:'active'}));
 const page={summary:'x',type:'Maps',offset:0,limit:100,total:1,activeCount:1,versions:[{name:'Version029',value:2900}],items:[{id,key:'0',name:'Lorencia',introducedIn:'Version029',isActive:true}]};
 expect(checkContentPage(page,query)).toBe(page);
 expect(()=>checkContentPage({...page,items:[{...page.items[0],isActive:false}]},query)).toThrow();
 expect(()=>checkContentPage({...page,total:2},query)).toThrow();
});

test('previews and receipts must describe the requested change',()=>{
 const active=pluginActiveCommand({pluginId:id,active:false,apply:false});
 const change={kind:'plugin',revertAvailable:true,pluginId:id,before:{active:true},after:{active:false},stateFingerprint:fp,afterStateFingerprint:fp2};
 const preview={summary:'',change,affectedObjects:1,restartRequired:true,restartGuidance:'Restart if needed.',confirmationToken:token,expiresAt:new Date().toISOString()};
 expect(verifyPluginChange(preview,active)).toBe(preview);
 expect(()=>verifyPluginChange({...preview,change:{...change,after:{active:true}}},active)).toThrow();
 expect(()=>verifyPluginChange({...preview,confirmationToken:'x'},active)).toThrow();
 const applied=pluginActiveCommand({pluginId:id,active:false,apply:true,confirmationToken:token});
 expect(verifyPluginChange({status:'applied',change},applied).status).toBe('applied');
 expect(()=>verifyPluginChange({status:'pending',change},applied)).toThrow();
 const patch=pluginSettingsCommand({pluginId:id,patch:{MaxBots:7},apply:false});
 const settingsChange={...change,before:{active:true,settings:{MaxBots:5}},after:{active:true,settings:{MaxBots:7}}};
 expect(verifyPluginChange({...preview,change:settingsChange},patch).change).toBe(settingsChange);
 expect(()=>verifyPluginChange({...preview,change:{...settingsChange,after:{active:true,settings:{Other:1}}}},patch)).toThrow();
 const content=contentSetCommand({activateIds:[id],deactivateIds:[],apply:false});
 const contentChange={kind:'contentActivation',activated:1,deactivated:0,types:{Maps:{activate:['7'],deactivate:[]}},keysOmitted:false,revertAvailable:false,stateFingerprint:fp};
 expect(verifyContentChange({...preview,change:contentChange},content).change).toBe(contentChange);
 expect(()=>verifyContentChange({...preview,change:{...contentChange,activated:2}},content)).toThrow();
 expect(()=>verifyContentChange({...preview,change:{...contentChange,types:{Gold:{activate:[],deactivate:[]}}}},content)).toThrow();
 expect(verifyContentChange({...preview,change:{...contentChange,keysOmitted:true,types:{Items:{activate:900,deactivate:0}}}},contentRestrictCommand({target:'Season1',apply:false})).change.keysOmitted).toBe(true);
});

test('page helpers filter plugins, explain chat command access and parse settings',()=>{
 const rows=[plugin({chatCommand:command}),plugin({id:other,name:'Bots',active:false,liveActive:true,editableSettings:3,hasCustomConfiguration:true,
  chatCommand:{...command,command:'/online',minimumStatus:'Normal'}})];
 expect(filterPlugins(rows,{search:'bots'}).map(r=>r.id)).toEqual([other]);
 expect(filterPlugins(rows,{state:'settings'}).map(r=>r.id)).toEqual([other]);
 expect(filterPlugins(rows,{state:'mismatch'}).map(r=>r.id)).toEqual([other]);
 const commands=chatCommandRows(rows);
 expect(commands.map(r=>[r.command.command,r.normal,r.gameMaster])).toEqual([['/item',false,true],['/online',false,false]]);
 expect(chatCommandRows([plugin({chatCommand:{...command,minimumStatus:'Normal'}})])[0]).toMatchObject({normal:true,gameMaster:true});
 expect(chatCommandRows(rows,{status:'inactive'}).map(r=>r.command.command)).toEqual(['/online']);
 expect(versionCaption(2900)).toBe('0.29');expect(versionCaption(8903)).toBe('0.89c');expect(versionCaption(9933)).toBe('0.99G+');
 expect(versionCaption(601000)).toBe('Season 6 Episode 1');expect(versionCaption(200000)).toBe('Season 2');
 const [enabled,maxBots,rate,mode,interval]=settings.fields;
 expect(parseFieldValue(maxBots,' 12 ')).toBe(12);
 expect(()=>parseFieldValue(maxBots,'51')).toThrow();expect(()=>parseFieldValue(maxBots,'1.5')).toThrow();expect(()=>parseFieldValue(maxBots,'')).toThrow();
 expect(parseFieldValue(rate,'2,25')).toBe(2.25);
 expect(parseFieldValue(mode,'')).toBeNull();expect(()=>parseFieldValue(mode,'Other')).toThrow();
 expect(()=>parseFieldValue(interval,'5 minutes')).toThrow();
 expect(buildSettingsPatch(settings.fields,{Enabled:false,MaxBots:'5',Interval:'00:10:00'})).toEqual({Enabled:false,Interval:'00:10:00'});
 expect(buildSettingsPatch([enabled],{})).toEqual({});
});

test('handler forwards only the OpenMU cookie to fixed loopback routes and validates replies',async()=>{
 const calls:any[]=[];
 const fetcher=(async(url:any,init:any)=>{calls.push({url:String(url),init});return json(list([plugin()]));}) as any;
 const response=await handleStudioPlugins(request('plugins'),new URL('http://127.0.0.1:8091/api/studio-plugins/plugins'),ctx,fetcher);
 expect(response!.status).toBe(200);
 expect(calls[0].url).toBe('http://127.0.0.1:8090/api/studio-plugins/plugins');
 expect(calls[0].init.headers.Cookie).toBe('OpenMU.AdminPanel.Auth=example');
 expect(await handleStudioPlugins(request('x'),new URL('http://127.0.0.1:8091/api/other'),ctx,fetcher)).toBeNull();
 const refused=await handleStudioPlugins(request('plugins'),new URL('http://127.0.0.1:8091/api/studio-plugins/plugins?x=1'),ctx,fetcher);
 expect(refused!.status).toBe(400);
 const noCookie=await handleStudioPlugins(request('plugins',{},'studio_session=1'),new URL('http://127.0.0.1:8091/api/studio-plugins/plugins'),ctx,fetcher);
 expect(noCookie!.status).toBe(428);
 const bad=await handleStudioPlugins(request('plugins'),new URL('http://127.0.0.1:8091/api/studio-plugins/plugins'),ctx,(async()=>json({plugins:'nope'})) as any);
 expect(bad!.status).toBe(502);
});

test('handler posts the reviewed command, maps refusals and marks unconfirmed applies as uncertain',async()=>{
 const url=new URL('http://127.0.0.1:8091/api/studio-plugins/active');
 const body=(value:unknown)=>({method:'POST',body:JSON.stringify(value)});
 const change={kind:'plugin',revertAvailable:true,pluginId:id,before:{active:true},after:{active:false},stateFingerprint:fp,afterStateFingerprint:fp2};
 let sent:any;
 const ok=(async(_:any,init:any)=>{sent=init;return json({change,restartRequired:true,restartGuidance:'x',confirmationToken:token,expiresAt:new Date().toISOString()});}) as any;
 const preview=await handleStudioPlugins(request('active',body({pluginId:id,active:false,apply:false})),url,ctx,ok);
 expect(preview!.status).toBe(200);
 expect(JSON.parse(sent.body)).toEqual({pluginId:id,active:false,apply:false});
 expect(sent.headers.Origin).toBe('http://127.0.0.1:8091');
 const conflict=await handleStudioPlugins(request('active',body({pluginId:id,active:false,apply:false})),url,ctx,(async()=>json({error:'changed',kind:'Conflict'},409)) as any);
 expect(conflict!.status).toBe(409);expect((await conflict!.json()).detail).toBe('changed');
 const lost=await handleStudioPlugins(request('active',body({pluginId:id,active:false,apply:true,confirmationToken:token})),url,ctx,(async()=>{throw new Error('reset');}) as any);
 expect(lost!.status).toBe(503);expect((await lost!.json()).uncertain).toBe(true);
 const wrong=await handleStudioPlugins(request('active',body({pluginId:id,active:false,apply:true,confirmationToken:token})),url,ctx,(async()=>json({status:'applied',change:{...change,after:{active:true}}})) as any);
 expect(wrong!.status).toBe(502);expect((await wrong!.json()).uncertain).toBe(true);
 const preview2=await handleStudioPlugins(request('active',body({pluginId:id,active:false,apply:false})),url,{json,previewMode:true},ok);
 expect(preview2!.status).toBe(403);
 const blocked=await handleStudioPlugins(request('active',body({pluginId:id,active:false,apply:false})),url,{json,assertClear:async()=>{throw new (await import('./world-bridge')).WorldAccessError('pending',409);}},ok);
 expect(blocked!.status).toBe(409);
 const invalid=await handleStudioPlugins(request('active',body({pluginId:id,active:false})),url,ctx,ok);
 expect(invalid!.status).toBe(400);
});

test('page renders every tab and runs review, confirmation and apply against the API',async()=>{
 const {mountPlugins}=await import('./public/studio/plugins-app.js');
 const content={innerHTML:'',querySelector:()=>null,querySelectorAll:()=>[],contains:()=>false};
 const topbar={textContent:''};
 const handlers:Record<string,Function>={};
 const root={innerHTML:'',querySelector:(sel:string)=>sel==='[data-pl-content]'?content:sel==='[data-pl-topbar]'?topbar:null,querySelectorAll:()=>[],
  addEventListener:(type:string,fn:Function)=>{handlers[type]=fn;},removeEventListener(){}};
 const win={location:{hostname:'127.0.0.1',search:'?tab=commands',href:'http://127.0.0.1:8091/studio/plugins/?tab=commands'},history:{replaceState(){}},addEventListener(){},removeEventListener(){}};
 const doc={activeElement:null,defaultView:win,title:'',addEventListener(){},removeEventListener(){}};
 const page={summary:'x',type:'Maps',offset:0,limit:100,total:1,activeCount:1,versions:[{name:'Version029',value:2900},{name:'Season6Episode3',value:603000}],items:[{id:other,key:'0',name:'Lorencia',introducedIn:'Version029',isActive:true}]};
 const change={kind:'plugin',revertAvailable:true,pluginId:id,before:{active:true},after:{active:false},stateFingerprint:fp,afterStateFingerprint:fp2};
 const sent:any[]=[];
 let active=true;
 const api=async(path:string,body?:any)=>{
  sent.push([path,body]);
  if(path==='plugins')return list([plugin({active,liveActive:active,chatCommand:command}),plugin({id:other,name:'Bots <b>',hasCustomConfiguration:true,editableSettings:5})]);
  if(path.startsWith('settings?'))return settings;
  if(path.startsWith('content?'))return page;
  if(path==='active'&&!body.apply)return {change,restartRequired:true,restartGuidance:'Restart affected servers.',confirmationToken:token,expiresAt:new Date(Date.now()+60000).toISOString()};
  if(path==='active'&&body.apply){active=false;return {status:'applied',change};}
  throw new Error('unexpected '+path);
 };
 const view=mountPlugins(root as any,{api,doc:doc as any});
 await view.ready;
 expect(content.innerHTML).toContain('/item');
 expect(content.innerHTML).toContain('Game Master');
 expect(content.innerHTML).not.toContain('<b>');
 const click=(attrs:Record<string,any>)=>handlers.click({target:{closest:(sel:string)=>{
  const key=Object.keys(attrs).find(name=>sel.includes(name));return key?{...attrs[key],disabled:false}:null;}}});
 click({'data-pl-tab':{dataset:{plTab:'plugins'}}});
 expect(content.innerHTML).toContain('Bots &lt;b&gt;');
 click({'data-pl-action':{dataset:{plAction:'settings',plId:other}}});
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(content.innerHTML).toContain('pl-field-MaxBots');
 expect(content.innerHTML).toContain('Message');
 click({'data-pl-action':{dataset:{plAction:'toggle',plId:id}}});
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(view.state.review.phase).toBe('ready');
 expect(content.innerHTML).toContain('pl-review');
 click({'data-pl-action':{dataset:{plAction:'review-apply'}}});
 await new Promise(resolve=>setTimeout(resolve,10));
 expect(view.state.review.phase).toBe('applied');
 expect(sent.find(([path,body])=>path==='active'&&body.apply)[1]).toEqual({pluginId:id,active:false,apply:true,confirmationToken:token});
 click({'data-pl-action':{dataset:{plAction:'review-close'}}});
 expect(view.state.review).toBeNull();
 click({'data-pl-tab':{dataset:{plTab:'content'}}});
 await new Promise(resolve=>setTimeout(resolve,0));
 expect(content.innerHTML).toContain('Lorencia');
 expect(content.innerHTML).toContain('Season 6 Episode 3');
 view.dispose();
});

test('settings writes refuse fields the editor does not offer, such as hidden text settings',async()=>{
 const url=new URL('http://127.0.0.1:8091/api/studio-plugins/settings');
 const body=(patch:unknown)=>({method:'POST',body:JSON.stringify({pluginId:id,patch,apply:false})});
 const posted:string[]=[];
 const fetcher=(async(target:any,init:any)=>{
  if(init.method==='GET')return json(settings);
  posted.push(init.body);
  return json({change:{kind:'plugin',revertAvailable:true,pluginId:id,before:{active:true,settings:{MaxBots:5}},after:{active:true,settings:{MaxBots:7}},stateFingerprint:fp,afterStateFingerprint:fp2},
   restartRequired:true,restartGuidance:'x',confirmationToken:token,expiresAt:new Date().toISOString()});
 }) as any;
 for(const patch of [{Message:'x'},{WebhookUrl:'abc'},{MaxBots:7,Token:'abc'}]){
  const refused=await handleStudioPlugins(request('settings',body(patch)),url,ctx,fetcher);
  expect(refused!.status).toBe(400);
 }
 expect(posted).toEqual([]);
 const ok=await handleStudioPlugins(request('settings',body({MaxBots:7})),url,ctx,fetcher);
 expect(ok!.status).toBe(200);
 expect(JSON.parse(posted[0]).patch).toEqual({MaxBots:7});
});

test('plugin list hides internal data updates by default, puts chat commands first and pages by 50',()=>{
 const many=Array.from({length:120},(_,i)=>plugin({id:'94fdc146-70ba-4c98-b053-'+String(i).padStart(12,'0'),name:'Update '+i,point:'Configuration update'}));
 const game=plugin({id:other,name:'Bots',point:'Game'});
 const chat=plugin({chatCommand:command});
 const rows=filterPlugins([game,...many,chat]);
 expect(rows.map(r=>r.id)).toEqual([id,other]);
 expect(filterPlugins([game,...many,chat],{internal:true}).length).toBe(122);
 expect(filterPlugins([game,...many,chat],{point:'Configuration update'}).length).toBe(120);
 const all=filterPlugins([game,...many,chat],{internal:true});
 expect(all[0].id).toBe(id);expect(all[1].id).toBe(other);
 expect(pagePlugins(all,0).rows.length).toBe(50);
 const lastPage=pagePlugins(all,500);
 expect(lastPage.offset).toBe(100);expect(lastPage.rows.length).toBe(22);
 expect(pagePlugins([],50)).toEqual({offset:0,rows:[],total:0});
});
