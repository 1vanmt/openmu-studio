// MU's flat minimap runs along tile Y horizontally and tile X vertically.
export function tileAt(clientX,clientY,rect){
 const clamp=value=>Math.max(0,Math.min(255,Math.floor(value)));
 return {x:clamp((clientY-rect.top)/rect.height*256),y:clamp((clientX-rect.left)/rect.width*256)};
}
export function pointAt(x,y,size=512){return {left:y/256*size,top:x/256*size};}
