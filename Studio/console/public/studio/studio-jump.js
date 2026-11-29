const searchTerms={
 accounts:'personaje equipo character equipment inventory vault',
 world:'mapa map spawns drops warps gates eventos events cajas boxes',
 definitions:'item skill clase class recipe mezcla crafting jewel',
 shops:'npc vender tienda shop mercader merchant hanzo',
 cashShop:'monedas currencies paquetes packages precios prices',
 community:'guild gremio alianza alliance ranking',
 operations:'canales channels servidor server sesiones sessions mantenimiento',
 audit:'operaciones operations responsables filtros csv',
 history:'operaciones operations respaldo backup recuperación recovery',
};
const folded=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();

/** Activates the existing section links, including their navigation guards. */
export function bindStudioJump(document,language){
 if(!document?.body||!document?.createElement)return ()=>{};
 const text=(es,en)=>language()==='en'?en:es;
 const navigation=()=>document.querySelector('.studio-navigation nav');
 const links=()=>[...(navigation()?.querySelectorAll('[data-studio-destination]')??[])];
 let dialog=null,opener=null,search=null,results=null,labels=null,matches=[];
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
 function showResults(){
  const tokens=folded(search.value).trim().split(/\s+/).filter(Boolean);
  matches=links().filter(link=>{
   const key=link.dataset.studioDestination;
   if(!Object.hasOwn(searchTerms,key))return false;
   return tokens.every(word=>folded(link.textContent+' '+searchTerms[key]).includes(word));
  });
  results.replaceChildren();
  labels.count.textContent=matches.length===1?text('1 resultado','1 result'):matches.length
   ?text(matches.length+' resultados',matches.length+' results')
   :text('Ninguna sección coincide.','No sections matched.');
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
  results=node('div','studio-jump-results');
  const count=node('p','studio-jump-count');
  count.setAttribute('role','status');
  labels={title,close,count};
  dialog.append(top,search,count,results);
  document.body.append(dialog);
  search.addEventListener('input',showResults);
  dialog.addEventListener('close',()=>{
   const target=opener?.isConnected?opener:document.querySelector('[data-studio-jump]');
   target?.focus({preventScroll:true});
  });
  dialog.addEventListener('click',event=>{
   const button=event.target.closest('[data-studio-jump-destination]');
   if(button)choose(button.dataset.studioJumpDestination);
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
   if(event.key==='Enter'&&document.activeElement===search&&matches[0]){
    event.preventDefault();choose(matches[0].dataset.studioDestination);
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
  labels.title.textContent=text('Ir a una sección','Go to a section');
  labels.close.setAttribute('aria-label',text('Cerrar búsqueda','Close search'));
  search.setAttribute('aria-label',text('Buscar sección','Find section'));
  search.placeholder=text('Busca por sección o tarea…','Search by section or task…');
  search.value='';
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
