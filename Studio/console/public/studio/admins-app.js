import {openMuOrigin,renderStudioSidebar} from './studio-sidebar.js';
import {studioSignInNotice} from './studio-sign-in-notice.js';
import {bindStudioLanguage,STUDIO_LANGUAGE_EVENT,renderStudioLanguage,studioLanguage} from './navigation-state.js';
import {ADMIN_ROLES,API_KEY_ROLES,PASSWORD_MAX,PASSWORD_MIN,escapeAdmins as esc,loginNameValid,passwordProblem,toolGroupsValid,userActions} from './admins-model.js';

export const ADMIN_TABS=Object.freeze(['users','keys','me']);
const passwordMessages={
 short:['La contraseña necesita al menos '+PASSWORD_MIN+' caracteres.','The password needs at least '+PASSWORD_MIN+' characters.'],
 long:['La contraseña admite como máximo '+PASSWORD_MAX+' caracteres.','The password allows at most '+PASSWORD_MAX+' characters.'],
 control:['La contraseña contiene caracteres no válidos.','The password contains invalid characters.'],
 mismatch:['Las dos contraseñas no coinciden.','The two passwords do not match.'],
};

// OpenMU's own refusals are English; known ones are shown in both languages, anything else as OpenMU wrote it.
const refusalMessages=[
 [/^The last enabled Administrator can't be demoted or deleted\.?$/,'Es el último Administrator activo: no se puede bajar de rol ni eliminar.','It is the last enabled Administrator: it cannot be demoted or deleted.'],
 [/^The last enabled Administrator can't be demoted, disabled or deleted\.?$/,'Es el último Administrator activo: no se puede bajar de rol, desactivar ni eliminar.','It is the last enabled Administrator: it cannot be demoted, disabled or deleted.'],
 [/^This user is not locked out\.?$/,'Este usuario no está bloqueado.','This user is not locked out.'],
 [/^This user is already enabled\.?$/,'Este usuario ya está activo.','This user is already enabled.'],
 [/^This user is already disabled\.?$/,'Este usuario ya está desactivado.','This user is already disabled.'],
 [/^The last user can't be deleted\.?$/,'No se puede eliminar el último usuario.','The last user cannot be deleted.'],
 [/^A user with this login name already exists\.?$/,'Ya existe un usuario con ese nombre.','A user with this login name already exists.'],
 [/^This admin user no longer exists\. Refresh the list\.?$/,'Este usuario ya no existe. Actualiza la lista.','This admin user no longer exists. Refresh the list.'],
 [/^The bootstrap user is defined by the configuration and can't be modified here\.?$/,'El usuario de arranque se define en la configuración y no se puede modificar aquí.','The bootstrap user is defined by the configuration and cannot be modified here.'],
 [/^You can't change your own role, password or second factor, or delete yourself here\. Use My account for your own password\.?$/,'No puedes cambiar tu propio rol, contraseña o doble factor ni eliminarte aquí. Usa Mi cuenta para tu contraseña.','You cannot change your own role, password or second factor, or delete yourself here. Use My account for your own password.'],
 [/^The user already has this role\.?$/,'El usuario ya tiene ese rol.','The user already has this role.'],
 [/^This user has no second factor to reset\.?$/,'Este usuario no tiene doble factor que quitar.','This user has no second factor to reset.'],
 [/^The password of the bootstrap user is defined by the configuration and can't be changed here\.?$/,'La contraseña del usuario de arranque se define en la configuración y no se cambia aquí.','The password of the bootstrap user is defined by the configuration and cannot be changed here.'],
 [/^This user is temporarily locked out\. Wait and try again\.?$/,'Este usuario está bloqueado temporalmente. Espera e inténtalo de nuevo.','This user is temporarily locked out. Wait and try again.'],
 [/^The current password is not correct\.?$/,'La contraseña actual no es correcta.','The current password is not correct.'],
 [/^Use (\d+) to (\d+) characters for the password\.?$/,(a,b)=>'La contraseña necesita de '+a+' a '+b+' caracteres.',(a,b)=>'The password needs '+a+' to '+b+' characters.'],
 [/^Use 3 to 100 characters which are allowed in a login name\.?$/,'Usa de 3 a 100 caracteres permitidos en un nombre de usuario.','Use 3 to 100 characters which are allowed in a login name.'],
 [/^Use 3 to 100 characters for the name\.?$/,'El nombre necesita de 3 a 100 caracteres.','The name needs 3 to 100 characters.'],
 [/^Use a comma separated list of tool names or area_\* patterns\.?$/,'Usa una lista separada por comas de herramientas o áreas (area_*).','Use a comma separated list of tool names or area_* patterns.'],
 [/^This API key no longer exists\. Refresh the list\.?$/,'Esta API key ya no existe. Actualiza la lista.','This API key no longer exists. Refresh the list.'],
 [/^The API key already has this state\.?$/,'La API key ya tiene ese estado.','The API key already has this state.'],
 [/^The API key already has these tool groups\.?$/,'La API key ya tiene esos grupos de herramientas.','The API key already has these tool groups.'],
 [/^The persistence outcome could not be confirmed\. Check the current state before retrying\.?$/,'No se pudo confirmar si el cambio se guardó. Comprueba el estado actual antes de repetirlo.','The persistence outcome could not be confirmed. Check the current state before retrying.'],
 [/^This operation ID has already been used\. Request a new review\.?$/,'Esta revisión ya se usó. Pide una revisión nueva.','This operation ID has already been used. Request a new review.'],
 [/^There are too many (admin users|API keys) to list here\.?$/,'Hay demasiados elementos para listarlos aquí.','There are too many items to list here.'],
 [/^Studio requires a signed-in Administrator user\.?$/,'Studio necesita un usuario Administrator con sesión abierta en OpenMU.','Studio requires a signed-in Administrator user.'],
 [/^The signed-in user no longer exists\.?$/,'El usuario con sesión ya no existe.','The signed-in user no longer exists.'],
];

/** Shows an OpenMU refusal in the page language when it is a known one; otherwise the message as received. */
export function localizeRefusal(message,t){
 const text=String(message??'').trim();
 for(const [pattern,es,en] of refusalMessages){
  const match=pattern.exec(text);
  if(!match)continue;
  const args=match.slice(1);
  return t(typeof es==='function'?es(...args):es,typeof en==='function'?en(...args):en);
 }
 return text;
}

/**
 * What the status check says. OpenMU answers Unknown while it has no record yet, and the change can still be
 * applied later, so only an explicit Failed or Refused is shown as not applied.
 */
export function statusOutcome(outcome,t){
 switch(outcome){
  case 'Succeeded':return {tone:'good',message:t('OpenMU registró el cambio como completado.','OpenMU recorded the change as completed.')};
  case 'Failed':return {tone:'error',message:t('OpenMU registró el cambio como fallido; no se aplicó.','OpenMU recorded the change as failed; it was not applied.')};
  case 'Refused':return {tone:'error',message:t('OpenMU rechazó el cambio; no se aplicó.','OpenMU refused the change; it was not applied.')};
  case 'Pending':return {tone:'info',message:t('El cambio sigue pendiente en Auditoría. No lo repitas hasta comprobar la lista.','The change is still pending in Audit. Do not repeat it before checking the list.'),again:true};
  case 'Unknown':return {tone:'info',message:t('OpenMU todavía no tiene registrado este cambio. Puede que aún se esté aplicando: vuelve a comprobar en un minuto y no lo repitas antes. Si sigue sin constar tras unos minutos, OpenMU no lo recibió.','OpenMU has not recorded this change yet. It may still be applying: check again in a minute and do not repeat it before then. If it is still unknown after a few minutes, OpenMU did not receive it.'),again:true};
  default:return {tone:'info',message:t('Resultado desconocido. Vuelve a comprobar en un minuto.','Unknown result. Check again in a minute.'),again:true};
 }
}

const FORM_NAMES='[data-admins-form]';
/** Reads what is typed in every form of the page, so a redraw can put it back. */
export function captureForms(root){
 const saved={};
 for(const form of root.querySelectorAll(FORM_NAMES)){
  const values={};
  for(const field of form.querySelectorAll('input[name],select[name],textarea[name]'))values[field.name]=field.value;
  saved[form.dataset.adminsForm]=values;
 }
 return saved;
}
/** Puts captured values back into the freshly drawn forms. Unknown forms or options are ignored. */
export function restoreForms(root,saved){
 for(const form of root.querySelectorAll(FORM_NAMES)){
  const values=saved[form.dataset.adminsForm];
  if(!values)continue;
  for(const field of form.querySelectorAll('input[name],select[name],textarea[name]')){
   if(typeof values[field.name]!=='string')continue;
   if(field.tagName==='SELECT'&&![...field.options].some(option=>option.value===values[field.name]))continue;
   field.value=values[field.name];
  }
 }
}
const PASSWORD_FIELDS=['password','confirmation','currentPassword','newPassword'];
/** The same memory without any password field. */
export function withoutPasswords(saved){
 const clean={};
 for(const [form,values] of Object.entries(saved)){
  clean[form]=Object.fromEntries(Object.entries(values).filter(([name])=>!PASSWORD_FIELDS.includes(name)));
 }
 return clean;
}

/** Plain text of one review, for the confirmation card. Never includes a password or key. */
export function reviewLines(pending,t){
 const c=pending.review.change;
 if(pending.kind==='user'){
  const lines={
   create:[[t('Crear administrador','Create admin user'),c.loginName],[t('Rol','Role'),c.afterRole]],
   role:[[t('Usuario','User'),c.loginName],[t('Rol actual','Current role'),c.beforeRole],[t('Rol nuevo','New role'),c.afterRole]],
   password:[[t('Usuario','User'),c.loginName],[t('Acción','Action'),t('Restablecer contraseña','Reset password')]],
   resetTwoFactor:[[t('Usuario','User'),c.loginName],[t('Acción','Action'),t('Quitar el doble factor','Remove the second factor')]],
   unlock:[[t('Usuario','User'),c.loginName],[t('Acción','Action'),t('Desbloquear y poner a cero los intentos fallidos','Unlock and reset failed attempts')]],
   enable:[[t('Usuario','User'),c.loginName],[t('Estado','State'),t('Desactivado','Disabled')+' → '+t('Activo','Enabled')]],
   disable:[[t('Usuario','User'),c.loginName],[t('Rol','Role'),c.beforeRole],[t('Estado','State'),t('Activo','Enabled')+' → '+t('Desactivado','Disabled')]],
   delete:[[t('Usuario','User'),c.loginName],[t('Rol','Role'),c.beforeRole],[t('Acción','Action'),t('Eliminar definitivamente','Delete permanently')]],
  }[c.action];
  return lines;
 }
 if(pending.kind==='key'){
  const state=value=>value===null?'—':value?t('Desactivada','Disabled'):t('Activa','Enabled');
  const groups=value=>value?value:t('Sin restricción (solo el rol)','No restriction (role only)');
  const name=[t('API key','API key'),c.name+(c.keyPrefix?' · '+c.keyPrefix+'…':'')];
  return {
   create:[[t('Nueva API key','New API key'),c.name],[t('Rol','Role'),c.role],[t('Grupos de herramientas','Tool groups'),groups(c.afterToolGroups)]],
   toolGroups:[name,[t('Grupos actuales','Current groups'),groups(c.beforeToolGroups)],[t('Grupos nuevos','New groups'),groups(c.afterToolGroups)]],
   enable:[name,[t('Estado','State'),state(c.beforeDisabled)+' → '+state(c.afterDisabled)]],
   disable:[name,[t('Estado','State'),state(c.beforeDisabled)+' → '+state(c.afterDisabled)]],
   delete:[name,[t('Rol','Role'),c.role],[t('Acción','Action'),t('Eliminar definitivamente','Delete permanently')]],
  }[c.action];
 }
 return [[t('Usuario','User'),c.loginName],[t('Acción','Action'),t('Cambiar mi contraseña','Change my password')]];
}

function reviewWarning(pending,t){
 const c=pending.review.change;
 if(pending.kind==='own')return t('Al aplicar, OpenMU cierra todas tus sesiones. Después tendrás que volver a conectar OpenMU en Studio.','When applied, OpenMU ends all your sessions. You will have to connect OpenMU in Studio again.');
 if(pending.kind==='user'&&c.action==='disable')return t('Las sesiones abiertas de este usuario se cerrarán y no podrá iniciar sesión hasta que lo vuelvas a activar.','Open sessions of this user will be ended and it cannot sign in until you enable it again.');
 if(pending.kind==='user'&&c.endsSessions)return t('Las sesiones abiertas de este usuario se cerrarán.','Open sessions of this user will be ended.');
 if(pending.kind==='key'&&c.action==='create')return t('OpenMU mostrará la clave completa una sola vez. Guárdala en un lugar seguro.','OpenMU will show the full key only once. Store it somewhere safe.');
 if(pending.kind==='key'&&(c.action==='disable'||c.action==='delete'))return t('Las aplicaciones que usen esta clave dejarán de tener acceso.','Applications using this key will lose access.');
 return '';
}

function dateText(value,t){
 if(!value)return '—';
 const date=new Date(value);
 return Number.isFinite(+date)?new Intl.DateTimeFormat(t('es-PE','en-US'),{dateStyle:'short',timeStyle:'short'}).format(date):'—';
}

const passwordInput=(name,label,autocomplete)=>'<label>'+label+'<input type="password" name="'+name+'" autocomplete="'+autocomplete+'" minlength="'+PASSWORD_MIN+'" maxlength="'+PASSWORD_MAX+'" required spellcheck="false"></label>';
const roleOptions=(roles,selected)=>roles.map(role=>'<option value="'+esc(role)+'"'+(role===selected?' selected':'')+'>'+esc(role)+'</option>').join('');
const button=(action,label,{id='',disabled=false,title='',kind=''}={})=>'<button type="button" class="button'+(kind?' '+kind:'')+'" data-admins-action="'+action+'"'+(id?' data-id="'+esc(id)+'"':'')
 +(disabled?' disabled':'')+(title?' title="'+esc(title)+'"':'')+'>'+label+'</button>';

function usersMarkup(state,t){
 const list=state.users;
 if(!list)return '';
 const busy=!!state.pending||state.busy;
 const rows=list.items.map(row=>{
  const allowed=userActions(row,list);
  const why=row.isSelf?t('Usa Mi cuenta para tu propio usuario.','Use My account for your own user.')
   :row.isBootstrap?t('El usuario de arranque se define en la configuración.','The bootstrap user is defined by the configuration.'):'';
  const lastAdmin=t('Es el último Administrator activo.','It is the last enabled Administrator.');
  const badges=[row.isSelf?'<span class="history-badge good">'+t('Tú','You')+'</span>':'',row.isDisabled?'<span class="history-badge attention">'+t('Desactivado','Disabled')+'</span>':'',
   row.isLockedOut?'<span class="history-badge attention">'+t('Bloqueado temporalmente','Locked out')+'</span>':''].join(' ');
  return '<tr'+(state.editor?.id===row.id?' class="selected"':'')+'><td><strong>'+esc(row.loginName)+'</strong> '+badges+'</td><td>'+esc(row.roles)+'</td>'
   +'<td>'+(row.isTwoFactorEnabled?'<span class="history-badge good">'+t('Activo','Enabled')+'</span>':'<span class="history-badge">'+t('Inactivo','Disabled')+'</span>')+'</td>'
   +'<td>'+esc(dateText(row.lastLoginAt,t))+'</td><td class="admins-row-actions">'
   +button('edit-role',t('Rol','Role'),{id:row.id,disabled:busy||!allowed.role,title:why})
   +button('edit-password',t('Contraseña','Password'),{id:row.id,disabled:busy||!allowed.password,title:why})
   +(row.isTwoFactorEnabled?button('review-reset-2fa',t('Quitar 2FA','Reset 2FA'),{id:row.id,disabled:busy||!allowed.resetTwoFactor,title:why}):'')
   +(row.isLockedOut?button('review-unlock-user',t('Desbloquear','Unlock'),{id:row.id,disabled:busy||!allowed.unlock,title:why}):'')
   +(row.isDisabled?button('review-enable-user',t('Activar','Enable'),{id:row.id,disabled:busy||!allowed.enable,title:why})
    :button('review-disable-user',t('Desactivar','Disable'),{id:row.id,disabled:busy||!allowed.disable,title:why||(!allowed.disable?lastAdmin:'')}))
   +button('review-delete-user',t('Eliminar','Delete'),{id:row.id,disabled:busy||!allowed.delete,title:why||(!allowed.delete?(list.items.length>1?lastAdmin:t('No se puede eliminar el último usuario.','The last user cannot be deleted.')):''),kind:'danger'})
   +'</td></tr>';
 }).join('')||'<tr><td colspan="5">'+t('No hay usuarios guardados en la base de datos.','There are no users stored in the database.')+'</td></tr>';
 // OpenMU keeps the bootstrap user in its configuration, not in this list (the same as its own Users page).
 const bootstrapNote=list.selfIsBootstrap||!list.items.length?'<p class="admins-bootstrap-note">'+t('El usuario de arranque (bootstrap) de la configuración de OpenMU no aparece en esta lista: se gestiona en esa configuración.','The bootstrap user from the OpenMU configuration is not listed here: it is managed in that configuration.')+'</p>':'';
 const editing=state.editor&&list.items.find(row=>row.id===state.editor.id);
 let editor='';
 if(editing&&state.editor.type==='role'){
  const allowed=userActions(editing,list);
  const roles=allowed.demote?ADMIN_ROLES:ADMIN_ROLES.filter(role=>role==='Administrator');
  editor='<form class="history-card admins-editor" data-admins-form="role"><h3>'+t('Cambiar el rol de ','Change the role of ')+esc(editing.loginName)+'</h3>'
   +'<label>'+t('Rol nuevo','New role')+'<select name="role">'+roleOptions(roles,editing.roles)+'</select></label>'
   +(!allowed.demote?'<p>'+t('Es el último Administrator activo: no se puede bajar de rol.','It is the last enabled Administrator: it cannot be demoted.')+'</p>':'')
   +'<div class="admins-form-actions"><button class="button primary" type="submit"'+(busy?' disabled':'')+'>'+t('Revisar cambio','Review change')+'</button>'+button('close-editor',t('Cancelar','Cancel'),{kind:'ghost'})+'</div></form>';
 }else if(editing&&state.editor.type==='password'){
  editor='<form class="history-card admins-editor" data-admins-form="password"><h3>'+t('Restablecer la contraseña de ','Reset the password of ')+esc(editing.loginName)+'</h3>'
   +'<p>'+t('Escríbela aquí; Studio la envía una sola vez a OpenMU al confirmar y no la guarda.','Type it here; Studio sends it once to OpenMU when you confirm and does not store it.')+'</p>'
   +passwordInput('password',t('Contraseña nueva','New password'),'new-password')+passwordInput('confirmation',t('Repite la contraseña','Repeat the password'),'new-password')
   +'<div class="admins-form-actions"><button class="button primary" type="submit"'+(busy?' disabled':'')+'>'+t('Revisar cambio','Review change')+'</button>'+button('close-editor',t('Cancelar','Cancel'),{kind:'ghost'})+'</div></form>';
 }
 const create='<form class="history-card admins-editor" data-admins-form="create-user"><h3>'+t('Crear administrador','Create admin user')+'</h3>'
  +'<p>'+t('Nombre de 3 a 100 caracteres (letras, números y - . _ @ +). La contraseña necesita al menos ','Login name of 3 to 100 characters (letters, digits and - . _ @ +). The password needs at least ')+PASSWORD_MIN+t(' caracteres.',' characters.')+'</p>'
  +'<div class="admins-grid"><label>'+t('Usuario','Login name')+'<input name="loginName" autocomplete="off" spellcheck="false" minlength="3" maxlength="100" required></label>'
  +'<label>'+t('Rol','Role')+'<select name="role">'+roleOptions(ADMIN_ROLES,'Administrator')+'</select></label>'
  +passwordInput('password',t('Contraseña','Password'),'new-password')+passwordInput('confirmation',t('Repite la contraseña','Repeat the password'),'new-password')+'</div>'
  +'<div class="admins-form-actions"><button class="button primary" type="submit"'+(busy?' disabled':'')+'>'+t('Revisar creación','Review creation')+'</button></div></form>';
 return '<section class="history-card history-ledger" aria-labelledby="admins-users-title"><div class="history-section-heading"><div><h2 id="admins-users-title">'+t('Usuarios del panel','Panel users')+'</h2>'
  +'<p>'+t('Viewer consulta, Operator además opera los servidores y edita cuentas, Administrator además configura el juego y gestiona usuarios.','Viewer reads, Operator also operates servers and edits accounts, Administrator also configures the game and manages users.')+'</p></div></div>'
  +bootstrapNote+'<div class="history-table-wrap"><table class="admins-table"><thead><tr><th scope="col">'+t('Usuario','Login name')+'</th><th scope="col">'+t('Rol','Role')+'</th><th scope="col">2FA</th><th scope="col">'+t('Último acceso','Last login')+'</th><th scope="col">'+t('Acciones','Actions')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>'
  +editor+create;
}

function keysMarkup(state,t){
 const list=state.keys;
 if(!list)return '';
 const busy=!!state.pending||state.busy;
 const created=state.createdKey?'<section class="history-notice admins-created-key" role="alert" aria-labelledby="admins-created-title"><h2 id="admins-created-title">'+t('Copia la API key ahora','Copy the API key now')+'</h2>'
  +'<p>'+t('Esta es la única vez que se muestra «','This is the only time the key «')+esc(state.createdKey.name)+t('». OpenMU solo guarda su hash; si la pierdes, crea otra.','» is shown. OpenMU only stores its hash; if you lose it, create another one.')+'</p>'
  +'<div class="admins-key-box"><input type="text" readonly autocomplete="off" spellcheck="false" aria-label="API key" value="'+esc(state.createdKey.key)+'">'
  +button('copy-key',t('Copiar','Copy'),{kind:'primary'})+'</div>'+(state.createdKey.copied?'<p role="status">'+esc(t(...state.createdKey.copied))+'</p>':'')
  +button('close-key',t('Ya la guardé, cerrar','I stored it, close'))+'</section>':'';
 const rows=list.items.map(row=>'<tr class="'+(row.isDisabled?'admins-disabled':'')+(state.editor?.id===row.id?' selected':'')+'"><td><strong>'+esc(row.name)+'</strong></td><td><code>'+esc(row.keyPrefix)+'…</code></td><td>'+esc(row.roles)+'</td>'
  +'<td>'+(row.allowedToolGroups?'<code>'+esc(row.allowedToolGroups)+'</code>':'<span>'+t('Solo el rol','Role only')+'</span>')+'</td>'
  +'<td>'+(row.isDisabled?'<span class="history-badge attention">'+t('Desactivada','Disabled')+'</span>':'<span class="history-badge good">'+t('Activa','Enabled')+'</span>')+'</td><td class="admins-row-actions">'
  +button('edit-groups',t('Grupos','Groups'),{id:row.id,disabled:busy})
  +(row.isDisabled?button('review-enable-key',t('Activar','Enable'),{id:row.id,disabled:busy}):button('review-disable-key',t('Desactivar','Disable'),{id:row.id,disabled:busy}))
  +button('review-delete-key',t('Eliminar','Delete'),{id:row.id,disabled:busy,kind:'danger'})+'</td></tr>').join('')
  ||'<tr><td colspan="6">'+t('No hay API keys.','There are no API keys.')+'</td></tr>';
 const editing=state.editor?.type==='groups'&&list.items.find(row=>row.id===state.editor.id);
 const groupsHelp='<p>'+t('Opcional. Lista separada por comas de herramientas MCP exactas (p. ej. players_get) o áreas (p. ej. players_*). Vacío: solo cuenta el rol.','Optional. Comma separated list of exact MCP tools (e.g. players_get) or areas (e.g. players_*). Empty: only the role counts.')+'</p>';
 const editor=editing?'<form class="history-card admins-editor" data-admins-form="groups"><h3>'+t('Grupos de herramientas de ','Tool groups of ')+esc(editing.name)+'</h3>'+groupsHelp
  +'<label>'+t('Grupos','Groups')+'<input name="allowedToolGroups" maxlength="1000" spellcheck="false" autocomplete="off" value="'+esc(editing.allowedToolGroups)+'"></label>'
  +'<div class="admins-form-actions"><button class="button primary" type="submit"'+(busy?' disabled':'')+'>'+t('Revisar cambio','Review change')+'</button>'+button('close-editor',t('Cancelar','Cancel'),{kind:'ghost'})+'</div></form>':'';
 const create='<form class="history-card admins-editor" data-admins-form="create-key"><h3>'+t('Crear API key','Create API key')+'</h3>'+groupsHelp
  +'<div class="admins-grid"><label>'+t('Nombre de la aplicación','Application name')+'<input name="name" autocomplete="off" minlength="3" maxlength="100" required></label>'
  +'<label>'+t('Rol','Role')+'<select name="role">'+roleOptions(API_KEY_ROLES,'Viewer')+'</select></label>'
  +'<label class="admins-wide">'+t('Grupos de herramientas','Tool groups')+'<input name="allowedToolGroups" maxlength="1000" spellcheck="false" autocomplete="off"></label></div>'
  +'<div class="admins-form-actions"><button class="button primary" type="submit"'+(busy?' disabled':'')+'>'+t('Revisar creación','Review creation')+'</button></div></form>';
 return created+'<section class="history-card history-ledger" aria-labelledby="admins-keys-title"><div class="history-section-heading"><div><h2 id="admins-keys-title">API keys</h2>'
  +'<p>'+t('Claves con las que otras aplicaciones usan la API pública y MCP de OpenMU. Solo se muestra el comienzo de cada clave.','Keys other applications use for OpenMU\'s public API and MCP. Only the start of each key is shown.')+'</p></div></div>'
  +'<div class="history-table-wrap"><table class="admins-table admins-keys-table"><thead><tr><th scope="col">'+t('Nombre','Name')+'</th><th scope="col">'+t('Comienzo','Prefix')+'</th><th scope="col">'+t('Rol','Role')+'</th><th scope="col">'+t('Grupos','Groups')+'</th><th scope="col">'+t('Estado','State')+'</th><th scope="col">'+t('Acciones','Actions')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div></section>'
  +editor+create;
}

function meMarkup(state,t,original){
 const me=state.me;
 if(!me)return '';
 const busy=!!state.pending||state.busy;
 const info='<section class="history-card"><h2>'+t('Mi cuenta de OpenMU','My OpenMU account')+'</h2><dl class="history-review-values">'
  +[[t('Usuario','Login name'),me.loginName],[t('Rol','Role'),me.roles],[t('Doble factor (2FA)','Second factor (2FA)'),me.isTwoFactorEnabled?t('Activo','Enabled'):t('Inactivo','Disabled')],
   ...(me.isTwoFactorEnabled?[[t('Códigos de recuperación restantes','Remaining recovery codes'),String(me.remainingRecoveryCodes)]]:[]),
   [t('Último acceso','Last login'),dateText(me.lastLoginAt,t)]].map(([key,value])=>'<div><dt>'+key+'</dt><dd>'+esc(value)+'</dd></div>').join('')+'</dl>'
  +'<p>'+t('El doble factor se configura con una app de autenticación y códigos de recuperación en la página de OpenMU.','The second factor is set up with an authenticator app and recovery codes on the OpenMU page.')+'</p>'
  +'<a class="button" data-openmu-port href="'+esc(original)+'/account/security" target="_blank" rel="noopener">'+t('Gestionar doble factor en OpenMU','Manage second factor in OpenMU')+' ↗</a></section>';
 const form=me.canChangePassword?'<form class="history-card admins-editor" data-admins-form="own-password"><h3>'+t('Cambiar mi contraseña','Change my password')+'</h3>'
  +'<p>'+t('OpenMU comprueba tu contraseña actual. Al cambiarla se cierran todas tus sesiones y tendrás que volver a conectar OpenMU.','OpenMU checks your current password. Changing it ends all your sessions and you will have to connect OpenMU again.')+'</p>'
  +'<div class="admins-grid">'+'<label>'+t('Contraseña actual','Current password')+'<input type="password" name="currentPassword" autocomplete="current-password" maxlength="512" required spellcheck="false"></label>'
  +passwordInput('newPassword',t('Contraseña nueva','New password'),'new-password')+passwordInput('confirmation',t('Repite la contraseña nueva','Repeat the new password'),'new-password')+'</div>'
  +'<div class="admins-form-actions"><button class="button primary" type="submit"'+(busy?' disabled':'')+'>'+t('Revisar cambio','Review change')+'</button></div></form>'
  :'<section class="history-card"><p>'+t('Tu usuario es el usuario de arranque de la configuración de OpenMU: su contraseña se cambia en esa configuración.','Your user is the bootstrap user from the OpenMU configuration: its password is changed in that configuration.')+'</p></section>';
 return info+form;
}

function reviewMarkup(state,t){
 const pending=state.pending;
 if(!pending)return '';
 const danger=['delete','resetTwoFactor','disable'].includes(pending.review.change.action);
 const warning=reviewWarning(pending,t);
 return '<section id="admins-review" class="history-card admins-review" aria-labelledby="admins-review-title"><h2 id="admins-review-title" tabindex="-1">'+t('Revisa y confirma','Review and confirm')+'</h2>'
  +'<dl class="history-review-values">'+reviewLines(pending,t).map(([key,value])=>'<div><dt>'+esc(key)+'</dt><dd>'+esc(value??'—')+'</dd></div>').join('')+'</dl>'
  +(warning?'<p class="admins-warning">'+esc(warning)+'</p>':'')
  +'<p><small>'+t('La revisión vence a las ','The review expires at ')+esc(dateText(pending.review.expiresAt,t))+'.</small></p>'
  +'<div class="admins-form-actions">'+button('apply',t('Confirmar y aplicar','Confirm and apply'),{kind:danger?'danger':'primary',disabled:state.busy})+button('cancel-review',t('Cancelar','Cancel'),{kind:'ghost',disabled:state.busy})+'</div></section>';
}

function resultMarkup(state,t){
 const result=state.result;
 if(!result)return '';
 return '<div class="history-feedback admins-result'+(result.tone==='error'?' error':'')+'" role="'+(result.tone==='error'?'alert':'status')+'">'+esc(result.message)
  +(result.checkOperationId?' '+button('check-status',t('Comprobar resultado','Check result'),{disabled:state.busy}):'')+'</div>';
}

/** The whole page as markup; pure so it can be tested without a browser. */
export function renderAdminsPage(state,{t,host='127.0.0.1',language='es',original=openMuOrigin(host)}){
 const tab=ADMIN_TABS.includes(state.tab)?state.tab:'users';
 const tabs=[['users',t('Administradores','Admin users')],['keys','API keys'],['me',t('Mi cuenta','My account')]];
 const content=tab==='users'?usersMarkup(state,t):tab==='keys'?keysMarkup(state,t):meMarkup(state,t,original);
 const originalPath={users:'/users',keys:'/api-keys',me:'/account/security'}[tab];
 return '<div class="history-shell admins-shell">'+renderStudioSidebar({active:'admins',hostname:host,language})
  +'<main class="history-main"><header class="history-topbar"><span>Studio / '+t('Administradores','Admin users')+'</span><span>OpenMU local</span></header><div class="history-content">'
  +'<header class="history-heading studio-cover"><div><h1 id="admins-title" tabindex="-1">'+t('Administradores','Admin users')+'</h1><p>'
  +t('Usuarios del panel de OpenMU, API keys y tu propia cuenta. Cada cambio se revisa y se confirma, y queda en Auditoría sin contraseñas ni claves.','OpenMU panel users, API keys and your own account. Every change is reviewed and confirmed, and recorded in Audit without passwords or keys.')
  +'</p></div><div class="audit-links"><a class="button" data-openmu-port data-openmu-path="'+esc(originalPath)+'" href="'+esc(original+originalPath)+'" target="_blank" rel="noopener">'+t('Página original de OpenMU','Original OpenMU page')+' ↗</a>'
  +button('refresh',t('Actualizar','Refresh'),{disabled:state.loading||state.busy})+'</div></header>'
  +studioSignInNotice(state.accessStatus,host,t)
  +'<div class="admins-tabs" role="tablist" aria-label="'+t('Secciones','Sections')+'">'+tabs.map(([key,label])=>'<button type="button" role="tab" id="admins-tab-'+key+'" class="button'+(key===tab?' primary':'')+'" aria-selected="'+(key===tab)+'" aria-controls="admins-panel" data-admins-tab="'+key+'"'+(state.pending?' disabled':'')+'>'+label+'</button>').join('')+'</div>'
  +resultMarkup(state,t)
  +'<div id="admins-panel" role="tabpanel" aria-labelledby="admins-tab-'+tab+'" aria-busy="'+!!state.loading+'">'
  +(state.loading?'<p class="history-feedback">'+t('Consultando OpenMU…','Loading from OpenMU…')+'</p>':'')
  +(state.failure&&!state.accessStatus?'<p class="history-feedback error" role="alert">'+esc(state.failure)+'</p>':'')
  +reviewMarkup(state,t)+(state.pending?'':content)+'</div></div></main></div>';
}

export function mountAdmins(root,fetcher=fetch){
 const doc=root.ownerDocument,win=doc.defaultView,host=win.location.hostname==='localhost'?'localhost':'127.0.0.1';
 bindStudioLanguage(doc);
 const requested=new URLSearchParams(win.location.search).get('tab');
 const state={tab:ADMIN_TABS.includes(requested)?requested:'users',users:null,keys:null,me:null,loading:false,busy:false,failure:null,accessStatus:0,pending:null,result:null,editor:null,createdKey:null};
 // Typed passwords stay only in this closure between the review and the apply, and are dropped afterwards.
 let held=null,disposed=false,ticket=0;
 // What is typed in the forms survives redraws (errors, language switch, loading). Passwords stay in this closure only
 // and are dropped as soon as a review is prepared, the tab changes or the page is left.
 let typed={};
 const t=(es,en)=>studioLanguage(doc)==='en'?en:es;
 const draw=()=>{
  if(disposed)return;
  const focused=doc.activeElement,focusName=root.contains(focused)?focused.name:'',focusForm=focused?.closest?.('[data-admins-form]')?.dataset.adminsForm;
  typed={...typed,...captureForms(root)};
  // The OpenMU port is read now, not at mount: the session answer can arrive after the page was first drawn.
  root.innerHTML=renderAdminsPage(state,{t,host,language:studioLanguage(doc),original:openMuOrigin(host)});
  restoreForms(root,typed);
  renderStudioLanguage(doc);
  if(focusName&&focusForm&&!root.contains(doc.activeElement))root.querySelector('[data-admins-form="'+focusForm+'"] [name="'+focusName+'"]')?.focus();
 };
 async function api(path,body){
  const response=await fetcher('/api/studio-admins/'+path,body===undefined
   ?{credentials:'same-origin',cache:'no-store',redirect:'error'}
   :{method:'POST',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  let data=null;
  try{data=await response.json();}catch{}
  if(!response.ok){const error=new Error(typeof data?.error==='string'?localizeRefusal(data.error,t):t('OpenMU no respondió como se esperaba.','OpenMU did not answer as expected.'));error.status=response.status;throw error;}
  return data;
 }
 const loader={users:'users',keys:'api-keys',me:'me'};
 async function load(){
  const request=++ticket,tab=state.tab;
  state.loading=true;state.failure=null;state.accessStatus=0;draw();
  try{
   const value=await api(loader[tab]);
   if(disposed||request!==ticket)return;
   if(tab==='me'?typeof value?.loginName!=='string':!Array.isArray(value?.items))throw new Error(t('OpenMU devolvió datos inesperados.','OpenMU returned unexpected data.'));
   state[tab]=value;
  }catch(error){
   if(disposed||request!==ticket)return;
   state.accessStatus=[401,428].includes(error.status)?error.status:0;
   state.failure=error.message;
  }finally{if(!disposed&&request===ticket){state.loading=false;draw();}}
 }
 const fail=message=>{state.result={tone:'error',message};draw();};
 async function prepare(kind,body,secret=null){
  // The review hides the forms: keep the typed text except passwords, which only travel with the apply.
  typed=withoutPasswords({...typed,...captureForms(root)});
  state.busy=true;state.result=null;draw();
  const operationId=win.crypto.randomUUID();
  const path={user:'users/change',key:'api-keys/change',own:'me/password'}[kind];
  try{
   const review=await api(path,{...body,operationId,apply:false});
   if(disposed)return;
   held=secret;
   state.pending={kind,body,operationId,review};
   // From here the secret lives only in `held`; the forms keep the rest of what was typed.
   typed=withoutPasswords(typed);
  }catch(error){
   held=null;
   state.accessStatus=[401,428].includes(error.status)?error.status:state.accessStatus;
   state.result={tone:'error',message:error.message};
  }finally{state.busy=false;draw();root.querySelector('#admins-review-title')?.focus();}
 }
 async function apply(){
  const pending=state.pending;
  if(!pending||state.busy)return;
  state.busy=true;draw();
  const path={user:'users/change',key:'api-keys/change',own:'me/password'}[pending.kind];
  const secret=held;held=null;
  try{
   const result=await api(path,{...pending.body,...(secret??{}),operationId:pending.operationId,apply:true,confirmationToken:pending.review.confirmationToken});
   if(disposed)return;
   state.pending=null;state.editor=null;typed={};
   if(result.createdKey){state.createdKey={name:result.name,key:result.createdKey,copied:null};}
   // state/local.json keeps the old OpenMU password of the local access; Studio never rewrites that file.
   const localFile=result.localPasswordStale===true?' '+t('Importante: state/local.json todavía tiene la contraseña anterior en AdminPassword. Actualízala allí y reinicia Studio; hasta entonces Studio no la usa para entrar en OpenMU.','Important: state/local.json still has the old password in AdminPassword. Update it there and restart Studio; until then Studio does not use it to sign in to OpenMU.'):'';
   state.result={tone:localFile?'error':'good',message:(pending.kind==='own'
    ?t('Contraseña cambiada. OpenMU y Studio cerraron tus sesiones: vuelve a entrar en Studio con la contraseña nueva.','Password changed. OpenMU and Studio ended your sessions: sign in to Studio again with the new password.')
    :t('Cambio aplicado y registrado en Auditoría.','Change applied and recorded in Audit.'))+localFile};
   if(pending.kind==='own'){state.accessStatus=401;state.busy=false;draw();return;}
   state.busy=false;
   await load();
  }catch(error){
   if(disposed)return;
   state.pending=null;
   state.accessStatus=[401,428].includes(error.status)?error.status:state.accessStatus;
   state.result={tone:'error',message:error.message,...(error.status===503?{checkOperationId:pending.operationId}:{})};
   state.busy=false;draw();
  }
 }
 async function checkStatus(){
  const operationId=state.result?.checkOperationId;
  if(!operationId)return;
  state.busy=true;draw();
  try{
   const value=await api('status',{operationId});
   const outcome=statusOutcome(value?.outcome,t);
   state.result={tone:outcome.tone,message:outcome.message,...(outcome.again?{checkOperationId:operationId}:{})};
  }catch(error){state.result={tone:'error',message:error.message,checkOperationId:operationId};}
  finally{state.busy=false;draw();}
  if(!disposed&&state.result?.tone==='good')void load();
 }
 // Each editor starts empty: what was typed in a closed or replaced editor must not leak into the next one.
 function dropEditorForms(){typed=Object.fromEntries(Object.entries(typed).filter(([name])=>!['role','password','groups'].includes(name)));}
 function cancelReview(){held=null;typed=withoutPasswords(typed);state.pending=null;state.result=null;draw();}
 function submit(event){
  const form=event.target.closest('[data-admins-form]');
  if(!form)return;
  event.preventDefault();
  if(state.busy||state.pending)return;
  const value=name=>form.elements.namedItem(name)?.value??'';
  const kind=form.dataset.adminsForm;
  const problem=(password,confirmation)=>{const code=passwordProblem(password,confirmation);return code?t(...passwordMessages[code]):null;};
  if(kind==='create-user'){
   const loginName=value('loginName'),role=value('role');
   if(!loginNameValid(loginName))return fail(t('Usa de 3 a 100 caracteres: letras, números y - . _ @ +.','Use 3 to 100 characters: letters, digits and - . _ @ +.'));
   const message=problem(value('password'),value('confirmation'));
   if(message)return fail(message);
   void prepare('user',{action:'create',loginName,role},{password:value('password')});
  }else if(kind==='role'){
   if(state.users?.items.find(row=>row.id===state.editor.id)?.roles===value('role'))return fail(t('Elige un rol distinto del actual.','Choose a role different from the current one.'));
   void prepare('user',{action:'role',userId:state.editor.id,role:value('role')});
  }else if(kind==='password'){
   const message=problem(value('password'),value('confirmation'));
   if(message)return fail(message);
   void prepare('user',{action:'password',userId:state.editor.id},{password:value('password')});
  }else if(kind==='own-password'){
   if(!value('currentPassword'))return fail(t('Escribe tu contraseña actual.','Type your current password.'));
   const message=problem(value('newPassword'),value('confirmation'));
   if(message)return fail(message);
   if(value('newPassword')===value('currentPassword'))return fail(t('La contraseña nueva debe ser distinta de la actual.','The new password must differ from the current one.'));
   void prepare('own',{},{currentPassword:value('currentPassword'),newPassword:value('newPassword')});
  }else if(kind==='create-key'){
   const name=value('name'),groups=value('allowedToolGroups');
   if(name.trim().length<3||name.length>100)return fail(t('El nombre necesita de 3 a 100 caracteres.','The name needs 3 to 100 characters.'));
   if(!toolGroupsValid(groups))return fail(t('Revisa los grupos: nombres como players_get o áreas como players_*, separados por comas.','Check the groups: names like players_get or areas like players_*, separated by commas.'));
   void prepare('key',{action:'create',name,role:value('role'),allowedToolGroups:groups.trim()});
  }else if(kind==='groups'){
   const groups=value('allowedToolGroups');
   if(!toolGroupsValid(groups))return fail(t('Revisa los grupos: nombres como players_get o áreas como players_*, separados por comas.','Check the groups: names like players_get or areas like players_*, separated by commas.'));
   void prepare('key',{action:'toolGroups',apiKeyId:state.editor.id,allowedToolGroups:groups.trim()});
  }
 }
 async function copyKey(){
  const created=state.createdKey;
  if(!created)return;
  try{await win.navigator.clipboard.writeText(created.key);created.copied=['Clave copiada.','Key copied.'];}
  catch{created.copied=['No se pudo copiar: selecciona la clave y cópiala.','Could not copy: select the key and copy it.'];}
  if(created===state.createdKey)draw();
 }
 function click(event){
  const tab=event.target.closest('[data-admins-tab]')?.dataset.adminsTab;
  if(tab&&!state.pending&&ADMIN_TABS.includes(tab)){
   state.tab=tab;state.editor=null;state.result=null;typed={};
   const url=new URL(win.location.href);url.searchParams.set('tab',tab);win.history.replaceState(null,'',url);
   void load();return;
  }
  if(event.target.closest('[data-studio-recheck]')){void load();return;}
  const control=event.target.closest('[data-admins-action]');
  if(!control||control.disabled)return;
  const action=control.dataset.adminsAction,id=control.dataset.id;
  if(action==='refresh'){state.result=null;void load();}
  else if(action==='apply')void apply();
  else if(action==='cancel-review')cancelReview();
  else if(action==='check-status')void checkStatus();
  else if(action==='copy-key')void copyKey();
  else if(action==='close-key'){state.createdKey=null;draw();}
  else if(action==='close-editor'){state.editor=null;dropEditorForms();draw();}
  else if(action==='edit-role'||action==='edit-password'||action==='edit-groups'){state.editor={type:action.slice(5),id};state.result=null;dropEditorForms();draw();root.querySelector('.admins-editor input,.admins-editor select')?.focus();}
  else if(action==='review-reset-2fa')void prepare('user',{action:'resetTwoFactor',userId:id});
  else if(action==='review-delete-user')void prepare('user',{action:'delete',userId:id});
  else if(action==='review-unlock-user')void prepare('user',{action:'unlock',userId:id});
  else if(action==='review-enable-user')void prepare('user',{action:'enable',userId:id});
  else if(action==='review-disable-user')void prepare('user',{action:'disable',userId:id});
  else if(action==='review-enable-key')void prepare('key',{action:'enable',apiKeyId:id});
  else if(action==='review-disable-key')void prepare('key',{action:'disable',apiKeyId:id});
  else if(action==='review-delete-key')void prepare('key',{action:'delete',apiKeyId:id});
 }
 root.addEventListener('click',click);
 root.addEventListener('submit',submit);
 doc.addEventListener(STUDIO_LANGUAGE_EVENT,draw);
 // Leaving the page drops a shown key and any held password.
 const forget=()=>{held=null;typed={};state.createdKey=null;};
 win.addEventListener('pagehide',forget);
 const ready=load();
 return {ready,load,dispose(){disposed=true;forget();root.removeEventListener('click',click);root.removeEventListener('submit',submit);doc.removeEventListener(STUDIO_LANGUAGE_EVENT,draw);win.removeEventListener('pagehide',forget);}};
}
if(typeof document!=='undefined'&&document.getElementById('admins-root'))mountAdmins(document.getElementById('admins-root'));
