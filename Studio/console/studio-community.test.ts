import {expect,test} from 'bun:test';
import {communityQuery,studioCommunityRead} from './studio-community';
import {checkAlliance,checkGuildDetail,checkGuildPage,checkRankings,visibleGuildMembers} from './public/studio/community-model.js';

const id='94fdc146-70ba-4c98-b053-1ddf408a2201';
const other='94fdc146-70ba-4c98-b053-1ddf408a2202';
const map=new URLSearchParams();
const first={id,name:'QAOrion',memberCount:1,score:175,alliance:null,hostility:null};
const second={...first,id:other,name:'QALyra'};
const allowedRequest=(cookie='OpenMU.AdminPanel.Auth=example; studio_session=not-forwarded')=>
 new Request('http://127.0.0.1:8091/api/studio-community/guilds',{headers:{host:'127.0.0.1:8091',cookie}});

test('community bridge uses fixed read routes and locally bounded query schemas',()=>{
 expect(communityQuery('guilds',new URLSearchParams({text:'  qao  ',offset:'25'})).toString()).toBe('text=qao&offset=25');
 expect(communityQuery('guild',new URLSearchParams({id:id.toUpperCase()})).get('id')).toBe(id);
 expect(communityQuery('alliance',new URLSearchParams({id})).get('id')).toBe(id);
 expect(communityQuery('rankings',new URLSearchParams({type:'BloodCastle',period:'7'})).toString()).toBe('period=7&type=BloodCastle');
 for(const [view,query] of [
  ['gone',''],['__proto__',''],['guilds','offset=01'],['guilds','offset=100001'],['guilds','limit=100'],
  ['guilds','text=a&text=b'],['guilds','text=%0Ao'],['guild',''],['guild','id=all'],
  ['guild','id=00000000-0000-0000-0000-000000000000'],['alliance','id='+id+'&x=x'],
  ['rankings','type=Constructor'],['rankings','type=2'],['rankings','period=5'],
 ]){
  expect(()=>communityQuery(view,new URLSearchParams(query))).toThrow();
 }
});

test('bridge forwards only the OpenMU cookie as GET to the fixed loopback address',async()=>{
 let called=0;
 const fetcher=async(url:URL,settings:RequestInit)=>{
  called++;
  expect(url.href).toBe('http://127.0.0.1:8090/api/studio-community/rankings?period=all');
  expect(settings).toMatchObject({method:'GET',redirect:'manual',cache:'no-store',headers:{Cookie:'OpenMU.AdminPanel.Auth=example'}});
  return Response.json({entries:[]});
 };
 expect(await studioCommunityRead(allowedRequest(),'rankings',map,fetcher as typeof fetch)).toEqual({entries:[]});
 expect(called).toBe(1);
 await expect(studioCommunityRead(allowedRequest('studio_session=only'),'rankings',map,fetcher as typeof fetch)).rejects.toMatchObject({status:428});
 expect(called).toBe(1);
});

test('bridge reports stale identity, expired admin session and service failure separately',async()=>{
 for(const [before,after] of [[302,428],[401,428],[403,428],[404,404],[400,400],[500,503]]){
  const fetcher=async()=>new Response('',{status:before});
  await expect(studioCommunityRead(allowedRequest(),'rankings',map,fetcher as typeof fetch)).rejects.toMatchObject({status:after});
 }
});

test('guild directory and detail bind paging, stable identity and exact bounded members',()=>{
 const page={offset:25,limit:25,total:26,items:[first]};
 expect(checkGuildPage(page,25)).toEqual(page);
 expect(()=>checkGuildPage(page,0)).toThrow();
 expect(()=>checkGuildPage({...page,items:[first,first]},25)).toThrow();
 const guild={...first,notice:null,members:[{id:other,name:'GuildFist',status:'GuildMaster'}]};
 expect(checkGuildDetail(guild,id)).toEqual(guild);
 for(const value of [{...guild,id:other},{...guild,members:[]},{...guild,members:[{id:other,name:8,status:'GuildMaster'}]}]){
  expect(()=>checkGuildDetail(value,id)).toThrow();
 }
});

test('alliance contains the native master first and confirms the requested guild identity',()=>{
 const alliance={guildId:id,master:first,guilds:[first,second],total:2};
 expect(checkAlliance(alliance,id)).toEqual(alliance);
 expect(checkAlliance({guildId:id,master:null,guilds:[],total:0},id).guilds).toHaveLength(0);
 expect(()=>checkAlliance(alliance,other)).toThrow();
 expect(()=>checkAlliance({...alliance,guilds:[second,first]},id)).toThrow();
 expect(()=>checkAlliance({...alliance,total:1},id)).toThrow();
 expect(()=>checkAlliance({...alliance,master:{...first,score:0}},id)).toThrow();
 expect(()=>checkAlliance({...alliance,guildId:other,guilds:[first],total:1},other)).toThrow();
 expect(checkAlliance({...alliance,guildId:other},other)).toBeDefined();
});

test('roster filters combine exact roles and case-insensitive names, then show leadership first',()=>{
 const rows=[
  {id,name:'DemoKnight',status:'NormalMember'},
  {id:other,name:'DemoOrion',status:'GuildMaster'},
  {id:'94fdc146-70ba-4c98-b053-1ddf408a2203',name:'Demo2',status:'NormalMember'},
  {id:'94fdc146-70ba-4c98-b053-1ddf408a2204',name:null,status:'AssistantMaster'},
  {id:'94fdc146-70ba-4c98-b053-1ddf408a2205',name:'Demo10',status:'NormalMember'},
 ];
 expect(visibleGuildMembers(rows,'','', 'en').map(row=>row.name)).toEqual(['DemoOrion',null,'Demo2','Demo10','DemoKnight']);
 expect(visibleGuildMembers(rows,' DEMO ','NormalMember','es').map(row=>row.name)).toEqual(['Demo2','Demo10','DemoKnight']);
 expect(visibleGuildMembers(rows,'ORI','GuildMaster','en').map(row=>row.name)).toEqual(['DemoOrion']);
 expect(visibleGuildMembers(rows,'BAL','AssistantMaster','en')).toEqual([]);
 expect(rows[0].name).toBe('DemoKnight');
});

test('ranking preserves tied native positions and exact long scores and rejects stale periods',()=>{
 const rank=(rank:number,name:string,score:string)=>({rank,characterName:name,className:'Dark Knight',totalScore:score,bestScore:100,gameCount:2});
 const board={miniGameType:'BloodCastle',availableTypes:['BloodCastle'],period:'7',
  entries:[rank(1,'DemoKnight','9007199254740997'),rank(2,'GuildFist','9007199254740997'),rank(3,'GuildGuard','120')]};
 expect(checkRankings(board,'BloodCastle','7')).toEqual(board);
 expect(checkRankings(board,null,'7')).toEqual(board);
 expect(()=>checkRankings(board,'BloodCastle','30')).toThrow();
 expect(()=>checkRankings(board,'DevilSquare','7')).toThrow();
 for(const entries of [[rank(1,'DemoKnight','9223372036854775808')],[rank(1,'DemoKnight','120'),rank(2,'GuildGuard','180')],[rank(2,'DemoKnight','120')]]){
  expect(()=>checkRankings({...board,entries},'BloodCastle','7')).toThrow();
 }
});
