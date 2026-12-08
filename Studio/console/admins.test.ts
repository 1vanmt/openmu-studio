import {expect,test} from 'bun:test';
import {handleStudioAdmins,studioAdminsRead,studioApiKeyChange,studioAdminUserChange,studioOwnPassword} from './studio-admins';
import {
 adminUserCommand,apiKeyCommand,ownPasswordCommand,toolGroupsValid,passwordProblem,loginNameValid,
 checkUserList,checkApiKeyList,checkMe,verifyApiKeyApplied,verifyUserReview,userActions,
} from './public/studio/admins-model.js';
import {renderAdminsPage,reviewLines} from './public/studio/admins-app.js';

const self='94fdc146-70ba-4c98-b053-1ddf408a2201';
const other='94fdc146-70ba-4c98-b053-1ddf408a2202';
const third='94fdc146-70ba-4c98-b053-1ddf408a2203';
const op='94fdc146-70ba-4c98-b053-1ddf408a2209';
const token='a'.repeat(64);
const key='omu_'+'Ab-_'.repeat(10)+'xyz';
const future=()=>new Date(Date.now()+240000).toISOString();
const json=(value:any,status=200)=>Response.json(value,{status});
const request=(cookie='OpenMU.AdminPanel.Auth=cookievalue; mu_console=not-forwarded',host='127.0.0.1:8091',method='GET',body?:unknown)=>
 new Request('http://'+host+'/api/studio-admins/x',{method,headers:{host,cookie,'content-type':'application/json',origin:'http://'+host},...(body===undefined?{}:{body:JSON.stringify(body)})});
const user=(id:string,extra:any={})=>({id,loginName:'admin'+id.slice(-1),roles:'Administrator',isTwoFactorEnabled:false,isDisabled:false,isLockedOut:false,
 lastLoginAt:null,createdAt:'2026-12-01T10:00:00',isSelf:false,isBootstrap:false,...extra});
const userList=(items:any[])=>({items,total:items.length,roles:['Viewer','Operator','Administrator'],selfIsBootstrap:false,minimumPasswordLength:12,maximumPasswordLength:100});

test('tool groups mirror OpenMU AdminToolGroups.IsValid',()=>{
 for(const value of ['','   ','players_get','players_*','players_get, world_*','a_b'])expect(toolGroupsValid(value)).toBe(true);
 for(const value of ['ab','Players_get','players-get','players_get,','1a_b','players','_ab','players_get;x_y','x'.repeat(1001)])expect(toolGroupsValid(value)).toBe(false);
 expect(toolGroupsValid(null as any)).toBe(false);
});

test('login names and passwords follow the panel rules',()=>{
 expect(loginNameValid('ops.admin@site')).toBe(true);
 for(const value of ['ab','with space','ñandu','x'.repeat(101)])expect(loginNameValid(value)).toBe(false);
 expect(passwordProblem('short')).toBe('short');
 expect(passwordProblem('x'.repeat(101))).toBe('long');
 expect(passwordProblem('twelve chars!','twelve chars?')).toBe('mismatch');
 expect(passwordProblem('a\nvery long password')).toBe('control');
 expect(passwordProblem('twelve chars!','twelve chars!')).toBeNull();
});

