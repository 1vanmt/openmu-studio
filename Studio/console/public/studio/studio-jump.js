// Extra words (Spanish and English) for every sidebar section; the section's own name always matches too.
export const searchTerms={
 home:'inicio resumen salud estado panel principal home overview health status dashboard',
 accounts:'cuentas personaje equipo accounts character equipment inventory vault ficha',
 operations:'canales channels servidor server sesiones sessions mantenimiento maintenance jugadores en línea online restart reiniciar',
 activity:'actividad movimiento jugadores conectados online presencia activity history players logins',
 audit:'operaciones operations responsables filtros csv auditoría audit cambios changes registro',
 logs:'registros logs errores errors servidor server consola console diagnóstico diagnostics',
 admins:'administradores usuarios del panel admin users api keys claves contraseña password roles viewer operator administrator 2fa doble factor',
 compensation:'compensación compensacion regalo gift reembolso refund devolver restore entrega zen items mail',
 community:'guild gremio alianza alliance ranking comunidad community',
 castleSiege:'castle siege castillo asedio guerra war gremio dueño owner tax impuestos',
 economy:'economía economia zen dinero money inflación inflation precios prices circulación circulation wcoin',
 world:'mapa map spawns drops warps gates eventos events cajas boxes monstruos monsters',
 rules:'reglas rules experiencia exp rates multiplicador multiplier resets nivel level configuración config',
 gameData:'datos data monstruos monsters hp defensa defense warps gates puertas drops grupos groups resistencias resistances',
 definitions:'catálogo catalog item skill clase class recipe receta mezcla crafting jewel definiciones',
 shops:'npc vender tienda shop mercader merchant hanzo',
 cashShop:'monedas currencies paquetes packages precios prices wcoin goblin',
 plugins:'plugins contenido content extensiones extensions mods paquetes packages',
 history:'historial history operaciones operations respaldo backup recuperación recovery mantenimiento',
 openMuPanel:'openmu panel original clásico classic admin avanzado advanced',
 guide:'guía guide jugador player ayuda help wiki manual',
};
import {searchEntries,searchHeading,searchNotice} from './global-search-model.js';

const folded=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

