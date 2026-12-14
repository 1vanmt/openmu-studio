import {studioText} from './navigation-state.js';
import {watchOpenMuSession} from './studio-sign-in-notice.js';
import {watchOpenMuLauncher} from './openmu-launcher.js';
import {watchSessionExpiry} from './session-expiry.js';

// Ordered by urgency: what an admin needs when something breaks comes first.
const groups=[
 ['studioDaily',[['home','/studio/home/'],['operations','/studio/?section=operations'],['accounts','/studio/'],['activity','/studio/activity/'],['audit','/studio/audit/'],['logs','/studio/logs/'],['admins','/studio/admins/']]],
 ['studioPlayers',[['compensation','/studio/compensation/'],['community','/studio/community/'],['castleSiege','/studio/castle-siege/'],['economy','/studio/economy/']]],
 ['studioWorldGroup',[['world','/studio/world/'],['rules','/studio/rules/'],['gameData','/studio/game-data/'],['definitions','/studio/definitions/'],['shops','/studio/shops/'],['cashShop','/studio/cash-shop/'],['plugins','/studio/plugins/'],['history','/studio/history/']]],
];
/** Every section a link in the sidebar leads to, in order; Ctrl+K needs search terms for each one. */
export const studioDestinations=Object.freeze([...groups.flatMap(([,entries])=>entries.map(([key])=>key)),'openMuPanel','guide']);
const sectionMarks={
 home:'⌂',rules:'§',gameData:'⚔',accounts:'♙',world:'◎',definitions:'▦',shops:'◇',cashShop:'◈',community:'≋',castleSiege:'♜',
 activity:'↯',compensation:'✚',economy:'◔',operations:'◉',audit:'☷',logs:'≣',admins:'⚿',plugins:'⧉',history:'◷',openMuPanel:'□',guide:'❖',classicPanel:'▤',
};
const navAttributes={items:'data-studio-navigation',world:'data-navigation',shops:'data-shop-navigation'};
const safeWorldPath=value=>typeof value==='string'&&/^\/studio\/world\/\?[-A-Za-z0-9_%=&]+$/.test(value)?value:'/studio/world/';
const escape=value=>String(value).replace(/&/g,'&amp;');
const escapeText=value=>String(value).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
// Server name and OpenMU port come from /api/session; the last values are kept so the next page paints them at once.
const brandKey='studio-brand';
function cachedBrand(){
 try{const value=JSON.parse(globalThis.localStorage?.getItem(brandKey)??'null');
  return {name:typeof value?.name==='string'&&value.name?value.name.slice(0,32):'OpenMU',port:Number.isInteger(value?.port)&&value.port>0&&value.port<65536?value.port:8090};}
 catch{return {name:'OpenMU',port:8090};}
}
/** The OpenMU address for the current port: the last one Studio learned from its session, else 8090. */
export function openMuOrigin(hostname){
 return 'http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':'+cachedBrand().port;
}
function applyBrand({name,port}){
 if(globalThis.studioOpenMu)globalThis.studioOpenMu.port=port;
 // Links drawn before the session answered (marked data-openmu-port) get the real port.
 for(const node of document.querySelectorAll('a[data-openmu-port]')){try{const url=new URL(node.href);url.port=String(port);node.href=url.href;}catch{}}
 for(const node of document.querySelectorAll('.studio-brand-name'))node.firstChild.nodeValue=name;
 for(const node of document.querySelectorAll('[data-studio-destination=openMuPanel]')){const url=new URL(node.href);url.port=String(port);node.href=url.href;}
 brandName=name;fixTitle();
 const title=document.querySelector('title');
 if(title&&!title.dataset.studioBrand){title.dataset.studioBrand='1';new MutationObserver(fixTitle).observe(title,{childList:true});}
}
let brandName='OpenMU';
function fixTitle(){const next=document.title.replace(/^[^·]{1,40}? Studio · /,brandName+' Studio · ');if(next!==document.title)document.title=next;}
let brandRequest=null;
function refreshBrand(){
 if(typeof document==='undefined'||brandRequest)return;
 applyBrand(cachedBrand());
 brandRequest=fetch('/api/session',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(session=>{
  if(!session||typeof session.serverName!=='string')return;
  const brand={name:session.serverName.slice(0,32)||'OpenMU',port:Number.isInteger(session.openMuPort)?session.openMuPort:8090};
  try{globalThis.localStorage?.setItem(brandKey,JSON.stringify(brand));}catch{}
  applyBrand(brand);
  watchSessionExpiry(session.expiresAt);
  if(!session.preview){watchOpenMuSession(brand.port);watchOpenMuLauncher();}
 }).catch(()=>{});
}

export function renderStudioSidebar({active,hostname='127.0.0.1',language='es',navigation,inert=false,worldHref,shopDirectory=false}={}){
 const text=key=>studioText(key,language);
 const cached=cachedBrand();
 const admin='http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':'+cached.port;
 if(typeof document!=='undefined')queueMicrotask(refreshBrand);
 const guard=Object.hasOwn(navAttributes,navigation)?' '+navAttributes[navigation]:'';
 const label=key=>'<span class="studio-nav-caption" data-studio-i18n="'+key+'">'+text(key)+'</span>';
 const link=(key,path,{external=false,newTab=false}={})=>{
  const selected=key===active;
  return '<a class="nav-item'+(selected?' active':'')+'" data-studio-destination="'+key+'" href="'+escape(path)+'"'+(newTab?' target="_blank" rel="noopener"':'')
   +(selected?' aria-current="page"':'')+guard+'><span class="studio-nav-mark" aria-hidden="true">'+sectionMarks[key]+'</span>'
   +label(key)+(external?'<span aria-hidden="true" class="studio-nav-external">↗</span>':'')+'</a>';
 };
 const group=(name,children)=>'<div class="studio-nav-group"><p class="nav-label" data-studio-i18n="'+name+'">'+text(name)+'</p>'+children+'</div>';
 const brand='<span class="brand-mark" aria-hidden="true">MU</span><span class="studio-brand-name">'+escapeText(cached.name)+'<small>Studio</small></span>';
 const brandMarkup=shopDirectory?'<button type="button" class="brand" data-shop-action="directory-toggle" aria-label="'+text('showShopDirectory')+'" data-studio-aria-label="showShopDirectory">'+brand+'</button>':'<a class="brand" href="/studio/home/"'+guard+' aria-label="'+text('home')+'">'+brand+'</a>';
 return '<aside class="studio-navigation sidebar'+(active==='shops'?' shop-sidebar':'')+(['history','audit','cashShop','logs','admins'].includes(active)?' history-sidebar':'')+'"'+(inert?' inert':'')+'>'
  +brandMarkup+'<button class="studio-jump-button button" type="button" data-studio-jump aria-keyshortcuts="Control+k Meta+k">'
  +'<span aria-hidden="true">⌕</span>'+label('jump')+'<kbd aria-hidden="true">Ctrl K</kbd></button>'
  +'<nav aria-label="'+text('areas')+'">'+groups.map(([name,entries])=>group(name,entries.map(([key,path])=>link(key,
   key==='world'?safeWorldPath(worldHref):path,{newTab:navigation==='shops'&&key==='accounts'})).join(''))).join('')
  +group('originalPanels',link('openMuPanel',admin+'/',{external:true,newTab:true})+link('guide','/guide/',{external:true,newTab:true}))+'</nav>'
  +'<div class="sidebar-foot"><span data-studio-i18n="builtWith">'+text('builtWith')+'</span>'
  +'<a href="https://github.com/MUnique/OpenMU" target="_blank" rel="noopener noreferrer">OpenMU <span aria-hidden="true">↗</span></a>'
  +'<span data-studio-i18n="openMuCredits">'+text('openMuCredits')+'</span></div></aside>';
}
