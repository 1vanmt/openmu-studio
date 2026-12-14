import {createHash} from 'node:crypto';
import {openMuUrl} from './openmu-endpoint';

export class WorldAccessError extends Error {
 constructor(message:string,readonly status=403){super(message);}
}
const configuredCookieSuffix=process.env.OPENMU_ADMIN_COOKIE_SUFFIX??'';
const baseAdminCookie='OpenMU.AdminPanel.Auth';
/** Forward only a complete ASP.NET admin cookie, never the console session or credentials. */
export function adminCookie(header:string|null,suffix=configuredCookieSuffix):string {
 if(suffix&&!/^[A-Za-z0-9]{1,24}$/.test(suffix))throw new WorldAccessError('El perfil de acceso de OpenMU no es válido.',503);
 const authCookie=suffix?baseAdminCookie+'.'+suffix:baseAdminCookie;
 const parts=(header??'').split(';').map(p=>p.trim()).filter(Boolean),entries=new Map<string,string>();
 for(const part of parts){
  const i=part.indexOf('=');if(i<0)continue;const name=part.slice(0,i),value=part.slice(i+1);
  if(name!==authCookie&&!new RegExp('^'+authCookie.replaceAll('.','\\.')+'C[1-9][0-9]*$').test(name))continue;
  if(entries.has(name)||!value||value.length>16000||!/^[A-Za-z0-9_.=-]+$/.test(value))throw new WorldAccessError('Renueva el acceso de administrador de OpenMU.',428);
  entries.set(name,value);
 }
 const base=entries.get(authCookie);if(!base)throw new WorldAccessError('Inicia sesión como Administrator en OpenMU para configurar el mundo.',428);
 const chunks=base.match(/^chunks-([1-9][0-9]*)$/);
 if(!chunks){if(entries.size!==1)throw new WorldAccessError('Renueva el acceso de administrador de OpenMU.',428);return authCookie+'='+base;}
 const count=Number(chunks[1]);if(count>12||entries.size!==count+1)throw new WorldAccessError('Renueva el acceso de administrador de OpenMU.',428);
 const result=[authCookie+'='+base];for(let n=1;n<=count;n++){const name=authCookie+'C'+n,value=entries.get(name);if(!value)throw new WorldAccessError('Renueva el acceso de administrador de OpenMU.',428);result.push(name+'='+value);}
 return result.join('; ');
}
export const worldCookieKey=(cookie:string)=>createHash('sha256').update(cookie).digest('hex');
export type WorldRoute={path:string,method:'GET'|'POST'};
/** No browser-supplied route, host or tool can reach the admin service. */
export const worldRoutes:Readonly<Record<string,WorldRoute>>=Object.freeze({
 events_read:{path:'events',method:'GET'},events_schedule_read:{path:'events/schedule',method:'GET'},events_schedule_edit:{path:'events/schedule',method:'POST'},
 definitions_read:{path:'definitions',method:'GET'},definitions_recipe_edit:{path:'definitions/recipe',method:'POST'},
 maintenance_read:{path:'maintenance',method:'GET'},
 world_access:{path:'access',method:'GET'},world_state:{path:'state',method:'GET'},world_catalog:{path:'catalog',method:'GET'},
 kundun_read:{path:'kundun',method:'GET'},kundun_catalog:{path:'kundun/catalog',method:'GET'},kundun_state:{path:'kundun/state',method:'GET'},kundun_update:{path:'kundun',method:'POST'},
 boxes_rewards:{path:'boxes/rewards',method:'GET'},boxes_catalog:{path:'boxes/catalog',method:'GET'},boxes_state:{path:'boxes/state',method:'GET'},boxes_update:{path:'boxes/rewards',method:'POST'},
 rates_get:{path:'rates',method:'GET'},rates_set:{path:'rates',method:'POST'},
 world_drops_list:{path:'drops',method:'GET'},drops_explain:{path:'drops/explain',method:'GET'},drops_update:{path:'drops',method:'POST'},
 drops_shared_conditions:{path:'drops/shared-conditions',method:'GET'},drops_shared_conditions_update:{path:'drops/shared-conditions',method:'POST'},
 drops_impact:{path:'drops/impact',method:'GET'},
 drops_monster_level:{path:'drops/monster-level',method:'GET'},drops_monster_level_update:{path:'drops/monster-level',method:'POST'},
 drops_consumer_chance:{path:'drops/consumer-chance',method:'GET'},drops_consumer_chance_update:{path:'drops/consumer-chance',method:'POST'},
 event_reward_rolls_update:{path:'drops/event-reward-rolls',method:'POST'},
 drops_conditions:{path:'drops/conditions',method:'GET'},drops_conditions_update:{path:'drops/conditions',method:'POST'},
 warps_list:{path:'warps',method:'GET'},warps_update:{path:'warps',method:'POST'},
 spawns_structure:{path:'spawns/structure',method:'POST'},gates_list:{path:'gates',method:'GET'},gates_update:{path:'gates',method:'POST'},drops_create:{path:'drops/create',method:'POST'},drops_created:{path:'drops/created',method:'GET'},spawn_terrain:{path:'spawns/terrain',method:'GET'},spawns_list:{path:'spawns',method:'GET'},world_spawns_update:{path:'spawns',method:'POST'},
 shops_list:{path:'shops',method:'GET'},shops_update:{path:'shops',method:'POST'},
 shops_price_update:{path:'shop-price',method:'POST'},respawns_update:{path:'respawn',method:'POST'},
 studio_items_remove:{path:'items/remove',method:'POST'},studio_items_kundun_batch:{path:'items/kundun-batch',method:'POST'},
 studio_character_progress:{path:'characters/progress',method:'POST'},
 studio_character_reset:{path:'characters/reset',method:'GET'},game_rules_read:{path:'rules',method:'GET'},
 shops_layout:{path:'shops/layout',method:'GET'},shops_catalog:{path:'shops/catalog',method:'GET'},
 shops_capabilities:{path:'shops/capabilities',method:'GET'},shops_assortment_update:{path:'shops/assortment',method:'POST'},
 game_data_warps:{path:'game-data-lists/warps',method:'GET'},game_data_exit_gates:{path:'game-data-lists/exit-gates',method:'GET'},
 ...Object.fromEntries(['monster','rules','warp','enter-gate','exit-gate','drop-group','item-drop-level'].flatMap(kind=>[
  ['game_data_'+kind,{path:'game-data/'+kind,method:'GET'}],['game_data_'+kind+'_change',{path:'game-data/'+kind,method:'POST'}]])),
});
export function createWorldBridge(request:Request,fetcher:typeof fetch=fetch){
 const cookie=adminCookie(request.headers.get('cookie'));
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 const base=openMuUrl(host)+'/api/world-management/';
 const origin='http://'+host+':8091';
 const invoke=async(tool:string,args:Record<string,any>={})=>{
  const route=Object.hasOwn(worldRoutes,tool)?worldRoutes[tool]:undefined;if(!route)throw new WorldAccessError('Operación de mundo no disponible.');
  const url=new URL(route.path,base);
  if(route.method==='GET')for(const [key,value]of Object.entries(args))if(value!==undefined&&value!==null)url.searchParams.set(key,String(value));
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
  try{
   const response=await fetcher(url,{method:route.method,headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:route.method==='POST'?JSON.stringify(args):undefined,redirect:'error',signal:controller.signal,cache:'no-store'});
   if(response.status===401||response.status===403)throw new WorldAccessError('Abre OpenMU e inicia sesión con una cuenta Administrator válida.',428);
   if(!response.ok&&tool==='studio_items_kundun_batch'){
    if(response.status===400)throw new WorldAccessError('OpenMU rechazó la revisión del lote. Comprueba la variante, el espacio y el destino.',400);
    if([409,423].includes(response.status))throw new WorldAccessError('El espacio, la cuenta o la revisión cambiaron. Consulta el personaje y el Historial.',409);
    throw new WorldAccessError('OpenMU no confirmó el lote. Consulta el Historial antes de repetir.',503);
   }
   if(!response.ok&&tool==='definitions_recipe_edit'){
    const knownRejection=[400,409,423].includes(response.status);
    const refusal=knownRejection?await response.json().catch(()=>null) as {error?:unknown}|null:null;
    const reason=typeof refusal?.error==='string'&&refusal.error.length<=180?refusal.error.replace(/[\u0000-\u001f\u007f-\u009f]/gu,' ').trim():'';
    const message=knownRejection?'OpenMU rechazó la revisión de la Recipe. Consulta sus valores guardados.'+(reason?' Motivo de OpenMU: '+reason:''):'OpenMU no confirmó la Recipe. Consulta Auditoría antes de repetir.';
    throw new WorldAccessError(message,knownRejection?(response.status===400?400:409):503);
   }
   if(!response.ok&&tool==='events_schedule_edit'){
    if([400,409,423].includes(response.status)){
     const error=await response.json().catch(()=>null) as {error?:unknown}|null;
     const message=typeof error?.error==='string'&&error.error.length<=180?error.error:'OpenMU rechazó el horario. Vuelve a consultar el evento.';
     throw new WorldAccessError(message,response.status===400?400:409);
    }
    throw new WorldAccessError('OpenMU no confirmó la operación. Comprueba Auditoría antes de repetir.',503);
   }
   if(!response.ok&&/^game_data_[a-z_-]+$/.test(tool)&&[400,404,409,423].includes(response.status)){
    // OpenMU's own refusal (out of bounds, not walkable, still in use…) tells the admin what to fix.
    const refusal=await response.json().catch(()=>null) as {error?:unknown}|null;
    const reason=typeof refusal?.error==='string'&&refusal.error.length<=240?refusal.error.replace(/[\u0000-\u001f\u007f-\u009f]/gu,' ').trim():'';
    const base=response.status===400?'OpenMU rechazó estos valores. / OpenMU refused these values.':response.status===404?'El objeto ya no existe. Actualiza. / The object no longer exists. Refresh.':'El objeto cambió o la revisión venció. Actualiza antes de repetir. / The object changed or the review expired. Refresh before repeating.';
    throw new WorldAccessError(base+(reason?' '+reason:''),response.status===400?400:409);
   }
   // A review (no apply flag) changes nothing, so a server error there cannot leave an unknown result.
   if(!response.ok&&route.method==='POST'&&args.apply!==true&&(response.status>=500||response.status===408||response.status===425||response.status===429))throw new WorldAccessError('OpenMU no pudo preparar la revisión. No se cambió nada; vuelve a intentarlo. / OpenMU could not prepare the review. Nothing was changed; try again.',503);
   if(!response.ok&&route.method==='POST'&&(response.status>=500||response.status===408||response.status===425||response.status===429))throw new WorldAccessError('OpenMU no confirmó si el cambio se aplicó. Comprobar resultado en Auditoría o Historial antes de repetir. / OpenMU did not confirm whether the change was applied. Check the result in Audit or History before repeating.',503);
   if(!response.ok)throw new WorldAccessError(response.status===409?'El mundo cambió o la revisión venció. Vuelve a consultar antes de preparar el cambio.':'OpenMU rechazó este cambio de configuración. Revisa los requisitos y vuelve a consultar.',response.status===409?409:400);
   const result=await response.json() as any;
   if(!result||typeof result!=='object'||Array.isArray(result))throw new Error('Respuesta inválida');
   return result;
  }catch(error){if(error instanceof WorldAccessError)throw error;throw new WorldAccessError('No se pudo confirmar la respuesta de OpenMU. Consulta el estado y el Historial antes de repetir.',503);}
  finally{clearTimeout(timeout);}
 };
 return {invoke,cookieKey:worldCookieKey(cookie)};
}
