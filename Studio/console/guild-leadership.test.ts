import {expect,test} from 'bun:test';
import {communityQuery,studioCommunityLeadership} from './studio-community';
import {checkGuildLeadershipEditor,guildLeadershipCommand,guildMasterForTransfer,verifyGuildLeadershipChange} from './public/studio/guild-leadership-model.js';
import {auditSummary} from './public/studio/audit-app.js';

const guildId='94fdc146-70ba-4c98-b053-1ddf408a2201';
const successorId='94fdc146-70ba-4c98-b053-1ddf408a2202';
const masterId='94fdc146-70ba-4c98-b053-1ddf408a2203';
const operationId='94fdc146-70ba-4c98-b053-1ddf408a2204';
const fingerprint='A'.repeat(64),confirmationToken='0'.repeat(64);
const review={guildId,successorId,operationId,fingerprint,apply:false};
const approval={...review,apply:true,confirmationToken};
const successor={id:successorId,name:'QANext',status:'BattleMaster'};
const master={id:masterId,name:'QAFormer',status:'GuildMaster'};
const guild={id:guildId,name:'QAGold',members:[successor,master]};
const before={guildId,guildName:guild.name,successorLevel:200,
 formerMaster:{characterId:masterId,characterName:master.name,rank:'GuildMaster'},
 successor:{characterId:successorId,characterName:successor.name,rank:'BattleMaster'},
};
const after={...before,formerMaster:{...before.formerMaster,rank:'NormalMember'},successor:{...before.successor,rank:'GuildMaster'}};
const change={guildId,successorId,operationId,before,after};
const preview={change,confirmationToken,affectedObjects:2,expiresAt:'2026-11-30T00:00:00.000Z',restartRequired:false};
const request=(cookie='OpenMU.AdminPanel.Auth=example; studio_session=local')=>
 new Request('http://127.0.0.1:8091/api/studio-community/leadership',{headers:{host:'127.0.0.1:8091',cookie}});

test('leadership validates the exact two saved roster identities and discloses no offline account information',()=>{
 const editor={state:before,unavailable:null,fingerprint};
 expect(guildMasterForTransfer(guild)).toEqual(master);
 expect(guildMasterForTransfer({...guild,members:[master,{...master,id:operationId}]})).toBeNull();
 expect(checkGuildLeadershipEditor(editor,guild,successor)).toEqual(editor);
 expect(checkGuildLeadershipEditor({...editor,unavailable:'online',fingerprint:null},guild,successor).unavailable).toBe('online');
 expect(()=>checkGuildLeadershipEditor({...editor,unavailable:'online'},guild,successor)).toThrow();
 expect(()=>checkGuildLeadershipEditor({...editor,state:{...before,accountId:operationId}},guild,successor)).toThrow();
 expect(()=>checkGuildLeadershipEditor(editor,guild,{...successor,name:'Another'})).toThrow();
});

test('leadership preserves the exact before/after ranks and requires explicit apply and confirmation',()=>{
 expect(guildLeadershipCommand(review)).toEqual(review);
 expect(guildLeadershipCommand(approval)).toEqual(approval);
 expect(verifyGuildLeadershipChange(preview,review)).toEqual(preview);
 expect(verifyGuildLeadershipChange({status:'applied',change},approval).change.after).toEqual(after);
 expect(()=>guildLeadershipCommand({...review,confirmationToken})).toThrow();
 expect(()=>guildLeadershipCommand({...review,apply:true})).toThrow();
 expect(()=>guildLeadershipCommand({...review,formerMaster:masterId})).toThrow();
 expect(()=>verifyGuildLeadershipChange({...preview,affectedObjects:1},review)).toThrow();
 expect(()=>verifyGuildLeadershipChange({...preview,change:{...change,after:{...after,formerMaster:before.formerMaster}}},review)).toThrow();
 expect(()=>verifyGuildLeadershipChange({...preview,change:{...change,operationId:masterId}},review)).toThrow();
 expect(()=>verifyGuildLeadershipChange({...preview,change:{...change,after:{...after,successor:{...after.successor,characterId:operationId}}}},review)).toThrow();
});

test('leadership bridge forwards only the native cookie to its fixed route and rejects invalid results',async()=>{
 expect(communityQuery('leadership',new URLSearchParams({guildId:guildId.toUpperCase(),successorId})).toString())
  .toBe('guildId='+guildId+'&successorId='+successorId);
 for(const query of ['guildId='+guildId,'guildId='+guildId+'&successorId='+successorId+'&successorId='+masterId]){
  expect(()=>communityQuery('leadership',new URLSearchParams(query))).toThrow();
 }
 const fetcher=(async(url:string,init:RequestInit)=>{
  expect(url).toBe('http://127.0.0.1:8090/api/studio-community/leadership');
  expect(init).toMatchObject({method:'POST',headers:{Cookie:'OpenMU.AdminPanel.Auth=example',Origin:'http://127.0.0.1:8091','Content-Type':'application/json'}});
  expect(JSON.parse(String(init.body))).toEqual(review);
  return Response.json(preview);
 }) as typeof fetch;
 expect(await studioCommunityLeadership(request(),review,fetcher)).toEqual(preview);
 await expect(studioCommunityLeadership(request('studio_session=local'),review,fetcher)).rejects.toMatchObject({status:428});
 await expect(studioCommunityLeadership(request(),approval,(async()=>Response.json(preview)) as typeof fetch)).rejects.toMatchObject({status:503});
});

test('leadership audit shows both character names and ranks and distinguishes a review from a saved receipt',()=>{
 const payload={arguments:{change},result:{}};
 expect(auditSummary('studio_guild_leadership',payload)).toEqual({
  fields:[
   {key:'formerMaster',before:'QAFormer · Guild Master',after:'QAFormer · Member'},
   {key:'successor',before:'QANext · Battle Master',after:'QANext · Guild Master'},
  ],
  target:{kind:'guild',value:'QAGold'},recorded:false,
 });
 expect(auditSummary('studio_guild_leadership',{...payload,result:{change}}).recorded).toBeTrue();
 expect(auditSummary('studio_guild_leadership',{...payload,result:{change:{...change,after:before}}}).fields).toEqual([]);
});