test('user commands send a password only when applying create or password',()=>{
 const base={operationId:op,apply:false};
 expect(adminUserCommand({...base,action:'create',loginName:'newadmin',role:'Operator'})).toMatchObject({action:'create',userId:null,password:null,confirmationToken:null});
 expect(()=>adminUserCommand({...base,action:'create',loginName:'newadmin',role:'Operator',password:'twelve chars!'})).toThrow();
 expect(adminUserCommand({action:'create',loginName:'newadmin',role:'Operator',password:'twelve chars!',operationId:op,apply:true,confirmationToken:token}).password).toBe('twelve chars!');
 expect(()=>adminUserCommand({action:'create',loginName:'newadmin',role:'Operator',password:'short',operationId:op,apply:true,confirmationToken:token})).toThrow();
 expect(()=>adminUserCommand({action:'delete',userId:other,operationId:op,apply:true,confirmationToken:token,password:'twelve chars!'})).toThrow();
 expect(()=>adminUserCommand({...base,action:'role',userId:other,role:'CashShop'})).toThrow();
 expect(()=>adminUserCommand({...base,action:'delete',userId:other,role:'Viewer'})).toThrow();
 expect(()=>adminUserCommand({...base,action:'delete',userId:other,extra:true})).toThrow();
 expect(()=>adminUserCommand({...base,action:'delete',userId:'00000000-0000-0000-0000-000000000000'})).toThrow();
 expect(()=>adminUserCommand({action:'delete',userId:other,operationId:op,apply:true})).toThrow();
 expect(()=>ownPasswordCommand({operationId:op,apply:false,currentPassword:'x'})).toThrow();
 expect(ownPasswordCommand({operationId:op,apply:true,confirmationToken:token,currentPassword:'old',newPassword:'twelve chars!'}).newPassword).toBe('twelve chars!');
});

test('API key commands validate roles and tool groups like the panel',()=>{
 const base={operationId:op,apply:false};
 expect(apiKeyCommand({...base,action:'create',name:'launcher',role:'CashShop',allowedToolGroups:' players_* '}).allowedToolGroups).toBe('players_*');
 expect(()=>apiKeyCommand({...base,action:'create',name:'launcher',role:'Owner',allowedToolGroups:''})).toThrow();
 expect(()=>apiKeyCommand({...base,action:'create',name:'launcher',role:'Viewer',allowedToolGroups:'Players'})).toThrow();
 expect(()=>apiKeyCommand({...base,action:'create',name:'  ',role:'Viewer',allowedToolGroups:''})).toThrow();
 expect(()=>apiKeyCommand({...base,action:'enable',apiKeyId:other,allowedToolGroups:''})).toThrow();
 expect(()=>apiKeyCommand({...base,action:'create',name:'launcher',role:'Viewer',allowedToolGroups:'',keyHash:'x'})).toThrow();
});

test('lists keep only explicit non-secret fields',()=>{
 const list=checkUserList(userList([user(self,{isSelf:true,passwordHash:'x',securityStamp:'y'})]));
 expect(Object.keys(list.items[0])).not.toContain('passwordHash');
 expect(Object.keys(list.items[0])).not.toContain('securityStamp');
 expect(()=>checkUserList({...userList([user(self)]),roles:['Viewer','Administrator']})).toThrow();
 expect(()=>checkUserList(userList([user(self,{isSelf:true}),user(other,{isSelf:true})]))).toThrow();
 const keys=checkApiKeyList({items:[{id:other,name:'launcher',keyPrefix:'omu_Ab12Cd34',roles:'Viewer',allowedToolGroups:'',isDisabled:false,createdAt:'2026-12-01T10:00:00Z',keyHash:'secret'}],total:1,roles:['Viewer','Operator','Administrator','CashShop']});
 expect(JSON.stringify(keys)).not.toContain('secret');
 expect(()=>checkApiKeyList({items:[{id:other,name:'x',keyPrefix:key,roles:'Viewer',allowedToolGroups:'',isDisabled:false,createdAt:'2026-12-01'}],total:1,roles:['Viewer','Operator','Administrator','CashShop']})).toThrow();
 expect(()=>checkMe({id:self,loginName:'a',roles:'Administrator',isBootstrap:true,isTwoFactorEnabled:false,canChangePassword:true,remainingRecoveryCodes:0,lastLoginAt:null,createdAt:'2026-12-01',minimumPasswordLength:12,maximumPasswordLength:100})).toThrow();
});

