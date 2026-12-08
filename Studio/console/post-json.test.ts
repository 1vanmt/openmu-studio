import {expect,test} from 'bun:test';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

// Studio's request policy refuses every write that is not JSON (415), so a page POST without
// a JSON content type is a dead button. Check each POST call site in the pages.
test('every POST from a Studio page sends a JSON content type',()=>{
 const folder=join(import.meta.dir,'public','studio'),missing:string[]=[];
 for(const name of readdirSync(folder).filter(file=>file.endsWith('.js'))){
  const text=readFileSync(join(folder,name),'utf8');
  for(const match of text.matchAll(/method:\s*['"]POST['"]/g)){
   const call=text.slice(Math.max(0,match.index!-300),match.index!+300);
   if(!/['"]Content-Type['"]\s*:\s*['"]application\/json/i.test(call)&&!/\bpostJson\b|\bjsonPost\b/.test(call))
    missing.push(`${name}:${text.slice(0,match.index).split('\n').length}`);
  }
 }
 expect(missing).toEqual([]);
});
