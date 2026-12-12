// Studio bridge for Plugins, Contenido por versión and Comandos de chat.
// Reads and writes go to OpenMU's api/studio-plugins with the signed-in Administrator cookie; OpenMU
// previews, binds the confirmation token, applies and audits each change with its shared operations.
import {adminCookie,WorldAccessError} from './world-bridge';
import {openMuUrl} from './openmu-endpoint';
import {
 PluginDataError,checkContentPage,checkPluginList,checkPluginSettings,contentQuery,contentRestrictCommand,contentSetCommand,
 pluginActiveCommand,pluginSettingsCommand,settingsQuery,verifyContentChange,verifyPluginChange,
} from './public/studio/plugins-model.js';

export type StudioPluginsContext={
 json:(value:unknown,status?:number)=>Response;
 /** Studio preview mode: reads only. */
 previewMode?:boolean;
 /** Refuses writes while another Studio operation still has to be checked. */
 assertClear?:()=>Promise<void>;
 /** Runs one applied write under the same busy lock as the other Studio writes (journal transaction), so two writes cannot overlap. */
 serialize?:<T>(run:()=>Promise<T>)=>Promise<T>;
 /** Records an applied or uncertain write in Studio's activity log. */
 record?:(entry:Record<string,unknown>)=>Promise<void>|void;
};

const PREFIX='/api/studio-plugins/';
const login=()=>new WorldAccessError('Inicia sesión como Administrator en OpenMU.',428);
const unavailable=()=>new WorldAccessError('No se pudo consultar Plugins y contenido en OpenMU.',503);
const detailOf=(body:any)=>typeof body?.error==='string'?body.error.replace(/[\u0000-\u001f\u007f-\u009f]/gu,' ').slice(0,300):undefined;

class OpenMuRefusal extends WorldAccessError{
 constructor(message:string,status:number,readonly detail?:string,readonly uncertain=false){super(message,status);}
}

function loopback(request:Request){
 const host=request.headers.get('host')?.split(':')[0];
 if(host!=='127.0.0.1'&&host!=='localhost')throw new WorldAccessError('Host no permitido.');
 let cookie:string;
 try{cookie=adminCookie(request.headers.get('cookie'));}catch{throw login();}
 return {host,cookie};
}

export async function studioPluginsGet(request:Request,view:'plugins'|'settings'|'content',query:URLSearchParams,fetcher:typeof fetch=fetch){
 const {host,cookie}=loopback(request);
 let response:Response;
 try{
  const url=new URL(openMuUrl(host)+'/api/studio-plugins/'+view);
  url.search=query.toString();
  response=await fetcher(url,{method:'GET',headers:{Cookie:cookie},redirect:'manual',signal:AbortSignal.timeout(20000),cache:'no-store'});
 }catch{throw unavailable();}
 if([301,302,303,307,308,401,403].includes(response.status))throw login();
 const body:any=await response.json().catch(()=>null);
 if(response.status===404)throw new OpenMuRefusal('El plugin ya no está instalado. Actualiza la lista.',404);
 if(response.status===409)throw new OpenMuRefusal('OpenMU no puede leer este plugin ahora. Revísalo en el panel de OpenMU.',409,detailOf(body));
 if(response.status===400)throw new OpenMuRefusal('OpenMU rechazó la consulta.',400,detailOf(body));
 if(!response.ok||body===null)throw unavailable();
 return body;
}

export async function studioPluginsPost(request:Request,path:string,command:{apply:boolean},fetcher:typeof fetch=fetch){
 const {host,cookie}=loopback(request);
 let response:Response;
 try{
  response=await fetcher(openMuUrl(host)+'/api/studio-plugins/'+path,{
   method:'POST',headers:{Cookie:cookie,Origin:'http://'+host+':8091','Content-Type':'application/json'},
   body:JSON.stringify(command),redirect:'manual',signal:AbortSignal.timeout(30000),cache:'no-store',
  });
 }catch{
  if(command.apply)throw new OpenMuRefusal('No se pudo confirmar si OpenMU guardó el cambio. Comprueba el estado o Auditoría antes de repetir.',503,undefined,true);
  throw unavailable();
 }
 if([301,302,303,307,308,401].includes(response.status))throw login();
 const body:any=await response.json().catch(()=>null);
 const detail=detailOf(body);
 if(response.status===403)throw detail?new OpenMuRefusal('OpenMU no permite este cambio.',403,detail):login();
 if(response.status===409)throw new OpenMuRefusal('El estado cambió en OpenMU o la revisión ya no es válida. Actualiza y prepara la revisión otra vez.',409,detail);
 if(response.status===400)throw new OpenMuRefusal('OpenMU rechazó el cambio.',400,detail);
 if(response.status===404)throw new OpenMuRefusal('El plugin ya no está instalado. Actualiza la lista.',404);
 if(!response.ok||body===null){
  if(command.apply)throw new OpenMuRefusal('OpenMU no confirmó el resultado. Comprueba el estado o Auditoría antes de repetir.',503,detail,true);
  throw new OpenMuRefusal('OpenMU no está disponible para preparar la revisión.',503,detail);
 }
 return body;
}

