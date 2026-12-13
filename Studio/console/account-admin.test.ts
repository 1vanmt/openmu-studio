import {expect,test} from 'bun:test';
import {handleStudioAccountAdmin,studioAccountAdminChange,studioAccountAdminRead} from './studio-account-admin';
import {accountChange,studioAccountChange} from './studio-accounts';
import {ACCOUNT_ADMIN_ACTIONS,accountAdminCommand,accountAdminQuery,verifyAccountAdminChange,verifyAccountAdminRead} from './public/studio/account-admin-model.js';
import {accountAdminLabels,accountAdminNotes,accountAdminPayload,formatAdminValue} from './public/studio/account-admin.js';

const accountId='94fdc146-70ba-4c98-b053-1ddf408a2201';
const characterId='94fdc146-70ba-4c98-b053-1ddf408a2202';
const classId='94fdc146-70ba-4c98-b053-1ddf408a2203';
const operationId='94fdc146-70ba-4c98-b053-1ddf408a2204';
const fingerprint='AB'.repeat(32);
const token='cd'.repeat(32);
const es=(spanish:string)=>spanish;
const en=(_:string,english:string)=>english;
const cookie='OpenMU.AdminPanel.Auth=example; studio_session=not-forwarded';
const request=(path:string,init:RequestInit={},host='127.0.0.1:8091')=>new Request('http://'+host+path,{...init,headers:{host,cookie,...(init.headers??{})}});
const json=(value:unknown,status=200)=>Response.json(value,{status});

const base={action:'vaultZen',loginName:'adminqa',accountId,fingerprint,operationId,apply:false,number:250000};

function snapshot(){
 return {schemaVersion:1,fingerprint,online:false,
  account:{id:accountId,loginName:'adminqa',state:'Normal',eMail:'qa@example.com',hasSecurityCode:true,chatBanUntil:null,registrationDate:'2026-01-01T00:00:00Z',unlockedClassIds:[]},
  vault:{zen:5000,maximumZen:1000000,hasPassword:true,isExtended:true,itemCount:3,extendedItemCount:1},
  rules:{maximumCharacters:5,freeSlot:2,characterNameRegex:null,maximumInventoryExtensions:4,chatBanHours:[1,6,24,72,168,720],maximumPlayerKillCount:1000,resetFeature:'disabled',resetLimit:null,maximumResets:10000,heroStates:['New','Normal'],characterStatuses:['Normal','Banned','GameMaster']},
  classes:[{id:classId,name:'Dark Knight',number:16}],unlockableClasses:[{id:classId,name:'Magic Gladiator',number:48,unlocked:false}],
  characters:[{id:characterId,name:'HeroQA',characterClass:'Dark Knight',slot:0,level:200,masterLevel:null,resets:3,status:'Normal',heroState:'Normal',playerKillCount:0,inventoryExtensions:2,zen:1000,itemCount:19,equippedCount:8,extensionItemCounts:[0,1,0,0],letterCount:0,questCount:0,skillCount:22,guild:null}]};
}

test('every action accepts exactly its own values and nothing else',()=>{
 const samples:Record<string,Record<string,unknown>>={
  email:{text:'new@example.com'},securityCode:{text:''},vaultZen:{number:0},vaultPassword:{},vaultExtended:{flag:false},chatBan:{number:24},
  unlockClasses:{classIds:[classId.toUpperCase()]},createCharacter:{text:'KnightQA',classId},deleteCharacter:{characterId,confirmName:'HeroQA'},
  rename:{characterId,text:'HeroQA2'},heroState:{characterId,number:0,choice:'Normal'},characterStatus:{characterId,choice:'Banned'},
  inventoryExtensions:{characterId,number:4},resets:{characterId,number:3},
 };
 expect(Object.keys(samples).sort()).toEqual(Object.keys(ACCOUNT_ADMIN_ACTIONS).sort());
 for(const [action,values] of Object.entries(samples)){
  const command=accountAdminCommand({action,loginName:'adminqa',accountId:accountId.toUpperCase(),fingerprint:fingerprint.toLowerCase(),operationId,apply:false,...values});
  expect(command.accountId).toBe(accountId);
  expect(command.fingerprint).toBe(fingerprint);
  if(action==='unlockClasses')expect(command.classIds).toEqual([classId]);
  expect(()=>accountAdminCommand({action,loginName:'adminqa',accountId,fingerprint,operationId,apply:false,...values,extra:1})).toThrow();
  expect(()=>accountAdminCommand({action,loginName:'adminqa',accountId,fingerprint,operationId,apply:true,...values})).toThrow();
  expect(accountAdminCommand({action,loginName:'adminqa',accountId,fingerprint,operationId,apply:true,confirmationToken:token,...values}).apply).toBe(true);
 }
 for(const bad of [
  {...base,action:'deleteAccount'},{...base,action:'__proto__'},{...base,loginName:'a b'},{...base,accountId:'00000000-0000-0000-0000-000000000000'},
  {...base,fingerprint:'x'},{...base,number:-1},{...base,number:1.5},{...base,number:'5'},{...base,characterId},
  {...base,action:'email',number:undefined,text:'a\u0007b'},{...base,action:'rename',number:undefined,text:'Name'},
  {...base,action:'unlockClasses',number:undefined,classIds:[classId,classId]},{...base,action:'heroState',number:0,characterId,choice:'Bad State'},
 ])expect(()=>accountAdminCommand(bad)).toThrow();
 expect(accountAdminQuery(new URLSearchParams({loginName:'adminqa'}))).toBe('adminqa');
 for(const query of ['','loginName=a','loginName=adminqa&x=1','loginName=admin%20qa'])expect(()=>accountAdminQuery(new URLSearchParams(query))).toThrow();
});