/** Activates the existing section links, including their navigation guards. */
export function bindStudioJump(document,language){
 if(!document?.body||!document?.createElement)return ()=>{};
 const text=(es,en)=>language()==='en'?en:es;
 const navigation=()=>document.querySelector('.studio-navigation nav');
 const links=()=>[...(navigation()?.querySelectorAll('[data-studio-destination]')??[])];
 let dialog=null,opener=null,search=null,results=null,labels=null,matches=[],entities=[],entityQuery='',searching=false,timer=null,sequence=0,notice='',failure=false;
 const view=document.defaultView;
 function node(tag,className,caption){
  const element=document.createElement(tag);
  if(className)element.className=className;
  if(caption)element.textContent=caption;
  return element;
 }
 function choose(key){
  const link=links().find(entry=>entry.dataset.studioDestination===key);
  if(!link||link.closest('[inert]')||link.getAttribute('aria-disabled')==='true')return;
  dialog.close();
  link.click();
 }
 function go(href){
  if(typeof href!=='string'||!href.startsWith('/studio/'))return;
  dialog.close();
  view?.location?.assign(href);
 }
 function lookup(){
  const query=search.value.trim();
  clearTimeout(timer);
  const current=++sequence;
  if(query.length<2||!view?.fetch){entities=[];entityQuery='';searching=false;notice='';return;}
  if(query===entityQuery&&!searching)return;
  searching=true;
  timer=setTimeout(async()=>{
   let rows=[],message='',failed=false;
   // A failed search is shown as a failure, never as "nothing matches".
   try{
    const response=await view.fetch('/api/search?q='+encodeURIComponent(query),{credentials:'same-origin',headers:{Accept:'application/json'}});
    if(response.ok){const body=await response.json();rows=searchEntries(body,language());message=searchNotice(body,language());}
    else{failed=true;message=searchNotice(null,language(),response.status);}
   }catch{failed=true;message=searchNotice(null,language(),0);}
   if(current!==sequence||!dialog?.open)return;
   entities=rows;entityQuery=query;searching=false;notice=message;failure=failed;showResults();
  },220);
 }
 function heading(kind){
  const element=node('p','studio-jump-group',searchHeading(kind,language()));
  element.setAttribute('aria-hidden','true');
  return element;
 }
 function showResults(){
  const tokens=folded(search.value).trim().split(/\s+/).filter(Boolean);
  matches=links().filter(link=>{
   const key=link.dataset.studioDestination;
   if(!Object.hasOwn(searchTerms,key))return false;
   return tokens.every(word=>folded(link.textContent+' '+searchTerms[key]).includes(word));
  });
  results.replaceChildren();
  const stale=entityQuery!==search.value.trim();
  const found=matches.length+(stale?0:entities.length);
  labels.count.textContent=searching?text('Buscando cuentas, personajes e Items…','Searching accounts, characters and Items…')
   :!stale&&failure&&!found?notice
   :found===1?text('1 resultado','1 result'):found
   ?text(found+' resultados',found+' results')
   :search.value.trim().length>=2?text('Nada coincide con esa búsqueda.','Nothing matches that search.')
   :text('Escribe 2 letras para buscar cuentas, personajes e Items.','Type 2 letters to find accounts, characters and Items.');
  if(matches.length&&!stale&&entities.length)results.append(heading('section'));
  for(const link of matches){
   const button=node('button','studio-jump-result');
   button.type='button';
   button.dataset.studioJumpDestination=link.dataset.studioDestination;
   const mark=node('span','studio-nav-mark',link.querySelector('.studio-nav-mark')?.textContent||'');
   mark.setAttribute('aria-hidden','true');
   const caption=node('span','studio-jump-caption',link.querySelector('.studio-nav-caption')?.textContent||link.textContent.trim());
   button.append(mark,caption);
   if(link.getAttribute('aria-current')==='page')button.append(node('small','studio-jump-current',text('Estás aquí','Current section')));
   results.append(button);
  }
  if(stale)return;
  if(notice&&(found||!failure)){results.append(node('p','studio-jump-count',notice));}
  let kind='';
  for(const entry of entities){
   if(entry.kind!==kind){kind=entry.kind;results.append(heading(kind));}
   const button=node('button','studio-jump-result');
   button.type='button';
   button.dataset.studioJumpHref=entry.href;
   const mark=node('span','studio-nav-mark',entry.mark);
   mark.setAttribute('aria-hidden','true');
   const caption=node('span','studio-jump-caption');
   caption.append(node('strong','',entry.label),node('small','studio-jump-detail',entry.detail));
   button.append(mark,caption);
   results.append(button);
  }
 }
 function first(){
  if(matches[0]){choose(matches[0].dataset.studioDestination);return;}
  if(entityQuery===search.value.trim()&&entities[0])go(entities[0].href);
 }
 function mount(){
  dialog=node('dialog','studio-jump');
  dialog.setAttribute('aria-labelledby','studio-jump-title');
  const top=node('div','studio-jump-heading');
  const title=node('h2');
  title.id='studio-jump-title';
  const close=node('button','button ghost','×');
  close.type='button';
  close.addEventListener('click',()=>dialog.close());
  top.append(title,close);
  search=node('input');
  search.type='search';
  search.autocomplete='off';
  search.maxLength=60;
  search.setAttribute('aria-controls','studio-jump-results');
  results=node('div','studio-jump-results');
  results.id='studio-jump-results';
  const count=node('p','studio-jump-count');
  count.setAttribute('role','status');
  labels={title,close,count};
  dialog.append(top,search,count,results);
  document.body.append(dialog);
  search.addEventListener('input',()=>{lookup();showResults();});
  dialog.addEventListener('close',()=>{
   clearTimeout(timer);sequence++;searching=false;
   const target=opener?.isConnected?opener:document.querySelector('[data-studio-jump]');
   target?.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{
   const button=event.target.closest('[data-studio-jump-destination]');
   if(button){choose(button.dataset.studioJumpDestination);return;}
   const entity=event.target.closest('[data-studio-jump-href]');
   if(entity)go(entity.dataset.studioJumpHref);
  });
  dialog.addEventListener('keydown',event=>{
   const buttons=[...results.querySelectorAll('button')];
   const active=buttons.indexOf(document.activeElement);
   if((event.key==='ArrowDown'||event.key==='ArrowUp')&&buttons.length){
    event.preventDefault();
    if(active===0&&event.key==='ArrowUp'){search.focus();return;}
    const index=active<0?(event.key==='ArrowDown'?0:buttons.length-1)
     :Math.min(buttons.length-1,active+(event.key==='ArrowDown'?1:-1));
    buttons[index]?.focus();
   }
   if(event.key==='Enter'&&document.activeElement===search){
    event.preventDefault();first();
   }
  });
 }
 function canOpen(){
  const nav=navigation();
  return !!nav&&!nav.closest('[inert]')&&!nav.querySelector('a[aria-disabled="true"]')&&!document.querySelector('dialog[open]');
 }
 function open(trigger){
  if(!canOpen()||trigger?.disabled)return;
  if(!dialog)mount();
  opener=trigger??document.activeElement;
  labels.title.textContent=text('Buscar en Studio','Search Studio');
  labels.close.setAttribute('aria-label',text('Cerrar búsqueda','Close search'));
  search.setAttribute('aria-label',text('Buscar sección, cuenta, personaje o Item','Find section, account, character or Item'));
  search.placeholder=text('Sección, cuenta, personaje o Item…','Section, account, character or Item…');
  search.value='';
  entities=[];entityQuery='';searching=false;
  showResults();
  dialog.showModal();
  search.focus();
 }
 const click=event=>{
  const button=event.target?.closest?.('[data-studio-jump]');
  if(button)open(button);
 };
 const shortcut=event=>{
  if(event.defaultPrevented||event.repeat||event.altKey||event.shiftKey||!(event.ctrlKey||event.metaKey)||event.key?.toLowerCase()!=='k'||!canOpen())return;
  event.preventDefault();
  open(null);
 };
 document.addEventListener('click',click);
 document.addEventListener('keydown',shortcut);
 return ()=>{
  document.removeEventListener('click',click);
  document.removeEventListener('keydown',shortcut);
  dialog?.remove();
 };
}
