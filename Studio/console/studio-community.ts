import {adminCookie,WorldAccessError} from './world-bridge';
import {guildNoticeCommand,verifyGuildNoticeChange} from './public/studio/guild-notice-model.js';
import {guildRankCommand,verifyGuildRankChange} from './public/studio/guild-rank-model.js';
import {guildLeadershipCommand,verifyGuildLeadershipChange} from './public/studio/guild-leadership-model.js';
import {guildMembershipBody,guildMembershipCommand,verifyGuildMembershipChange} from './public/studio/guild-membership-model.js';
import {openMuUrl} from './openmu-endpoint';

const routes={
 guilds:['text','offset'],
 guild:['id'],
 rank:['guildId','characterId'],
 leadership:['guildId','successorId'],
 alliance:['id'],
 roster:['id'],
 rankings:['type','period'],
} as const;
type View=keyof typeof routes;
const minigames=['DevilSquare','BloodCastle','ChaosCastle','IllusionTemple','Doppelganger','Kanturu','ImperialGuardian'];
const guid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const zero='00000000-0000-0000-0000-000000000000';
const controls=/[\u0000-\u001f\u007f-\u009f]/u;
const invalid=()=>new WorldAccessError('Los datos de la consulta de Guilds y Rankings son inválidos.',400);
const login=()=>new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);
const unavailable=()=>new WorldAccessError('No se pudo consultar Guilds y Rankings en OpenMU.',503);
/** A write whose outcome OpenMU did not confirm: it may or may not have been applied. */
const unconfirmed=()=>new WorldAccessError('OpenMU no confirmó el cambio de Guild. Comprueba la Guild y Auditoría antes de repetir. / OpenMU did not confirm the Guild change. Check the Guild and Audit before repeating.',503);

export function communityQuery(view:string,params:URLSearchParams){
 if(!Object.hasOwn(routes,view))throw new WorldAccessError('Consulta de Guilds y Rankings no disponible.',404);
 const keys:readonly string[]=routes[view as View];
 for(const key of params.keys())if(!keys.includes(key)||params.getAll(key).length!==1)throw invalid();
 if(view==='guilds'){
  const text=params.get('text')??'',offset=params.get('offset')??'0';
  if(text.length>40||controls.test(text)||!/^(?:0|[1-9][0-9]{0,5})$/.test(offset)||Number(offset)>100000)throw invalid();
  return new URLSearchParams({text:text.trim(),offset});
 }
 if(view==='rankings'){
  const type=params.get('type'),period=params.get('period')??'all';
  if(type!==null&&!minigames.includes(type)||!['7','30','all'].includes(period))throw invalid();
  return new URLSearchParams(type===null?{period}:{period,type});
 }
 if(view==='rank'||view==='leadership'){
  const memberKey=view==='rank'?'characterId':'successorId';
  const guildId=params.get('guildId'),memberId=params.get(memberKey);
  if(!guildId||!memberId||!guid.test(guildId)||!guid.test(memberId)||guildId===zero||memberId===zero)throw invalid();
  return new URLSearchParams({guildId:guildId.toLowerCase(),[memberKey]:memberId.toLowerCase()});
 }
 const id=params.get('id');
 if(!id||!guid.test(id)||id===zero)throw invalid();
 return new URLSearchParams({id:id.toLowerCase()});
}

export async function studioCommunityRead(request:Request,view:string,params:URLSearchParams,fetcher:typeof fetch=fetch){
 const query=communityQuery(view,params);
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw login();}
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-community/'+view);
  url.search=query.toString();
  const response=await fetcher(url,{method:'GET',headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'});
  if([301,302,303,307,308,401,403].includes(response.status))throw login();
  if(response.status===404)throw new WorldAccessError('La selección ya no está disponible en OpenMU.',404);
  if(response.status===400)throw invalid();
  if(!response.ok)throw unavailable();
  return await response.json();
 }catch(error){
  if(error instanceof WorldAccessError)throw error;
  throw unavailable();
 }
}

export async function studioCommunityNotice(request:Request,value:unknown,fetcher:typeof fetch=fetch){
 const command=guildNoticeCommand(value);
 const result=await postCommunityChange(request,'notice',command,fetcher);
 try{return verifyGuildNoticeChange(result,command);}catch{throw unconfirmed();}
}

export async function studioCommunityRank(request:Request,value:unknown,fetcher:typeof fetch=fetch){
 const command=guildRankCommand(value);
 const result=await postCommunityChange(request,'rank',command,fetcher);
 try{return verifyGuildRankChange(result,command);}catch{throw unconfirmed();}
}

export async function studioCommunityLeadership(request:Request,value:unknown,fetcher:typeof fetch=fetch){
 const command=guildLeadershipCommand(value);
 const result=await postCommunityChange(request,'leadership',command,fetcher);
 try{return verifyGuildLeadershipChange(result,command);}catch{throw unconfirmed();}
}

export async function studioCommunityMembership(request:Request,value:unknown,fetcher:typeof fetch=fetch){
 const command=guildMembershipCommand(value);
 const result=await postCommunityChange(request,'membership',guildMembershipBody(command),fetcher);
 try{return verifyGuildMembershipChange(result,command);}catch{throw unconfirmed();}
}

async function postCommunityChange(request:Request,view:'notice'|'rank'|'leadership'|'membership',command:unknown,fetcher:typeof fetch){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw login();}
 try{
  const response=await fetcher(openMuUrl(host)+'/api/studio-community/'+view,{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(30000),cache:'no-store',
  });
  if([301,302,303,307,308,401,403].includes(response.status))throw login();
  if(response.status===400)throw invalid();
  if(response.status===409)throw new WorldAccessError(view==='notice'
   ?'El aviso o la Guild cambiaron. Actualiza la ficha antes de volver a revisar.'
   :view==='membership'?'La Guild, sus miembros conectados o sus relaciones cambiaron. Actualiza la ficha. / The Guild, its online members or its relationships changed. Refresh the profile.'
   :'El miembro, la conexión o el cargo cambió. Actualiza la ficha antes de volver a revisar.',409);
  if(!response.ok)throw unconfirmed();
  return await response.json();
 }catch(error){
  if(error instanceof WorldAccessError)throw error;
  throw unconfirmed();
 }
}
