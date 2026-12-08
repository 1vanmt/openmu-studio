import {expect,test} from 'bun:test';
import {openMuPortFrom} from './openmu-endpoint';

test('OpenMU port follows ServicePorts.game and falls back to 8090',()=>{
 expect(openMuPortFrom({ServicePorts:{game:8080}})).toBe(8080);
 expect(openMuPortFrom({})).toBe(8090);
 expect(openMuPortFrom(null)).toBe(8090);
 for(const bad of [0,65536,'8080',80.5,-1])expect(openMuPortFrom({ServicePorts:{game:bad}})).toBe(8090);
});
