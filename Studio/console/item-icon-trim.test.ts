import {expect,test} from 'bun:test';
import {visibleBounds} from './public/item-icons.js';

const image=(width:number,height:number,pixels:[number,number][])=>{const data=new Uint8ClampedArray(width*height*4);for(const [x,y] of pixels)data[(y*width+x)*4+3]=255;return data;};

test('crops transparent margins with a small pad',()=>{
 expect(visibleBounds(image(120,126,[[50,51],[70,75]]),120,126)).toEqual({top:49,right:47,bottom:48,left:48});
});
test('returns null for a fully transparent icon',()=>{expect(visibleBounds(image(10,10,[]),10,10)).toBeNull();});
test('never produces negative insets at the edges',()=>{expect(visibleBounds(image(10,10,[[0,0],[9,9]]),10,10)).toEqual({top:0,right:0,bottom:0,left:0});});
