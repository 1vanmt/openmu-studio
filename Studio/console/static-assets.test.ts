import {expect,test} from 'bun:test';
import {readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

// Every script or stylesheet a Studio page loads must be in server.ts's static allowlist, or the page stops on a 404.
test('every Studio module a page imports is served',()=>{
 const dir=join(import.meta.dir,'public','studio');
 const server=readFileSync(join(import.meta.dir,'server.ts'),'utf8');
 const wanted=new Set<string>();
 for(const name of readdirSync(dir).filter(n=>/\.(js|html)$/.test(n))){
  const text=readFileSync(join(dir,name),'utf8');
  for(const m of text.matchAll(/(?:from|import\(|src=|href=)\s*['"](?:\.\/|\/studio\/)([a-z0-9-]+\.(?:js|css))['"]/g))wanted.add(m[1]);
 }
 const missing=[...wanted].filter(f=>!server.includes(`'/studio/${f}'`));
 expect(missing).toEqual([]);
});
