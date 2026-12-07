import {studioText} from './navigation-state.js';

const groups=[
 ['studioPlay',[['home','/studio/home/'],['accounts','/studio/'],['world','/studio/world/'],['rules','/studio/rules/'],['definitions','/studio/definitions/'],['shops','/studio/shops/'],['cashShop','/studio/cash-shop/'],['community','/studio/community/'],['castleSiege','/studio/castle-siege/']]],
 ['studioAdmin',[['activity','/studio/activity/'],['compensation','/studio/compensation/'],['economy','/studio/economy/'],['operations','/studio/?section=operations'],['audit','/studio/audit/'],['history','/studio/history/']]],
];
const sectionMarks={
 home:'⌂',rules:'§',accounts:'♙',world:'◎',definitions:'▦',shops:'◇',cashShop:'◈',community:'≋',castleSiege:'♜',
 activity:'↯',compensation:'✚',economy:'◔',operations:'◉',audit:'☷',history:'◷',openMuPanel:'□',classicPanel:'▤',
};
const navAttributes={items:'data-studio-navigation',world:'data-navigation',shops:'data-shop-navigation'};
const safeWorldPath=value=>typeof value==='string'&&/^\/studio\/world\/\?[-A-Za-z0-9_%=&]+$/.test(value)?value:'/studio/world/';
const escape=value=>String(value).replace(/&/g,'&amp;');

export function renderStudioSidebar({active,hostname='127.0.0.1',language='es',navigation,inert=false,worldHref,shopDirectory=false}={}){
 const text=key=>studioText(key,language);
 const admin='http://'+(hostname==='localhost'?'localhost':'127.0.0.1')+':8090';
 const guard=Object.hasOwn(navAttributes,navigation)?' '+navAttributes[navigation]:'';
 const label=key=>'<span class="studio-nav-caption" data-studio-i18n="'+key+'">'+text(key)+'</span>';
 const link=(key,path,{external=false,newTab=false}={})=>{
  const selected=key===active;
  return '<a class="nav-item'+(selected?' active':'')+'" data-studio-destination="'+key+'" href="'+escape(path)+'"'+(newTab?' target="_blank" rel="noopener"':'')
   +(selected?' aria-current="page"':'')+guard+'><span class="studio-nav-mark" aria-hidden="true">'+sectionMarks[key]+'</span>'
   +label(key)+(external?'<span aria-hidden="true" class="studio-nav-external">↗</span>':'')+'</a>';
 };
 const group=(name,children)=>'<div class="studio-nav-group"><p class="nav-label" data-studio-i18n="'+name+'">'+text(name)+'</p>'+children+'</div>';
 const brand='<span class="brand-mark" aria-hidden="true">MU</span><span class="studio-brand-name">Mi MU<small>Studio</small></span>';
 const brandMarkup=shopDirectory?'<button type="button" class="brand" data-shop-action="directory-toggle" aria-label="'+text('showShopDirectory')+'" data-studio-aria-label="showShopDirectory">'+brand+'</button>':'<a class="brand" href="/studio/home/"'+guard+' aria-label="'+text('home')+'">'+brand+'</a>';
 return '<aside class="studio-navigation sidebar'+(active==='shops'?' shop-sidebar':'')+(['history','audit','cashShop'].includes(active)?' history-sidebar':'')+'"'+(inert?' inert':'')+'>'
  +brandMarkup+'<button class="studio-jump-button button" type="button" data-studio-jump aria-keyshortcuts="Control+k Meta+k">'
  +'<span aria-hidden="true">⌕</span>'+label('jump')+'<kbd aria-hidden="true">Ctrl K</kbd></button>'
  +'<nav aria-label="'+text('areas')+'">'+groups.map(([name,entries])=>group(name,entries.map(([key,path])=>link(key,
   key==='world'?safeWorldPath(worldHref):path,{newTab:navigation==='shops'&&key==='accounts'})).join(''))).join('')
  +group('originalPanels',link('openMuPanel',admin+'/',{external:true,newTab:true})+link('classicPanel','/',{external:true,newTab:true}))+'</nav>'
  +'<div class="sidebar-foot"><span data-studio-i18n="builtWith">'+text('builtWith')+'</span>'
  +'<a href="https://github.com/MUnique/OpenMU" target="_blank" rel="noopener noreferrer">OpenMU <span aria-hidden="true">↗</span></a>'
  +'<span data-studio-i18n="openMuCredits">'+text('openMuCredits')+'</span></div></aside>';
}