/** Routes /api/studio-plugins/*; returns null for any other path. */
export async function handleStudioPlugins(request:Request,url:URL,ctx:StudioPluginsContext,fetcher:typeof fetch=fetch):Promise<Response|null>{
 if(!url.pathname.startsWith(PREFIX))return null;
 const path=url.pathname.slice(PREFIX.length);
 try{
  if(request.method==='GET'){
   if(path==='plugins'){
    if(url.search)throw new PluginDataError('La lista de plugins no admite filtros.');
    return ctx.json(checkPluginList(await studioPluginsGet(request,'plugins',new URLSearchParams(),fetcher)));
   }
   if(path==='settings'){
    const query=settingsQuery(url.searchParams);
    return ctx.json(checkPluginSettings(await studioPluginsGet(request,'settings',query,fetcher),query.get('id')!));
   }
   if(path==='content'){
    const query=contentQuery(url.searchParams);
    return ctx.json(checkContentPage(await studioPluginsGet(request,'content',query,fetcher),query));
   }
   return ctx.json({error:'Consulta no disponible.'},404);
  }
  if(request.method!=='POST')return ctx.json({error:'Método no disponible.'},405);
  const writers:Record<string,[(value:unknown)=>any,(result:any,command:any)=>any]>={
   'active':[pluginActiveCommand,verifyPluginChange],
   'settings':[pluginSettingsCommand,verifyPluginChange],
   'content/restrict':[contentRestrictCommand,verifyContentChange],
   'content/set':[contentSetCommand,verifyContentChange],
  };
  if(!Object.hasOwn(writers,path))return ctx.json({error:'Cambio no disponible.'},404);
  if(ctx.previewMode)return ctx.json({error:'Esta versión de prueba permite consultar. Los cambios se hacen en el panel principal.'},403);
  if(url.search)throw new PluginDataError('El cambio requiere una ruta exacta.');
  const [parse,verify]=writers[path];
  const command=parse(await request.json().catch(()=>null));
  const run=async():Promise<Response>=>{
   const locked=command.apply&&!!ctx.serialize;// serialize already checks that nothing is pending, inside the lock
   if(!locked)await ctx.assertClear?.();
   if(path==='settings'){
    // Only the fields the editor offers; OpenMU checks the same list again before its preview.
    const current=checkPluginSettings(await studioPluginsGet(request,'settings',new URLSearchParams({id:command.pluginId}),fetcher),command.pluginId);
    const editable=new Set(current.fields.map((field:any)=>field.name));
    if(!Object.keys(command.patch).every(key=>editable.has(key)))throw new PluginDataError('Solo se pueden cambiar los ajustes que muestra Studio. Los textos y ajustes sensibles se editan en OpenMU.');
   }
   const note=async(outcome:'applied'|'uncertain')=>{if(!command.apply)return;try{await ctx.record?.({title:'Plugins: '+path,scope:'plugins',action:path,target:command.pluginId??null,outcome});}catch{/* the activity log never hides the result */}};
   let result;
   try{result=await studioPluginsPost(request,path,command,fetcher);}
   catch(error){if(error instanceof OpenMuRefusal&&error.uncertain)await note('uncertain');throw error;}
   try{const verified=verify(result,command);await note('applied');return ctx.json(verified);}
   catch(error){
    if(command.apply){await note('uncertain');throw new OpenMuRefusal('OpenMU respondió, pero no con el recibo esperado. Comprueba el estado o Auditoría antes de repetir.',502,undefined,true);}
    throw error;
   }
  };
  return command.apply&&ctx.serialize?await ctx.serialize(run):await run();
 }catch(error){
  if(error instanceof OpenMuRefusal)return ctx.json({error:error.message,...(error.detail?{detail:error.detail}:{}),...(error.uncertain?{uncertain:true}:{})},error.status);
  if(error instanceof WorldAccessError)return ctx.json({error:error.message},error.status);
  if(error instanceof PluginDataError)return ctx.json({error:error.message},error.status);
  return ctx.json({error:'No se pudo completar la consulta de Plugins y contenido.'},400);
 }
}