test('the plain key is accepted only once, on create, and must match its prefix',()=>{
 const command=apiKeyCommand({action:'create',name:'launcher',role:'Viewer',allowedToolGroups:'',operationId:op,apply:true,confirmationToken:token});
 const applied={status:'applied',action:'create',apiKeyId:other,name:'launcher',keyPrefix:key.slice(0,12),role:'Viewer',allowedToolGroups:'',isDisabled:false,createdKey:key};
 expect(verifyApiKeyApplied(command,applied).createdKey).toBe(key);
 expect(()=>verifyApiKeyApplied(command,{...applied,keyPrefix:'omu_zzzzzzzz'})).toThrow();
 expect(()=>verifyApiKeyApplied(command,{...applied,createdKey:undefined})).toThrow();
 const disable=apiKeyCommand({action:'disable',apiKeyId:other,operationId:op,apply:true,confirmationToken:token});
 expect(()=>verifyApiKeyApplied(disable,{...applied,action:'disable'})).toThrow();
});

test('a review must describe exactly the requested change',()=>{
 const command=adminUserCommand({action:'role',userId:other,role:'Viewer',operationId:op,apply:false});
 const change={action:'role',userId:other,loginName:'admin2',beforeRole:'Administrator',afterRole:'Viewer',isTwoFactorEnabled:false,endsSessions:true};
 expect(verifyUserReview(command,{change,confirmationToken:token,expiresAt:future()}).change.afterRole).toBe('Viewer');
 expect(()=>verifyUserReview(command,{change:{...change,afterRole:'Operator'},confirmationToken:token,expiresAt:future()})).toThrow();
 expect(()=>verifyUserReview(command,{change:{...change,userId:third},confirmationToken:token,expiresAt:future()})).toThrow();
 expect(()=>verifyUserReview(command,{change,confirmationToken:token,expiresAt:new Date(Date.now()-1000).toISOString()})).toThrow();
});

test('self, bootstrap and the last enabled Administrator are protected in the page',()=>{
 const list=checkUserList(userList([user(self,{isSelf:true}),user(other),user(third,{roles:'Viewer'})]));
 expect(userActions(list.items[0],list)).toEqual({role:false,demote:false,password:false,resetTwoFactor:false,delete:false});
 expect(userActions(list.items[1],list).delete).toBe(true);
 const alone=checkUserList(userList([user(self,{isSelf:true,isBootstrap:false,roles:'Viewer'}),user(other),user(third,{roles:'Administrator',isDisabled:true})]));
 expect(userActions(alone.items[1],alone)).toMatchObject({role:true,demote:false,delete:false});
 expect(userActions(alone.items[2],alone).delete).toBe(true);
});

test('bridge forwards only the OpenMU cookie to the fixed loopback route and validates the answer',async()=>{
 const calls:any[]=[];
 const fetcher=async(url:string,settings:RequestInit)=>{calls.push([url,settings]);return json(userList([user(self,{isSelf:true})]));};
 const result=await studioAdminsRead(request(),'users',new URLSearchParams(),fetcher as any);
 expect(result.items[0].id).toBe(self);
 expect(calls[0][0]).toBe('http://127.0.0.1:8090/api/studio-admins/users');
 expect(calls[0][1]).toMatchObject({method:'GET',redirect:'manual',cache:'no-store',headers:{Cookie:'OpenMU.AdminPanel.Auth=cookievalue'}});
 await expect(studioAdminsRead(request('mu_console=only'),'users',new URLSearchParams(),fetcher as any)).rejects.toMatchObject({status:428});
 await expect(studioAdminsRead(request(undefined,'evil.test:8091'),'users',new URLSearchParams(),fetcher as any)).rejects.toMatchObject({status:403});
 await expect(studioAdminsRead(request(),'users',new URLSearchParams({x:'1'}),fetcher as any)).rejects.toMatchObject({status:400});
 expect(calls.length).toBe(1);
 const denied=async()=>new Response(null,{status:403});
 await expect(studioAdminsRead(request(),'users',new URLSearchParams(),denied as any)).rejects.toMatchObject({status:428});
});

