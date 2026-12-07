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
// Client icons are rendered on a large transparent canvas (a Jewel fills ~20 of 120 px).
// Crop to the visible pixels so small Items stay legible in Inventory cells.
const iconBounds=new Map();
export function visibleBounds(data,width,height,threshold=16) {
  let left=width,top=height,right=-1,bottom=-1;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>threshold){if(x<left)left=x;if(x>right)right=x;if(y<top)top=y;if(y>bottom)bottom=y;}
  if(right<0)return null;
  const pad=Math.max(2,Math.round(Math.max(right-left,bottom-top)*0.08));
  return {top:Math.max(0,top-pad),right:Math.max(0,width-1-right-pad),bottom:Math.max(0,height-1-bottom-pad),left:Math.max(0,left-pad)};
}
function trimIcon(img) {
  if(typeof CSS==='undefined'||!CSS.supports?.('object-view-box','inset(0px)'))return;
  let bounds=iconBounds.get(img.src);
  if(bounds===undefined){
    try{const canvas=document.createElement('canvas');canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(img,0,0);bounds=visibleBounds(context.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height);}catch{bounds=null;}
    iconBounds.set(img.src,bounds);
  }
  if(!bounds)return;
  img.style.objectViewBox=`inset(${bounds.top}px ${bounds.right}px ${bounds.bottom}px ${bounds.left}px)`;
  img.parentElement.classList.add('trimmed');
}
export function bindItemIconFallback(root) {
  root.addEventListener('load',event=>{if(event.target.matches?.('.item-art img')){event.target.parentElement.classList.add('has-image');trimIcon(event.target);}},true);
  root.addEventListener('error',event=>{if(event.target.matches?.('.item-art img')){event.target.hidden=true;event.target.parentElement.classList.remove('has-image');}},true);
}