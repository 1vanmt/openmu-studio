import {describe,expect,test} from 'bun:test';
import {handleStudioServices,studioServicesRead} from './studio-services';
import {
 announceAllCommand,checkServices,messageParts,servicePowerCommand,
 verifyAnnounceAllApplied,verifyAnnounceAllReview,verifyServicePowerApplied,verifyServicePowerReview,
} from './public/studio/services-model.js';
import {announcementCounter,renderServices,serviceWarning} from './public/studio/services-panel.js';

const cfg='94fdc146-70ba-4c98-b053-1ddf408a2201';
const op='94fdc146-70ba-4c98-b053-1ddf408a2209';
const inst='94fdc146-70ba-4c98-b053-1ddf408a2203';
const token='b'.repeat(64);
const future=()=>new Date(Date.now()+240000).toISOString();
const json=(value:any,status=200)=>Response.json(value,{status});
const request=(method='GET',body?:unknown,host='127.0.0.1:8091')=>new Request('http://'+host+'/api/studio-services/x',{method,headers:{host,cookie:'OpenMU.AdminPanel.Auth=v; mu_console=no','content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
const row=(extra:any={})=>({type:'ConnectServer',id:0,configurationId:cfg,description:'Connect Server',state:'Started',currentConnections:2,maximumConnections:2147483647,canStart:false,canStop:true,canRestart:true,...extra});
const page=(items:any[])=>({summary:'x',items,total:items.length,offset:0,limit:100});
const t=(_es:string,en:string)=>en;
const esc=(value:any)=>String(value??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const ctx=(seen:any[]=[])=>({json,previewMode:false,serialize:async(command:any,dispatch:()=>Promise<unknown>)=>{seen.push(command.apply);return dispatch();}});

describe('service list',()=>{
 test('keeps only Connect Server and Chat Server rows whose actions agree with the state',()=>{
  const list=checkServices(page([row(),row({type:'ChatServer',id:0,description:'Chat',state:'Stopped',canStart:true,canStop:false,canRestart:false})]));
  expect(list.items.map((r:any)=>r.type)).toEqual(['ConnectServer','ChatServer']);
  expect(()=>checkServices(page([row({type:'GameServer'})]))).toThrow();
  expect(()=>checkServices(page([row({state:'Stopped'})]))).toThrow();
  expect(()=>checkServices(page([row(),row()]))).toThrow();
 });
 test('the bridge forwards only the OpenMU cookie to the fixed loopback route',async()=>{
  const calls:any[]=[];
  const fetcher=async(url:string,settings:RequestInit)=>{calls.push([url,settings]);return json(page([row()]));};
  const list=await studioServicesRead(request(),new URLSearchParams(),fetcher as any);
  expect(list.items[0].description).toBe('Connect Server');
  expect(calls[0][0]).toBe('http://127.0.0.1:8090/api/studio-services/services');
  expect((calls[0][1].headers as any).Cookie).toBe('OpenMU.AdminPanel.Auth=v');
  await expect(studioServicesRead(request('GET',undefined,'evil.example'),new URLSearchParams(),fetcher as any)).rejects.toThrow();
  await expect(studioServicesRead(request(),new URLSearchParams('x=1'),fetcher as any)).rejects.toThrow();
 });
});

describe('service power',()=>{
 const body={type:'ConnectServer',serverId:0,configurationId:cfg,action:'stop',expectedState:'Started',operationId:op,apply:false};
 test('the command must start from the state the action needs',()=>{
  expect(servicePowerCommand(body).action).toBe('stop');
  expect(()=>servicePowerCommand({...body,expectedState:'Stopped'})).toThrow();
  expect(()=>servicePowerCommand({...body,action:'start'})).toThrow();
  expect(()=>servicePowerCommand({...body,type:'GameServer'})).toThrow();
  expect(()=>servicePowerCommand({...body,action:'restart-all'})).toThrow();
  expect(()=>servicePowerCommand({...body,apply:true})).toThrow();
  expect(()=>servicePowerCommand({...body,extra:1})).toThrow();
 });
 test('review and applied answers must describe the exact service',()=>{
  const command=servicePowerCommand(body);
  const change={type:'ConnectServer',serverId:0,configurationId:cfg,action:'stop',expectedState:'Started',description:'Connect Server'};
  expect(verifyServicePowerReview(command,{change,confirmationToken:token,expiresAt:future()}).description).toBe('Connect Server');
  expect(()=>verifyServicePowerReview(command,{change:{...change,serverId:1},confirmationToken:token,expiresAt:future()})).toThrow();
  const applied=servicePowerCommand({...body,apply:true,confirmationToken:token});
  expect(verifyServicePowerApplied(applied,{status:'applied',service:change,state:'Stopped'}).state).toBe('Stopped');
  expect(()=>verifyServicePowerApplied(applied,{status:'applied',service:change,state:'Started'})).toThrow();
 });
 test('applies through the serialized dispatch, refuses in preview mode and passes OpenMU refusals',async()=>{
  const seen:any[]=[];
  const change={type:'ConnectServer',serverId:0,configurationId:cfg,action:'stop',expectedState:'Started',description:'Connect Server'};
  const fetcher=async(url:string,settings:RequestInit)=>{
   expect(url).toBe('http://127.0.0.1:8090/api/studio-services/power');
   expect((settings.headers as any).Origin).toBe('http://127.0.0.1:8091');
   const sent=JSON.parse(String(settings.body));
   return sent.apply?json({status:'applied',service:change,state:'Stopped'}):json({change,confirmationToken:token,expiresAt:future()});
  };
  const url=new URL('http://127.0.0.1:8091/api/studio-services/power');
  const review=await (await handleStudioServices(request('POST',body),url,{...ctx(seen),fetcher:fetcher as any}))!.json();
  expect(review.confirmationToken).toBe(token);
  const done=await (await handleStudioServices(request('POST',{...body,apply:true,confirmationToken:token}),url,{...ctx(seen),fetcher:fetcher as any}))!.json();
  expect(done).toMatchObject({status:'applied',state:'Stopped'});
  expect(seen).toEqual([false,true]);
  expect((await handleStudioServices(request('POST',body),url,{...ctx(),previewMode:true,fetcher:fetcher as any}))!.status).toBe(403);
  const refused=async()=>json({error:'The selected service changed or is busy. Refresh the list.'},409);
  await expect(handleStudioServices(request('POST',body),url,{...ctx(),fetcher:refused as any})).rejects.toMatchObject({status:409});
  await expect(handleStudioServices(request('POST',{...body,type:'GameServer'}),url,{...ctx(),fetcher:fetcher as any})).rejects.toMatchObject({status:400});
 });
 test('the page shows only the actions of the current state and explains each effect',()=>{
  const list=checkServices(page([row(),row({type:'ChatServer',description:'Chat',state:'Stopped',canStart:true,canStop:false,canRestart:false})]));
  const html=renderServices({page:list,loading:false,error:null,preview:false},{t,esc,originalAdmin:'http://127.0.0.1:8090'});
  expect(html).toContain('data-action="service-stop" data-type="ConnectServer"');
  expect(html).toContain('data-action="service-start" data-type="ChatServer"');
  expect(html).not.toContain('data-action="service-start" data-type="ConnectServer"');
  expect(html).toContain('does not offer "restart all"');
  expect(renderServices({page:list,loading:false,error:null,preview:true},{t,esc,originalAdmin:''})).not.toContain('data-action="service-');
  expect(serviceWarning('ConnectServer','stop',t)).toContain('nobody can see the server list');
  expect(serviceWarning('ChatServer','restart',t)).toContain('private chats');
  expect(serviceWarning('ConnectServer','stop',(es:string)=>es)).toContain('lista de servidores');
 });
});

describe('announcement to all running channels',()=>{
 test('counts the in-game messages like OpenMU (241 UTF-8 bytes each)',()=>{
  expect(messageParts('hola')).toBe(1);
  expect(messageParts('a'.repeat(241))).toBe(1);
  expect(messageParts('a'.repeat(242))).toBe(2);
  expect(messageParts('á'.repeat(130))).toBe(2);
  expect(messageParts('a'.repeat(512))).toBe(3);
  expect(announcementCounter('a'.repeat(242),t)).toBe('242 / 512 · 2 messages in game (up to 241 bytes each)');
 });
 const body={message:'Server restart at 20:00',messageType:'GoldenCenter',operationId:op,apply:false};
 test('text, style and review are checked',()=>{
  expect(announceAllCommand(body).message).toBe(body.message);
  for(const message of ['','   ','a'.repeat(513),'bell\u0007','a\u202Eb','a\u200Bb','a\u2066b','a\uFEFFb','a\u2028b','a\u2029b','a\u0085b','a\u{E0001}b'])expect(()=>announceAllCommand({...body,message})).toThrow();
  expect(announceAllCommand({...body,message:'\u00e1 \u{1F600}'}).message).toBe('\u00e1 \u{1F600}');
  expect(()=>announceAllCommand({...body,messageType:'SlideNotice'})).toThrow();
  expect(()=>announceAllCommand({...body,serverId:0})).toThrow();
  const command=announceAllCommand(body);
  const change={message:body.message,messageType:'GoldenCenter',parts:1,channels:[{serverId:0,instanceId:inst,description:'Server 0'}]};
  expect(verifyAnnounceAllReview(command,{change,confirmationToken:token,expiresAt:future()}).channels).toHaveLength(1);
  expect(()=>verifyAnnounceAllReview(command,{change:{...change,message:'other'},confirmationToken:token,expiresAt:future()})).toThrow();
  expect(()=>verifyAnnounceAllReview(command,{change:{...change,channels:[]},confirmationToken:token,expiresAt:future()})).toThrow();
  expect(()=>verifyAnnounceAllReview(command,{change:{...change,parts:2},confirmationToken:token,expiresAt:future()})).toThrow();
  const applied=announceAllCommand({...body,apply:true,confirmationToken:token});
  expect(verifyAnnounceAllApplied(applied,{status:'applied',message:body.message,messageType:'GoldenCenter',sentTo:[0],notSentTo:[1]})).toEqual({status:'applied',sentTo:[0],notSentTo:[1]});
  expect(()=>verifyAnnounceAllApplied(applied,{status:'applied',message:body.message,messageType:'GoldenCenter',sentTo:[],notSentTo:[0]})).toThrow();
  // With the review known, each reviewed channel must be reported exactly once, and nothing else.
  const answer=(sentTo:number[],notSentTo:number[])=>({status:'applied',message:body.message,messageType:'GoldenCenter',sentTo,notSentTo});
  expect(verifyAnnounceAllApplied(applied,answer([0],[1]),[0,1]).sentTo).toEqual([0]);
  expect(()=>verifyAnnounceAllApplied(applied,answer([0,2],[]),[0,1])).toThrow();
  expect(()=>verifyAnnounceAllApplied(applied,answer([0],[]),[0,1])).toThrow();
  expect(()=>verifyAnnounceAllApplied(applied,answer([0,0],[1]),[0,1])).toThrow();
 });
 test('the applied answer is checked against the channels Studio saw in the review',async()=>{
  const operationId='94fdc146-70ba-4c98-b053-1ddf408a2299';
  const change={message:body.message,messageType:'GoldenCenter',parts:1,channels:[{serverId:0,instanceId:inst,description:'Server 0'}]};
  let answer:any={change,confirmationToken:token,expiresAt:future()};
  const fetcher=async()=>json(answer);
  const url=new URL('http://127.0.0.1:8091/api/studio-services/announce-all');
  await handleStudioServices(request('POST',{...body,operationId}),url,{...ctx([]),fetcher:fetcher as any});
  answer={status:'applied',message:body.message,messageType:'GoldenCenter',sentTo:[0,3],notSentTo:[]};
  await expect(handleStudioServices(request('POST',{...body,operationId,apply:true,confirmationToken:token}),url,{...ctx([]),fetcher:fetcher as any})).rejects.toMatchObject({status:503});
 });
 test('is routed through the serialized dispatch',async()=>{
  const seen:any[]=[];
  const change={message:body.message,messageType:'GoldenCenter',parts:1,channels:[{serverId:0,instanceId:inst,description:'Server 0'}]};
  const fetcher=async(url:string)=>{expect(url).toBe('http://127.0.0.1:8090/api/studio-services/announce-all');return json({change,confirmationToken:token,expiresAt:future()});};
  const response=await handleStudioServices(request('POST',body),new URL('http://127.0.0.1:8091/api/studio-services/announce-all'),{...ctx(seen),fetcher:fetcher as any});
  expect((await response!.json()).channels[0].serverId).toBe(0);
  expect(seen).toEqual([false]);
  expect(await handleStudioServices(request(),new URL('http://127.0.0.1:8091/api/other'),ctx())).toBeNull();
 });
});

test('accepts the Connect Server ids OpenMU really uses (above 65535)',()=>{
 const row={type:'ConnectServer',id:65536,configurationId:'00000006-0006-0003-0000-000000000000',description:'Connect Server (Season 6 Episode 3 GMO Client)',state:'Started',currentConnections:0,maximumConnections:10000,canStart:false,canStop:true,canRestart:true};
 expect(checkServices({summary:'x',items:[row,{...row,id:65537,configurationId:'00000006-006a-0003-0000-000000000000'}],total:2,offset:0,limit:100}).items.map(item=>item.id)).toEqual([65536,65537]);
 expect(servicePowerCommand({type:'ConnectServer',serverId:65536,configurationId:row.configurationId,action:'stop',expectedState:'Started',operationId:crypto.randomUUID(),apply:false}).serverId).toBe(65536);
});

test('says why the Chat Server is missing when OpenMU does not list it',()=>{
 const t=(es:string)=>es,esc=(v:unknown)=>String(v);
 const row={type:'ConnectServer',id:65536,configurationId:'00000006-0006-0003-0000-000000000000',description:'Connect Server',state:'Started',currentConnections:0,maximumConnections:10000,canStart:false,canStop:true,canRestart:true};
 expect(renderServices({page:{items:[row]},loading:false,error:null,preview:false},{t,esc,originalAdmin:''})).toContain('no ofrece el Chat Server');
 expect(renderServices({page:{items:[row,{...row,type:'ChatServer',id:1}]},loading:false,error:null,preview:false},{t,esc,originalAdmin:''})).not.toContain('no ofrece el Chat Server');
});