test('receipts must name exactly the reviewed account, character and operation',()=>{
 const command=accountAdminCommand({action:'resets',loginName:'adminqa',accountId,fingerprint,operationId,apply:false,characterId,number:3});
 const change={action:'resets',loginName:'adminqa',accountId,characterId,operationId,character:{id:characterId,name:'HeroQA'},before:{resets:0},after:{resets:3},notes:[]};
 const preview={change,confirmationToken:token,expiresAt:new Date(Date.now()+60000).toISOString()};
 expect(verifyAccountAdminChange(preview,command).confirmationToken).toBe(token);
 expect(()=>verifyAccountAdminChange({...preview,expiresAt:new Date(Date.now()-1).toISOString()},command)).toThrow();
 expect(()=>verifyAccountAdminChange({...preview,change:{...change,characterId:classId}},command)).toThrow();
 expect(()=>verifyAccountAdminChange({...preview,change:{...change,loginName:'other'}},command)).toThrow();
 expect(()=>verifyAccountAdminChange({...preview,change:{...change,operationId:accountId}},command)).toThrow();
 const applied={...command,apply:true,confirmationToken:token};
 expect(verifyAccountAdminChange({status:'applied',change},applied).status).toBe('applied');
 expect(()=>verifyAccountAdminChange({status:'pending',change},applied)).toThrow();
 const account=accountAdminCommand({...base});
 expect(()=>verifyAccountAdminChange({...preview,change:{...change,action:'vaultZen',characterId:null,character:null}},account)).not.toThrow();
 expect(()=>verifyAccountAdminChange({...preview,change:{...change,action:'vaultZen'}},account)).toThrow();
});

test('the snapshot is checked before the page shows it',()=>{
 expect(verifyAccountAdminRead(snapshot(),'adminqa').characters).toHaveLength(1);
 expect(()=>verifyAccountAdminRead(snapshot(),'other')).toThrow();
 const broken=[
  (value:any)=>{value.fingerprint='x';},(value:any)=>{value.account.hasSecurityCode='yes';},(value:any)=>{value.vault.zen=-1;},
  (value:any)=>{value.characters[0].id='nope';},(value:any)=>{value.characters=Array(101).fill(value.characters[0]);},(value:any)=>{value.online='no';},
 ];
 for(const breakIt of broken){const value=snapshot();breakIt(value);expect(()=>verifyAccountAdminRead(value,'adminqa')).toThrow();}
});

