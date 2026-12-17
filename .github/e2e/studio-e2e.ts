// End-to-end check of Studio against a real, patched OpenMU on a throwaway database (CI only).
// Phases: `key` signs in and creates the Operator API key Studio needs, writing it into
// Studio/state/local.json; `edit` reads an account and a character and changes the character's
// Zen through Studio's review/apply flow; `persisted` checks that change after OpenMU restarted.
// It never prints the admin password or the API key.
import {readFileSync,writeFileSync} from 'node:fs';

const base='http://127.0.0.1:8091';
// E2E_STUDIO_DIR points at the Studio folder when the script runs inside the Studio container.
const studioDir=process.env.E2E_STUDIO_DIR?new URL('file://'+process.env.E2E_STUDIO_DIR.replace(/\/?$/,'/')):new URL('../../Studio/',import.meta.url);
const localPath=new URL('state/local.json',studioDir);
const statePath=new URL('state/e2e-expected.json',studioDir);
const config=JSON.parse(readFileSync(localPath,'utf8'));
const TOOL_GROUPS='accounts_search,accounts_get,characters_get,players_list,players_get,players_teleport,players_give_item,players_set_level,characters_update,characters_add_item,config_describe,config_query,config_get,accounts_set_state,castle_siege_get';
const jar=new Map<string,string>();

function fail(message:string,detail?:unknown):never{
 console.error('FAIL: '+message+(detail===undefined?'':' '+JSON.stringify(detail).slice(0,600)));
 process.exit(1);
}
async function call(method:'GET'|'POST',path:string,body?:unknown){
 const headers:Record<string,string>={Host:'127.0.0.1:8091'};
 if(jar.size)headers.Cookie=[...jar].map(([k,v])=>k+'='+v).join('; ');
 if(method==='POST'){headers.Origin=base;headers['Content-Type']='application/json';}
 const response=await fetch(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
 for(const cookie of response.headers.getSetCookie()){
  const [pair]=cookie.split(';'),at=pair.indexOf('=');
  if(at>0)jar.set(pair.slice(0,at).trim(),pair.slice(at+1).trim());
 }
 const text=await response.text();
 let data:any=text;try{data=JSON.parse(text);}catch{}
 return {status:response.status,data};
}
async function ok(method:'GET'|'POST',path:string,body?:unknown){
 const result=await call(method,path,body);
 if(result.status<200||result.status>=300)fail(`${method} ${path} returned ${result.status}`,result.data?.error??result.data);
 return result.data;
}
async function signIn(){
 const result=await call('POST','/api/login',{username:config.AdminUser,password:config.AdminPassword});
 if(result.status!==200)fail('sign-in returned '+result.status,result.data?.error);
 if(result.data.openMu!=='connected')fail('Studio signed in but OpenMU did not connect',result.data);
 console.log('signed in; OpenMU session connected');
}

async function createKey(){
 await signIn();
 const operationId=crypto.randomUUID();
 const command={action:'create',name:'Studio CI',role:'Operator',allowedToolGroups:TOOL_GROUPS,operationId};
 const review=await ok('POST','/api/studio-admins/api-keys/change',{...command,apply:false});
 if(typeof review.confirmationToken!=='string')fail('no review token for the API key',review);
 const applied=await ok('POST','/api/studio-admins/api-keys/change',{...command,apply:true,confirmationToken:review.confirmationToken});
 if(typeof applied.createdKey!=='string')fail('OpenMU did not return the new key',{status:applied.status});
 config.ConsoleApiKey=applied.createdKey;
 writeFileSync(localPath,JSON.stringify(config,null,2),{mode:0o600});
 console.log('created Operator API key '+applied.keyPrefix+'…');
}

async function editCharacter(){
 await signIn();
 const page=await ok('GET','/api/accounts?'+new URLSearchParams({q:'ancient'}));
 const rows=page.items??page.accounts??page;
 if(!Array.isArray(rows)||!rows.some((row:any)=>row.loginName==='ancient'))fail('account search did not list the ancient test account',page);
 const account=await ok('GET','/api/account?'+new URLSearchParams({name:'ancient'}));
 const characters=account.characters??[];
 const name=characters.map((c:any)=>c?.name).find((n:unknown)=>typeof n==='string');
 if(!name)fail('the ancient account has no characters',Object.keys(account));
 console.log(`account ancient: ${characters.length} character(s), using ${name}`);
 const before=await ok('GET','/api/character?'+new URLSearchParams({name}));
 if(!Number.isSafeInteger(before.money))fail('character Zen is missing',Object.keys(before));
 if(before.online!==false)fail('test character should be offline',{online:before.online});
 const target=before.money+123456;
 const preview=await ok('POST','/api/preview',{action:'stats',characterName:name,changes:{money:target}});
 if(typeof preview.id!=='string')fail('no preview id',preview);
 const applied=await ok('POST','/api/apply',{id:preview.id});
 console.log('applied: '+(applied.title??applied.status??'ok'));
 const after=await ok('GET','/api/character?'+new URLSearchParams({name}));
 if(after.money!==target)fail(`Zen is ${after.money}, expected ${target}`);
 const equipment=Array.isArray(after.items)?after.items.length:Array.isArray(after.character?.items)?after.character.items.length:null;
 console.log(`Zen ${before.money} -> ${after.money}; items read: ${equipment??'n/a'}`);
 writeFileSync(statePath,JSON.stringify({name,money:target}));
}

async function persisted(){
 await signIn();
 const expected=JSON.parse(readFileSync(statePath,'utf8'));
 const now=await ok('GET','/api/character?'+new URLSearchParams({name:expected.name}));
 if(now.money!==expected.money)fail(`after the OpenMU restart Zen is ${now.money}, expected ${expected.money}`);
 console.log(`after the OpenMU restart ${expected.name} still has ${now.money} Zen`);
}

const phase=process.argv[2];
if(phase==='key')await createKey();
else if(phase==='edit')await editCharacter();
else if(phase==='persisted')await persisted();
else fail('unknown phase '+phase);
console.log('PASS '+phase);
