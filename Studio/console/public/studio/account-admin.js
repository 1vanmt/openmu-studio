// Account and character administration: what OpenMU's own account editor offers, each change reviewed, confirmed once and audited.
import {ACCOUNT_ADMIN_ACTIONS,accountAdminCommand} from './account-admin-model.js';

export function accountAdminLabels(t){
 return {
  email:t('Correo','E-mail'),securityCode:'Security Code',vaultZen:t('Zen del Vault','Vault Zen'),vaultPassword:t('Contraseña del Vault','Vault password'),
  vaultExtended:t('Vault ampliado','Extended Vault'),chatBan:t('Bloqueo de chat','Chat ban'),unlockClasses:t('Clases desbloqueadas','Unlocked classes'),
  createCharacter:t('Crear personaje','Create character'),deleteCharacter:t('Borrar personaje','Delete character'),rename:t('Renombrar personaje','Rename character'),
  heroState:t('Estado PK','PK status'),characterStatus:'CharacterStatus',inventoryExtensions:t('Ampliaciones de Inventory','Inventory extensions'),resets:t('Contador de Resets','Resets count'),
 };
}

/** Explains each change in both languages; OpenMU's own notes are English only. */
export function accountAdminNotes(action,after,t,before={}){
 return {
  securityCode:after?.securityCode==='none'?[t('Sin Security Code, el juego pide la contraseña de la cuenta para borrar personajes y expulsar miembros de la Guild.','Without a Security Code, the game asks for the account password to delete characters and kick Guild members.')]:[],
  vaultPassword:[t('El Vault se abrirá sin PIN hasta que el jugador defina uno nuevo.','The Vault opens without a PIN until the player sets a new one.')],
  chatBan:after?.chatBanHours?[t('El bloqueo empieza al confirmar y dura ','The ban starts when you confirm and lasts ')+after.chatBanHours+t(' h.',' h.')]:[t('El jugador podrá volver a escribir en el chat.','The player can chat again.')],
  unlockClasses:[t('Los personajes que ya existen conservan su clase.','Existing characters keep their class.')],
  createCharacter:[t('El personaje empieza como uno creado en el juego: Stats iniciales de la clase, mapa de inicio, teclas por defecto y los Items y Skills iniciales de los plug-ins del servidor.','The character starts like one created in the game: class start Stats, home map, default keys and the starting Items and Skills of the server plug-ins.')],
  deleteCharacter:[t('Se borran para siempre el personaje, su Equipment, los Items del Inventory, su Zen, Skills, Quests y cartas. El Vault queda en la cuenta.','The character, its Equipment, Inventory Items, Zen, Skills, Quests and letters are deleted permanently. The Vault stays with the account.')],
  rename:[t('Amigos, cartas y rankings mostrarán el nombre nuevo; las cartas antiguas conservan el remitente anterior.','Friends, letters and rankings show the new name; old letters keep the old sender name.'),
   t('Los amigos conectados verán el nombre nuevo cuando vuelvan a entrar al juego.','Friends who are online see the new name after they log in again.'),
   ...(after?.linkedCharacterName?[t('La vinculación con Discord pasa al nombre nuevo.','The Discord link follows the new name.')]:[])],
  characterStatus:before?.characterStatus==='GameMaster'?[t('El personaje pierde los comandos de Game Master del juego.','The character loses the game’s Game Master commands.')]:[],
  resets:[t('Solo cambia el contador: Level, Experience, Stats, Points, Zen e Items no cambian. No es un Reset jugable.','Only the counter changes: Level, Experience, Stats, Points, Zen and Items stay. This is not a gameplay Reset.')],
 }[action]??[];
}

// Identifiers OpenMU binds into the review; the names next to them are what people read.
const BOUND_ONLY=new Set(['classId','unlockedClassIds']);
const fieldLabels=t=>({
 eMail:t('Correo','E-mail'),securityCode:'Security Code',vaultZen:t('Zen del Vault','Vault Zen'),vaultPassword:t('Contraseña del Vault','Vault password'),
 isVaultExtended:t('Vault ampliado','Extended Vault'),chatBanUntil:t('Chat bloqueado hasta','Chat banned until'),chatBanHours:t('Horas de bloqueo','Ban hours'),
 unlockedClasses:t('Clases desbloqueadas','Unlocked classes'),characterCount:t('Personajes','Characters'),name:t('Nombre','Name'),characterClass:t('Clase','Class'),
 slot:t('Posición','Slot'),homeMap:t('Mapa de inicio','Home map'),level:'Level',masterLevel:'Master Level',resets:'Resets',zen:'Zen',itemCount:'Items',
 equippedCount:t('Items equipados','Equipped Items'),letterCount:t('Cartas','Letters'),skillCount:'Skills',questCount:'Quests',deleted:t('Borrado','Deleted'),
 linkedCharacterName:t('Personaje vinculado (Discord)','Linked character (Discord)'),heroState:'HeroState',playerKillCount:t('Kills PK','Player kills'),stateRemainingSeconds:t('Segundos restantes del estado','State seconds left'),
 characterStatus:'CharacterStatus',inventoryExtensions:t('Ampliaciones de Inventory','Inventory extensions'),
});

