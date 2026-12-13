import {expect,test} from 'bun:test';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {readSystemActivity,systemActivityRow} from './system-activity';
import {activityEntries,auditHref,systemEntries} from './public/studio/activity-model.js';

const account='bf4ea201-0000-733a-6055-000000000001';
const lines=[
 {time:'2026-12-08T10:00:00.000Z',scope:'server',title:'Encender OpenMU',user:'admin',action:'start',status:'started',exitCode:0,startedAt:'2026-12-08T09:59:00.000Z',secret:'C:\\private\\start.ps1'},
 {time:'2026-12-08T11:00:00.000Z',scope:'accounts',title:'Fin del bloqueo temporal de qaone',target:{loginName:'qaone',accountId:account},status:'aplicado',operationId:'x',until:'2026-12-08T10:59:00.000Z'},
 // journal operations share the file and carry an id: they are listed from the journal, not here
 {time:'2026-12-08T11:30:00.000Z',id:'abc',scope:'accounts',title:'Fin del bloqueo temporal de otro',target:{loginName:'other'},status:'aplicado'},
 {time:'2026-12-08T11:40:00.000Z',user:'admin',kind:'full',status:'exported',bytes:5},
 {time:'2026-12-08T12:00:00.000Z',scope:'server',title:'Apagar OpenMU',user:'admin',action:'stop',status:'exploded'},
 {time:'bad',scope:'server',action:'start',status:'started'},
];

test('only launcher results and automatic ban lifts are read, with a fixed set of fields',()=>{
 const rows=lines.map(systemActivityRow);
 expect(rows[0]).toEqual({kind:'launcher',when:'2026-12-08T10:00:00.000Z',action:'start',outcome:'started',user:'admin'});
 expect(JSON.stringify(rows)).not.toContain('private');
 expect(rows[1]).toEqual({kind:'ban-lift',when:'2026-12-08T11:00:00.000Z',loginName:'qaone',accountId:account,until:'2026-12-08T10:59:00.000Z'});
 expect(rows.slice(2)).toEqual([null,null,null,null]);
});

test('the log is read from a bounded tail, newest first, and a missing file is an empty list',async()=>{
 const folder=await mkdtemp(join(tmpdir(),'studio-system-'));
 try{
  const file=pathToFileURL(join(folder,'console-actions.jsonl'));
  expect(await readSystemActivity(file)).toEqual([]);
  const filler=JSON.stringify({time:'2026-01-01T00:00:00.000Z',scope:'items',title:'x'.repeat(2000)})+'\n';
  await writeFile(file,filler.repeat(400)+'not json\n'+lines.map(line=>JSON.stringify(line)).join('\n')+'\n');
  const rows=await readSystemActivity(file);
  expect(rows.map(row=>row.kind)).toEqual(['ban-lift','launcher']);
 }finally{await rm(folder,{recursive:true,force:true});}
});

test('Activity lists server starts and lifted bans with the rest, and links OpenMU rows to their audit entry',()=>{
 const system=lines.map(systemActivityRow).filter(Boolean);
 const id='aaaaaaaa-2222-4333-8444-555555555555';
 const rows=activityEntries({studio:[],system,openmu:[{id,startedAt:'2026-12-08T10:30:00.000Z',completedAt:null,principalName:'admin',frontend:'Studio',operation:'characters_update',outcome:'Succeeded'}]},'es');
 expect(rows.map(row=>row.title)).toEqual(['Bloqueo temporal levantado: qaone','Editar personaje','Encender OpenMU']);
 expect(rows[0].href).toBe('/studio/?account=qaone&accountId='+account);
 expect(rows[1].href).toBe('/studio/audit/?id='+id);
 expect(rows[2]).toMatchObject({source:'studio',state:'OpenMU encendido',tone:'good',problem:false});
 expect(auditHref('../x')).toBe('/studio/audit/');
 expect(systemEntries([{kind:'launcher',when:'2026-12-08T10:00:00Z',action:'start',outcome:'timeout',user:'a'}],'en')[0]).toMatchObject({title:'Start OpenMU',problem:true,tone:'bad'});
});

test('an account view shows only that account\'s lifted bans, never server starts',()=>{
 const system=lines.map(systemActivityRow).filter(Boolean);
 expect(systemEntries(system,'es',{account:'QAone'}).map(row=>row.title)).toEqual(['Bloqueo temporal levantado: qaone']);
 expect(systemEntries(system,'es',{account:'someoneelse'})).toEqual([]);
 expect(systemEntries(system,'es',{character:'Blade'})).toEqual([]);
});