test('reviews never carry a password and applies send it once',async()=>{
 const bodies:any[]=[];
 const fetcher=async(url:string,settings:RequestInit)=>{
  const body=JSON.parse(String(settings.body));bodies.push(body);
  expect(settings.headers).toMatchObject({Origin:'http://127.0.0.1:8091','Content-Type':'application/json'});
  return body.apply
   ?json({status:'applied',action:'create',userId:third,loginName:'newadmin',role:'Operator'})
   :json({change:{action:'create',userId:null,loginName:'newadmin',beforeRole:null,afterRole:'Operator',isTwoFactorEnabled:false,endsSessions:false},confirmationToken:token,expiresAt:future()});
 };
 const review=await studioAdminUserChange(request(),{action:'create',loginName:'newadmin',role:'Operator',operationId:op,apply:false},fetcher as any);
 expect(review.confirmationToken).toBe(token);
 const applied=await studioAdminUserChange(request(),{action:'create',loginName:'newadmin',role:'Operator',operationId:op,apply:true,confirmationToken:token,password:'twelve chars!'},fetcher as any);
 expect(applied).toEqual({status:'applied',action:'create',userId:third,loginName:'newadmin'});
 expect(bodies[0].password).toBeNull();
 expect(bodies[1].password).toBe('twelve chars!');
 expect(JSON.stringify(applied)).not.toContain('twelve');
});

test('refusals are shown bounded and uncertain applies ask to check the result',async()=>{
 const refused=async()=>json({error:'The last enabled Administrator can\'t be demoted or deleted.\u0007'},409);
 await expect(studioAdminUserChange(request(),{action:'delete',userId:other,operationId:op,apply:false},refused as any))
  .rejects.toMatchObject({status:409,message:'The last enabled Administrator can\'t be demoted or deleted.'});
 const broken=async()=>new Response('x',{status:500});
 await expect(studioOwnPassword(request(),{operationId:op,apply:true,confirmationToken:token,currentPassword:'old password',newPassword:'twelve chars!'},broken as any))
  .rejects.toMatchObject({status:503});
 const wrongKey=async()=>json({status:'applied',action:'create',apiKeyId:other,name:'launcher',keyPrefix:'omu_Ab12Cd34',role:'Viewer',createdKey:'not-a-key'});
 await expect(studioApiKeyChange(request(),{action:'create',name:'launcher',role:'Viewer',allowedToolGroups:'',operationId:op,apply:true,confirmationToken:token},wrongKey as any))
  .rejects.toMatchObject({status:503});
});

test('route handler serves only its own paths and does not echo request bodies',async()=>{
 const reply=(value:any,status=200)=>Response.json(value,{status});
 expect(await handleStudioAdmins(request(),new URL('http://127.0.0.1:8091/api/studio-accounts/audit'),{json:reply})).toBeNull();
 const unknown=await handleStudioAdmins(request(),new URL('http://127.0.0.1:8091/api/studio-admins/everything'),{json:reply});
 expect(unknown!.status).toBe(404);
 const bad=await handleStudioAdmins(request(undefined,undefined,'POST',{action:'create',loginName:'a b',role:'Viewer',password:'secret password',operationId:op,apply:false}),
  new URL('http://127.0.0.1:8091/api/studio-admins/users/change'),{json:reply,fetcher:(async()=>{throw Error('unexpected');}) as any});
 expect(bad!.status).toBe(400);
 expect(await bad!.text()).not.toContain('secret password');
});

test('page markup escapes data, protects the own row and shows a new key once',()=>{
 const t=(es:string)=>es;
 const users=checkUserList(userList([user(self,{isSelf:true,loginName:'<b>me</b>'}),user(other)]));
 const page=renderAdminsPage({tab:'users',users,keys:null,me:null,loading:false,busy:false,failure:null,accessStatus:0,pending:null,result:null,editor:null,createdKey:null},{t});
 expect(page).toContain('&lt;b&gt;me&lt;/b&gt;');
 expect(page).not.toContain('<b>me</b>');
 expect(page).toMatch(new RegExp('data-admins-action="review-delete-user" data-id="'+self+'" disabled'));
 const keys=checkApiKeyList({items:[],total:0,roles:['Viewer','Operator','Administrator','CashShop']});
 const shown=renderAdminsPage({tab:'keys',users:null,keys,me:null,loading:false,busy:false,failure:null,accessStatus:0,pending:null,result:null,editor:null,createdKey:{name:'launcher',key,copied:null}},{t});
 expect(shown.split(key).length-1).toBe(1);
 const pending={kind:'user',review:{change:{action:'delete',loginName:'admin2',beforeRole:'Administrator'},expiresAt:future(),confirmationToken:token}};
 expect(reviewLines(pending,t).map(([label]:any)=>label)).toEqual(['Usuario','Rol','Acción']);
 const review=renderAdminsPage({tab:'users',users,keys:null,me:null,loading:false,busy:false,failure:null,accessStatus:0,pending,result:null,editor:null,createdKey:null},{t});
 expect(review).not.toContain(token);
 expect(review).not.toContain('data-admins-form');
});