test('read forwards only the OpenMU cookie to the fixed account route',async()=>{
 let calls=0;
 const fetcher=async(url:URL,init:RequestInit)=>{
  calls++;
  expect(String(url)).toBe('http://127.0.0.1:8090/api/studio-account-admin/account?loginName=adminqa');
  expect(init).toMatchObject({redirect:'manual',cache:'no-store',headers:{Cookie:'OpenMU.AdminPanel.Auth=example'}});
  return json(snapshot());
 };
 expect((await studioAccountAdminRead(request('/'),new URLSearchParams({loginName:'adminqa'}),fetcher as typeof fetch)).fingerprint).toBe(fingerprint);
 await expect(studioAccountAdminRead(request('/'),new URLSearchParams({loginName:'adminqa'}),(async()=>json({...snapshot(),fingerprint:'x'})) as any)).rejects.toMatchObject({status:503});
 await expect(studioAccountAdminRead(request('/'),new URLSearchParams({loginName:'adminqa'}),(async()=>new Response(null,{status:302})) as any)).rejects.toMatchObject({status:428});
 await expect(studioAccountAdminRead(request('/'),new URLSearchParams({loginName:'adminqa'}),(async()=>new Response(null,{status:404})) as any)).rejects.toMatchObject({status:404});
 await expect(studioAccountAdminRead(request('/',{},'192.168.1.4:8091'),new URLSearchParams({loginName:'adminqa'}),fetcher as typeof fetch)).rejects.toMatchObject({status:403});
 expect(calls).toBe(1);
});

test('changes go through the dispatch marker, are refused in preview mode and keep OpenMU validation messages',async()=>{
 const sent:any[]=[];
 const preview={change:{action:'vaultZen',loginName:'adminqa',accountId,characterId:null,operationId,character:null,before:{vaultZen:5000},after:{vaultZen:250000},notes:[]},confirmationToken:token,expiresAt:new Date(Date.now()+60000).toISOString()};
 const fetcher=async(url:string,init:RequestInit)=>{
  sent.push({url,init,body:JSON.parse(String(init.body))});
  return json(preview);
 };
 const serialized:any[]=[];
 const serialize=async(command:any,dispatch:()=>Promise<unknown>)=>{serialized.push(command);return dispatch();};
 const post=(value:unknown)=>request('/api/studio-account-admin/change',{method:'POST',body:JSON.stringify(value),headers:{'content-type':'application/json'}});
 const response=await handleStudioAccountAdmin(post(base),new URL('http://127.0.0.1:8091/api/studio-account-admin/change'),{json,previewMode:false,serialize:serialize as any,fetcher:fetcher as any});
 expect(response!.status).toBe(200);
 expect((await response!.json()).confirmationToken).toBe(token);
 expect(serialized).toHaveLength(1);
 expect(sent[0].url).toBe('http://127.0.0.1:8090/api/studio-account-admin/change');
 expect(sent[0].init.headers).toEqual({Cookie:'OpenMU.AdminPanel.Auth=example',Origin:'http://127.0.0.1:8091','Content-Type':'application/json'});
 expect(sent[0].body).toEqual({...base,fingerprint});

 const refused=await handleStudioAccountAdmin(post(base),new URL('http://127.0.0.1:8091/api/studio-account-admin/change'),{json,previewMode:true,serialize:serialize as any,fetcher:fetcher as any});
 expect(refused!.status).toBe(403);
 expect(serialized).toHaveLength(1);
 await expect(handleStudioAccountAdmin(post({...base,extra:true}),new URL('http://127.0.0.1:8091/api/studio-account-admin/change'),{json,previewMode:false,serialize:serialize as any,fetcher:fetcher as any})).rejects.toMatchObject({status:400});
 expect(await handleStudioAccountAdmin(post(base),new URL('http://127.0.0.1:8091/api/other'),{json,previewMode:false,serialize:serialize as any})).toBeNull();

 const message=async(status:number,body:unknown)=>studioAccountAdminChange(request('/'),base,(async()=>json(body,status)) as any).catch(error=>error);
 expect(await message(400,{error:'Use Vault Zen from 0 to 1000000.'})).toMatchObject({status:400,message:'OpenMU: Use Vault Zen from 0 to 1000000.'});
 expect((await message(400,{error:'<script>'+'x'.repeat(400)})).message).not.toContain('<script>');
 expect(await message(409,{error:'changed'})).toMatchObject({status:409});
 expect(await message(500,{})).toMatchObject({status:503});
 expect(await message(200,{...preview,change:{...preview.change,loginName:'other'}})).toMatchObject({status:503});
});

