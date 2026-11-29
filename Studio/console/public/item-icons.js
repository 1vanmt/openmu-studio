const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function itemIconPath(item) {
  return Number.isInteger(item?.group)&&item.group>=0&&item.group<=15&&Number.isInteger(item?.number)&&item.number>=0&&item.number<=1023?'/item-icons/item_'+item.group+'_'+item.number+'_0.png':null;
}
export function inventoryItemPresentation(item,definitions=[]) {
  const matches=typeof item?.definitionId==='string'&&item.definitionId.length>0&&Array.isArray(definitions)
    ?definitions.filter(definition=>definition?.id===item.definitionId):[];
  const definition=matches.length===1?matches[0]:undefined;
  const validSize=value=>Number.isInteger(value?.width)&&value.width>=1&&value.width<=8&&Number.isInteger(value?.height)&&value.height>=1&&value.height<=8;
  const size=validSize(item)?item:validSize(definition)?definition:{width:1,height:1};
  return {image:itemIconPath(item)?item:definition,width:size.width,height:size.height};
}
export function itemIconMarkup(item,fallback='✧') {
  const path=itemIconPath(item);
  return '<span class="item-art" aria-hidden="true">'+(path?'<img src="'+path+'" alt="" loading="lazy" decoding="async">':'')+'<span class="item-art-fallback">'+esc(fallback)+'</span></span>';
}
export function bindItemIconFallback(root) {
  root.addEventListener('load',event=>{if(event.target.matches?.('.item-art img'))event.target.parentElement.classList.add('has-image');},true);
  root.addEventListener('error',event=>{if(event.target.matches?.('.item-art img')){event.target.hidden=true;event.target.parentElement.classList.remove('has-image');}},true);
}