test('an empty list explains that the bootstrap user is managed in the configuration',()=>{
 const t=(es:string)=>es;
 const empty=checkUserList({...userList([]),selfIsBootstrap:true});
 const page=renderAdminsPage({tab:'users',users:empty,keys:null,me:null,loading:false,busy:false,failure:null,accessStatus:0,pending:null,result:null,editor:null,createdKey:null},{t});
 expect(page).toContain('admins-bootstrap-note');
 const stored=checkUserList(userList([user(self,{isSelf:true}),user(other)]));
 expect(renderAdminsPage({tab:'users',users:stored,keys:null,me:null,loading:false,busy:false,failure:null,accessStatus:0,pending:null,result:null,editor:null,createdKey:null},{t})).not.toContain('admins-bootstrap-note');
});
test('applied user changes and own password changes report back so Studio can end those sessions',async()=>{
 const reply=(value:any,status=200)=>Response.json(value,{status});
 const seen:any[]=[];
 const onApplied=(path:string,result:any)=>{seen.push([path,result.action,result.userId]);return {studioSessionsEnded:1};};
 const applied=async()=>json({status:'applied',action:'delete',userId:other,loginName:'admin2',role:'Administrator'});
 const response=await handleStudioAdmins(request(undefined,undefined,'POST',{action:'delete',userId:other,operationId:op,apply:true,confirmationToken:token}),
  new URL('http://127.0.0.1:8091/api/studio-admins/users/change'),{json:reply,fetcher:applied as any,onApplied});
 expect(await response!.json()).toEqual({status:'applied',action:'delete',userId:other,loginName:'admin2',studioSessionsEnded:1});
 const own=async()=>json({status:'applied',action:'ownPassword',userId:self,loginName:'admin1',signInAgain:true});
 const ownResponse=await handleStudioAdmins(request(undefined,undefined,'POST',{operationId:op,apply:true,confirmationToken:token,currentPassword:'old password!',newPassword:'twelve chars!'}),
  new URL('http://127.0.0.1:8091/api/studio-admins/me/password'),{json:reply,fetcher:own as any,onApplied:()=>({localPasswordStale:true})});
 const ownBody=await ownResponse!.json();
 expect(ownBody).toMatchObject({status:'applied',localPasswordStale:true});
 expect(JSON.stringify(ownBody)).not.toContain('twelve');
 // Reviews are not applied changes: nothing is ended for them.
 const review=async()=>json({change:{action:'delete',userId:other,loginName:'admin2',beforeRole:'Administrator',afterRole:'Administrator',isTwoFactorEnabled:false,endsSessions:true},confirmationToken:token,expiresAt:future()});
 await handleStudioAdmins(request(undefined,undefined,'POST',{action:'delete',userId:other,operationId:op,apply:false}),new URL('http://127.0.0.1:8091/api/studio-admins/users/change'),{json:reply,fetcher:review as any,onApplied});
 expect(seen).toEqual([['users/change','delete',other]]);
 // A failing hook never hides that OpenMU applied the change.
 const kept=await handleStudioAdmins(request(undefined,undefined,'POST',{action:'delete',userId:other,operationId:op,apply:true,confirmationToken:token}),
  new URL('http://127.0.0.1:8091/api/studio-admins/users/change'),{json:reply,fetcher:applied as any,onApplied:()=>{throw new Error('disk');}});
 expect(kept!.status).toBe(200);
});