export function formatAdminValue(value,t){
 if(value===null||value===undefined||value==='')return '—';
 if(typeof value==='boolean')return value?t('Sí','Yes'):t('No','No');
 if(Array.isArray(value))return value.length?value.join(', '):'—';
 if(value==='set')return t('definido','set');
 if(value==='none')return t('sin definir','not set');
 if(value==='changed')return t('nuevo valor','new value');
 if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(value)&&Number.isFinite(Date.parse(value)))
  return new Intl.DateTimeFormat(t('es-PE','en-US'),{dateStyle:'short',timeStyle:'short'}).format(new Date(value));
 return String(value);
}

/** Builds the exact command of one form; throws a readable message when a value is missing. */
export function accountAdminPayload(action,snapshot,values,t){
 const shape=ACCOUNT_ADMIN_ACTIONS[action];
 if(!shape)throw Error(t('Acción desconocida.','Unknown action.'));
 const payload={action,loginName:snapshot.account.loginName,accountId:snapshot.account.id,fingerprint:snapshot.fingerprint,operationId:values.operationId??crypto.randomUUID(),apply:false};
 if(shape.character)payload.characterId=values.characterId;
 for(const key of ['text','number','flag','classId','classIds','choice','confirmName'])if(shape[key])payload[key]=values[key];
 try{return accountAdminCommand(payload);}catch{throw Error(t('Revisa los valores del formulario.','Check the form values.'));}
}