test('a new account may carry the reviewed e-mail and Security Code',async()=>{
 const create={action:'create',loginName:'NewQA1',apply:false,operationId,eMail:'qa@example.com',securityCode:'778899'};
 expect(accountChange(create)).toMatchObject({eMail:'qa@example.com',securityCode:'778899'});
 for(const bad of [{...create,eMail:'not-an-address'},{...create,securityCode:'a b'},{...create,securityCode:'12'},{action:'password',loginName:'NewQA1',accountId,apply:false,operationId,eMail:'qa@example.com'}])
  expect(()=>accountChange(bad)).toThrow();
 const review=(eMail:string,securityCode:string)=>(async()=>json({change:{action:'create',loginName:'NewQA1',accountId:null,serverId:null,eMail,securityCode},confirmationToken:token,expiresAt:new Date(Date.now()+60000).toISOString()})) as any;
 expect(await studioAccountChange(request('/'),create,review('qa@example.com','set'))).toMatchObject({confirmationToken:token});
 await expect(studioAccountChange(request('/'),create,review('other@example.com','set'))).rejects.toMatchObject({status:503});
 await expect(studioAccountChange(request('/'),create,review('qa@example.com','none'))).rejects.toMatchObject({status:503});
});

test('page helpers build exact commands and explain changes in both languages',()=>{
 const value=snapshot();
 expect(accountAdminPayload('resets',value,{characterId,number:4,operationId},en)).toEqual({action:'resets',loginName:'adminqa',accountId,fingerprint,operationId,apply:false,characterId,number:4});
 expect(()=>accountAdminPayload('resets',value,{characterId,number:Number.NaN},en)).toThrow('Check the form values.');
 expect(()=>accountAdminPayload('resets',value,{characterId,number:Number.NaN},es)).toThrow('Revisa los valores del formulario.');
 const spanish=accountAdminLabels(es),english=accountAdminLabels(en);
 for(const action of Object.keys(ACCOUNT_ADMIN_ACTIONS)){expect(spanish[action as keyof typeof spanish]).toBeTruthy();expect(english[action as keyof typeof english]).toBeTruthy();}
 expect(accountAdminNotes('deleteCharacter',{},en)[0]).toContain('Vault stays');
 expect(accountAdminNotes('deleteCharacter',{},es)[0]).toContain('Vault queda');
 expect(accountAdminNotes('resets',{},en)[0]).toContain('not a gameplay Reset');
 expect(formatAdminValue(null,en)).toBe('—');
 expect(formatAdminValue(true,es)).toBe('Sí');
 expect(formatAdminValue('none',en)).toBe('not set');
 expect(formatAdminValue(['Magic Gladiator','Dark Lord'],en)).toBe('Magic Gladiator, Dark Lord');
});
test('route refusals and review notes are bilingual and never offer GameMaster',async()=>{
 const route=(path:string,method:string,previewMode=false)=>handleStudioAccountAdmin(request(path,{method}),new URL('http://127.0.0.1:8091'+path),{json,previewMode,serialize:(async()=>{throw Error('no dispatch');}) as any});
 for(const [path,method] of [['/api/studio-account-admin/account','POST'],['/api/studio-account-admin/change','GET']]){
  const response=await route(path,method);
  expect(response!.status).toBe(405);
  expect(await response!.json()).toEqual({error:'Método no disponible.',errorEn:'Method not allowed.'});
 }
 const preview=await route('/api/studio-account-admin/change','POST',true);
 expect(preview!.status).toBe(403);
 expect((await preview!.json()).errorEn).toContain('read-only');
 await expect(studioAccountAdminRead(request('/',{},'example.test:8091'),new URLSearchParams({loginName:'adminqa'}))).rejects.toMatchObject({status:403,message:'Host no permitido. / Host not allowed.'});
 await expect(route('/api/studio-account-admin/change?x=1','POST')).rejects.toMatchObject({status:400,message:expect.stringContaining('exact route')});

 expect(accountAdminNotes('characterStatus',{characterStatus:'Normal'},en,{characterStatus:'GameMaster'})[0]).toContain('loses');
 expect(accountAdminNotes('characterStatus',{characterStatus:'Banned'},en,{characterStatus:'Normal'})).toEqual([]);
 expect(accountAdminNotes('securityCode',{securityCode:'none'},en)[0]).toContain('kick Guild members');
 expect(accountAdminNotes('securityCode',{securityCode:'none'},es)[0]).toContain('expulsar miembros de la Guild');
 const rename=accountAdminNotes('rename',{name:'HeroQA2',linkedCharacterName:'HeroQA2'},en);
 expect(rename.join(' ')).toContain('log in again');
 expect(rename.join(' ')).toContain('Discord');
 expect(accountAdminNotes('rename',{name:'HeroQA2',linkedCharacterName:null},es).join(' ')).not.toContain('Discord');
});
