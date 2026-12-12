// Turns /api/search results into the rows the Ctrl K dialog shows. Pure, so it can be tested without a page.

const STATES={Normal:['Activa','Active'],Banned:['Bloqueada','Banned'],TemporarilyBanned:['Bloqueo temporal','Temporarily banned'],GameMaster:['Game Master','Game Master'],GameMasterInvisible:['Game Master invisible','Invisible Game Master'],Spectator:['Espectador','Spectator']};

export function searchEntries(result,language='es'){
 const text=(es,en)=>language==='en'?en:es;
 if(!result||typeof result!=='object')return [];
 const rows=[];
 for(const character of Array.isArray(result.characters)?result.characters:[]){
  if(typeof character?.name!=='string'||typeof character?.accountName!=='string')continue;
  const detail=[character.className,Number.isInteger(character.level)?'Level '+character.level:'',text('cuenta ','account ')+character.accountName,character.online?text('en línea','online'):''].filter(Boolean).join(' · ');
  rows.push({kind:'character',mark:'☺',label:character.name,detail,href:'/studio/character/?'+new URLSearchParams({account:character.accountName,name:character.name})});
 }
 for(const account of Array.isArray(result.accounts)?result.accounts:[]){
  if(typeof account?.loginName!=='string')continue;
  const query=new URLSearchParams({account:account.loginName});
  if(typeof account.id==='string'&&account.id)query.set('accountId',account.id);
  const state=STATES[account.state];
  rows.push({kind:'account',mark:'▤',label:account.loginName,detail:text('Cuenta','Account')+(state?' · '+text(state[0],state[1]):account.state?' · '+account.state:''),href:'/studio/?'+query});
 }
 for(const item of Array.isArray(result.items)?result.items:[]){
  if(typeof item?.name!=='string'||!/^\d{1,2}\/\d{1,4}$/.test(String(item.code)))continue;
  rows.push({kind:'item',mark:'▦',label:item.name,detail:'Item #'+item.code+' · '+text('dónde cae, quién lo vende','where it drops, who sells it'),href:'/studio/definitions/?'+new URLSearchParams({item:item.code})});
 }
 return rows;
}

/** Why a search may be incomplete or failed, in plain words. `failure` is an HTTP status (0 when Studio did not answer). */
export function searchNotice(result,language='es',failure=null){
 const text=(es,en)=>language==='en'?en:es;
 if(failure!==null){
  return failure===401||failure===428?text('Inicia sesión en Studio y en OpenMU como Administrator para buscar.','Sign in to Studio and OpenMU as Administrator to search.')
   :text('No se pudo buscar: OpenMU no respondió. Comprueba que está encendido e inténtalo de nuevo.','Search failed: OpenMU did not answer. Check that it is running and try again.');
 }
 const notes=[];
 if(result?.charactersComplete===false)notes.push(text('Hay más cuentas que coinciden: puede faltar algún personaje. Escribe más letras.','More accounts match: some characters may be missing. Type more letters.'));
 if(result?.itemsUnavailable===true)notes.push(text('El catálogo de Items no respondió.','The Item catalog did not answer.'));
 return notes.join(' ');
}

export function searchHeading(kind,language='es'){
 const text=(es,en)=>language==='en'?en:es;
 return {section:text('Secciones','Sections'),character:text('Personajes','Characters'),account:text('Cuentas','Accounts'),item:'Items'}[kind]??'';
}