export function openAccountAdmin({loginName,api,esc,t,onChanged=async()=>{},originalAdmin='',readOnly=false}){
 if(document.getElementById('studio-account-admin'))return;
 const labels=accountAdminLabels(t),fields=fieldLabels(t);
 const dialog=document.createElement('dialog');
 dialog.id='studio-account-admin';
 dialog.className='studio-account-review account-admin-dialog';
 dialog.setAttribute('aria-labelledby','account-admin-title');
 dialog.innerHTML='<header><h2 id="account-admin-title">'+t('Administrar cuenta','Manage account')+' · '+esc(loginName)+'</h2><button type="button" class="button ghost" data-close aria-label="'+t('Cerrar','Close')+'">×</button></header>'
  +'<p class="small" role="status" data-status></p><p class="small" data-original hidden><a href="'+esc(originalAdmin)+'/login" target="_blank" rel="noopener">'+t('Iniciar sesión en OpenMU','Sign in to OpenMU')+' ↗</a></p>'
  +'<section data-review hidden class="account-admin-review" aria-live="polite"></section><div data-body><p class="small muted">'+t('Consultando la cuenta…','Reading the account…')+'</p></div>';
 const body=dialog.querySelector('[data-body]'),reviewPane=dialog.querySelector('[data-review]'),status=dialog.querySelector('[data-status]'),original=dialog.querySelector('[data-original]');
 const opener=document.activeElement;
 let snapshot=null,busy=false,pending=null;
 const say=(text,error=false)=>{status.textContent=text;status.classList.toggle('account-admin-ok',!error);};
 dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
 dialog.addEventListener('close',()=>{dialog.remove();if(opener?.isConnected)opener.focus({preventScroll:true});});
 dialog.querySelector('[data-close]').addEventListener('click',()=>{if(!busy)dialog.close();});

 async function load(){
  try{snapshot=await api('studio-account-admin/account?loginName='+encodeURIComponent(loginName));render();}
  catch(error){body.innerHTML='';say(error.message,true);original.hidden=error.status!==428;}
 }
 const disabled=()=>readOnly||snapshot.online?' disabled':'';
 const reviewButton=(danger=false)=>'<button type="submit" class="button'+(danger?' danger':'')+'"'+disabled()+'>'+t('Revisar','Review')+'</button>';
 const form=(action,inner,{character=null,danger=false,note=''}={})=>'<form class="account-admin-form" data-admin-action="'+action+'"'+(character?' data-character="'+esc(character.id)+'"':'')+'><fieldset><legend>'+esc(labels[action])+'</legend>'+inner+(note?'<small class="muted">'+note+'</small>':'')+reviewButton(danger)+'</fieldset></form>';
 const option=(value,text,selected)=>'<option value="'+esc(value)+'"'+(selected?' selected':'')+'>'+esc(text)+'</option>';

 function characterHTML(row){
  const rules=snapshot.rules,guild=row.guild;
  const summary=esc(row.name)+' · '+esc(row.characterClass??t('Clase sin datos','Class unavailable'))+(row.level!==null?' · Level '+row.level:'')+' · Resets '+(row.resets??0)+(guild?' · Guild '+esc(guild.name??'')+' ('+esc(guild.position)+')':'');
  const lost=t('Se perderán ','This deletes ')+row.itemCount+' Items ('+row.equippedCount+t(' equipados',' equipped')+'), '+row.zen+' Zen, '+row.skillCount+' Skills, '+row.questCount+' Quests '+t('y ','and ')+row.letterCount+t(' cartas.',' letters.');
  return '<details class="account-admin-character" data-character-row="'+esc(row.id)+'"><summary>'+summary+'</summary>'
   +form('rename','<label>'+t('Nombre nuevo','New name')+'<input name="text" maxlength="10" pattern="[A-Za-z0-9]{3,10}" required value="'+esc(row.name)+'" autocomplete="off" spellcheck="false"></label>',{character:row,note:guild?t('Un miembro de Guild no se puede renombrar desde Studio.','A Guild member can’t be renamed from Studio.'):''})
   +form('heroState','<label>HeroState<select name="choice">'+rules.heroStates.map(value=>option(value,value,value===row.heroState)).join('')+'</select></label><label>'+t('Kills PK','Player kills')+'<input name="number" type="number" min="0" max="'+rules.maximumPlayerKillCount+'" step="1" required value="'+row.playerKillCount+'"></label>',{character:row,note:t('Normal y los estados de héroe tienen 0 kills; PlayerKillWarning, PlayerKiller1stStage y PlayerKiller2ndStage necesitan 1, 2 y 3 como mínimo.','Normal and hero states have 0 kills; PlayerKillWarning, PlayerKiller1stStage and PlayerKiller2ndStage need at least 1, 2 and 3.')})
   +form('characterStatus','<label>CharacterStatus<select name="choice">'+(rules.characterStatuses.includes(row.status)?'':'<option value="'+esc(row.status)+'" selected disabled>'+esc(row.status)+'</option>')+rules.characterStatuses.map(value=>option(value,value,value===row.status)).join('')+'</select></label>',{character:row,note:t('Studio puede bloquear, desbloquear o quitar GameMaster; no puede dar GameMaster.','Studio can ban, unban or remove GameMaster; it can’t grant GameMaster.')})
   +form('inventoryExtensions','<label>'+t('Ampliaciones','Extensions')+'<input name="number" type="number" min="0" max="'+rules.maximumInventoryExtensions+'" step="1" required value="'+row.inventoryExtensions+'"></label>',{character:row,note:t('Para quitar una ampliación, primero vacíala de Items.','To remove an extension, first empty it of Items.')})
   +form('resets','<label>Resets<input name="number" type="number" min="0" max="'+rules.maximumResets+'" step="1" required value="'+(row.resets??0)+'"></label>',{character:row,note:t('Corrige solo el contador (máximo ','Corrects only the counter (maximum ')+rules.maximumResets+'). '+t('El Reset jugable se hace en el juego con sus reglas.','A gameplay Reset happens in game, with its own rules.')})
   +form('deleteCharacter','<p class="small">'+lost+'</p>'+(guild?'<p class="small muted">'+t('Como en el juego, un miembro de Guild no se puede borrar: primero debe salir de la Guild.','Like in the game, a Guild member can’t be deleted: it must leave the Guild first.')+'</p>':'')+'<label>'+t('Escribe «','Type “')+esc(row.name)+t('» para confirmar','” to confirm')+'<input name="confirmName" maxlength="10" autocomplete="off" spellcheck="false" required></label>',{character:row,danger:true})
   +'</details>';
 }

 function render(){
  const account=snapshot.account,vault=snapshot.vault,rules=snapshot.rules;
  const chatActive=account.chatBanUntil!==null;
  body.innerHTML=(snapshot.online?'<p class="removal-warning" role="note">'+t('La cuenta está conectada. Desconéctala para hacer cambios: el juego guardaría encima de ellos.','The account is online. Disconnect it to make changes: the game would save over them.')+'</p>':'')
   +(readOnly?'<p class="small muted">'+t('Esta versión de prueba solo permite consultar.','This preview is read-only.')+'</p>':'')
   +'<h3>'+t('Cuenta','Account')+'</h3>'
   +form('email','<label>'+t('Correo (vacío = quitar)','E-mail (empty = remove)')+'<input name="text" type="email" maxlength="254" value="'+esc(account.eMail)+'" autocomplete="off" spellcheck="false"></label>')
   +form('securityCode','<p class="small">'+t('Actual: ','Current: ')+formatAdminValue(account.hasSecurityCode?'set':'none',t)+'</p><label>'+t('Nuevo Security Code (vacío = quitar)','New Security Code (empty = remove)')+'<input name="text" type="password" maxlength="10" autocomplete="off"></label>')
   +form('chatBan','<p class="small">'+(chatActive?t('Chat bloqueado hasta ','Chat banned until ')+formatAdminValue(account.chatBanUntil,t):t('Sin bloqueo de chat.','No chat ban.'))+'</p><label>'+t('Duración','Duration')+'<select name="number">'+rules.chatBanHours.map(hours=>option(hours,hours<24?hours+' h':(hours/24)+t(' día(s)',' day(s)'),hours===24)).join('')+(chatActive?option(0,t('Quitar bloqueo','Remove ban'),false):'')+'</select></label>')
   +(snapshot.unlockableClasses.length?form('unlockClasses','<div class="account-admin-checks">'+snapshot.unlockableClasses.map(row=>'<label><input type="checkbox" name="classIds" value="'+esc(row.id)+'"'+(row.unlocked?' checked':'')+'> '+esc(row.name)+'</label>').join('')+'</div>'):'')
   +'<h3>Vault</h3>'
   +form('vaultZen','<label>Zen ('+t('máximo ','maximum ')+vault.maximumZen+')<input name="number" type="number" min="0" max="'+Math.max(0,vault.maximumZen)+'" step="1" required value="'+vault.zen+'"></label>')
   +(vault.hasPassword?form('vaultPassword','<p class="small">'+t('El Vault tiene contraseña (PIN).','The Vault has a password (PIN).')+'</p>'):'')
   +form('vaultExtended','<label class="account-admin-inline"><input type="checkbox" name="flag"'+(vault.isExtended?' checked':'')+'> '+t('Vault ampliado','Extended Vault')+'</label>',{note:vault.extendedItemCount?vault.extendedItemCount+t(' Items en la parte ampliada.',' Items in the extended part.'):''})
   +'<h3>'+t('Personajes','Characters')+' <span>'+snapshot.characters.length+'/'+rules.maximumCharacters+'</span></h3>'
   +(rules.freeSlot!==null&&snapshot.classes.length
    ?form('createCharacter','<label>'+t('Nombre','Name')+'<input name="text" maxlength="10" pattern="[A-Za-z0-9]{3,10}" required autocomplete="off" spellcheck="false"></label><label>'+t('Clase','Class')+'<select name="classId">'+snapshot.classes.map(row=>option(row.id,row.name,false)).join('')+'</select></label>')
    :'<p class="small muted">'+(rules.freeSlot===null?t('La cuenta no tiene posiciones libres para personajes.','The account has no free character slot.'):t('No hay clases que se puedan crear.','No class can be created.'))+'</p>')
   +snapshot.characters.map(characterHTML).join('');
 }

 function valuesOf(formElement){
  const action=formElement.dataset.adminAction,shape=ACCOUNT_ADMIN_ACTIONS[action],elements=formElement.elements,values={};
  if(shape.character)values.characterId=formElement.dataset.character;
  if(shape.text)values.text=action==='securityCode'?String(elements.namedItem('text').value):String(elements.namedItem('text').value).trim();
  if(shape.number){const raw=String(elements.namedItem('number').value).trim();values.number=/^\d{1,10}$/.test(raw)?Number(raw):NaN;}
  if(shape.flag)values.flag=elements.namedItem('flag').checked;
  if(shape.classId)values.classId=String(elements.namedItem('classId').value);
  if(shape.classIds)values.classIds=[...formElement.querySelectorAll('input[name=classIds]:checked')].map(input=>input.value);
  if(shape.choice)values.choice=String(elements.namedItem('choice').value);
  if(shape.confirmName)values.confirmName=String(elements.namedItem('confirmName').value).trim();
  return {action,values};
 }

 function showReview(command,review){
  const change=review.change,character=snapshot.characters.find(row=>row.id.toLowerCase()===command.characterId);
  const rows=key=>Object.entries(change[key]).filter(([name])=>!BOUND_ONLY.has(name)).map(([name,value])=>'<div><dt>'+esc(fields[name]??name)+'</dt><dd>'+esc(formatAdminValue(value,t))+'</dd></div>').join('');
  const danger=command.action==='deleteCharacter';
  reviewPane.innerHTML='<p class="eyebrow">'+t('VISTA PREVIA DE OPENMU','OPENMU REVIEW')+'</p><h3>'+esc(labels[command.action])+(character?' · '+esc(character.name):'')+'</h3>'
   +'<div class="account-admin-diff"><div><h4>'+t('Antes','Before')+'</h4><dl>'+rows('before')+'</dl></div><div><h4>'+t('Después','After')+'</h4><dl>'+rows('after')+'</dl></div></div>'
   +accountAdminNotes(command.action,change.after,t,change.before).map(note=>'<p class="small'+(danger?' removal-warning':' muted')+'">'+esc(note)+'</p>').join('')
   +'<p class="small muted">'+t('Esta confirmación es de un solo uso y vence en unos minutos.','Confirm once. This review expires in a few minutes.')+'</p>'
   +'<footer><button type="button" class="button" data-review-cancel>'+t('Cancelar','Cancel')+'</button><button type="button" class="button primary'+(danger?' item-removal-button':'')+'" data-review-apply>'+(danger?t('Borrar definitivamente','Delete permanently'):t('Confirmar cambio','Confirm change'))+'</button></footer>';
  reviewPane.hidden=false;body.hidden=true;
  reviewPane.querySelector('[data-review-apply]').focus();
 }
 function closeReview(){pending=null;reviewPane.hidden=true;reviewPane.innerHTML='';body.hidden=false;}

 function offerRecovery(){
  const recovery=document.createElement('button');
  recovery.type='button';recovery.className='button';recovery.textContent=t('Comprobar resultado','Check outcome');
  reviewPane.querySelector('footer')?.replaceChildren(recovery);
  recovery.addEventListener('click',async()=>{
   if(busy)return;busy=true;recovery.disabled=true;
   try{
    const result=await api('studio-accounts/status',{});
    if(result.pending){say(t('Audit History aún no confirma el resultado.','Audit History has not confirmed the outcome yet.'),true);return;}
    say(result.outcome==='Succeeded'&&result.operationId===pending?.operationId?t('OpenMU confirma que el cambio se aplicó.','OpenMU confirms the change was applied.'):t('No hay una operación pendiente. Revisa la cuenta antes de repetir.','There is no pending operation. Check the account before repeating.'));
    closeReview();await load();await onChanged();
   }catch(error){say(error.message,true);original.hidden=error.status!==428;}
   finally{busy=false;recovery.disabled=false;}
  });
 }

 body.addEventListener('submit',async event=>{
  const formElement=event.target.closest('form[data-admin-action]');
  if(!formElement)return;
  event.preventDefault();
  if(busy||!snapshot||snapshot.online||readOnly)return;
  let command;
  try{const {action,values}=valuesOf(formElement);command=accountAdminPayload(action,snapshot,values,t);}
  catch(error){say(error.message,true);return;}
  busy=true;say('');
  try{
   const review=await api('studio-account-admin/change',command);
   pending={...command,confirmationToken:review.confirmationToken,expiresAt:review.expiresAt};
   showReview(command,review);
  }catch(error){say(error.message,true);original.hidden=error.status!==428;if(error.status===409)await load();}
  finally{busy=false;}
 });
 reviewPane.addEventListener('click',async event=>{
  if(busy)return;
  if(event.target.closest('[data-review-cancel]')){closeReview();return;}
  if(!event.target.closest('[data-review-apply]')||!pending)return;
  if(Date.parse(pending.expiresAt)<=Date.now()){say(t('La revisión venció. Vuelve a revisar.','The review expired. Review again.'),true);closeReview();return;}
  busy=true;event.target.disabled=true;say('');
  try{
   const result=await api('studio-account-admin/change',{...pending,expiresAt:undefined,apply:true});
   const created=result.result?.name;
   say(pending.action==='createCharacter'&&created?t('Personaje creado: ','Character created: ')+created:t('Cambio aplicado.','Change applied.'));
   closeReview();busy=false;await load();await onChanged();
  }catch(error){
   say(error.message,true);original.hidden=error.status!==428;
   if(error.status===503||error.status===409)offerRecovery();else closeReview();
  }finally{busy=false;}
 });
 document.body.append(dialog);
 dialog.showModal();
 load();
}
