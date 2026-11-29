export function createNavigation({drawer,toggle,closeButton,scrim,main,document:doc=document,media=matchMedia('(max-width: 850px)')}) {
  let open=false;
  const focusable=()=>[...drawer.querySelectorAll('a[href],button:not([disabled]),[tabindex="0"]')].filter(node=>!node.hidden);
  function render(){
    const mobile=media.matches;
    drawer.classList.toggle('is-open',mobile&&open);
    drawer.inert=mobile&&!open;
    drawer.setAttribute('aria-hidden',String(mobile&&!open));
    toggle.setAttribute('aria-expanded',String(mobile&&open));
    scrim.hidden=!mobile||!open;
    main.inert=mobile&&open;
    doc.body.classList.toggle('navigation-open',mobile&&open);
  }
  function close({restoreFocus=true}={}){
    const wasOpen=open;open=false;render();
    if(wasOpen&&media.matches&&restoreFocus)toggle.focus();
  }
  function show(){
    if(!media.matches)return;
    open=true;render();(focusable()[0]??closeButton).focus();
  }
  toggle.addEventListener('click',()=>open?close():show());
  closeButton.addEventListener('click',()=>close());
  scrim.addEventListener('click',()=>close());
  drawer.addEventListener('click',event=>{if(event.target.closest?.('[data-view],a[href]'))close({restoreFocus:false});});
  doc.addEventListener('keydown',event=>{
    if(!open||!media.matches)return;
    if(event.key==='Escape'){event.preventDefault();close();return;}
    if(event.key!=='Tab')return;
    const nodes=focusable(),first=nodes[0],last=nodes.at(-1);
    if(!first){event.preventDefault();return;}
    if(event.shiftKey&&(doc.activeElement===first||!drawer.contains(doc.activeElement))){event.preventDefault();last.focus();}
    else if(!event.shiftKey&&(doc.activeElement===last||!drawer.contains(doc.activeElement))){event.preventDefault();first.focus();}
  });
  const resized=()=>{const active=doc.activeElement;open=false;render();if(media.matches&&drawer.contains(active))toggle.focus();};
  media.addEventListener('change',resized);
  render();
  return {close,isOpen:()=>open};
}