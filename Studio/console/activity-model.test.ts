import {expect,test} from 'bun:test';
import {activityEntries,activityTarget,filterActivity,groupByDay} from './public/studio/activity-model.js';

const studio=[
 {id:'a',scope:'items',title:'Mover a qaChar a Lorencia (134, 134)',status:'resolved',createdAt:'2026-12-07T12:37:00.000Z',updatedAt:'2026-12-07T12:37:30.000Z'},
 {id:'b',scope:'items',title:'Entregar Item',status:'uncertain',createdAt:'2026-12-06T10:00:00.000Z',updatedAt:'2026-12-06T10:00:05.000Z'},
 {id:'c',scope:'items',title:'Cancelada',status:'prepared',resolution:'not_submitted',createdAt:'2026-12-07T12:38:00.000Z',updatedAt:'2026-12-07T12:38:10.000Z'},
];
const openmu=[
 {id:'x',startedAt:'2026-12-07T12:37:20.000Z',completedAt:null,principalName:'admin',frontend:'Studio',operation:'characters_update',outcome:'Succeeded'},
 {id:'y',startedAt:'2026-12-07T09:00:00.000Z',completedAt:null,principalName:'admin',frontend:'Panel',operation:'unknown_tool',outcome:'Refused'},
];

test('merges both sources newest first with friendly names',()=>{
 const rows=activityEntries({studio,openmu},'es');
 expect(rows.map(r=>r.source+':'+r.title)).toEqual(['studio:Cancelada','studio:Mover a qaChar a Lorencia (134, 134)','openmu:Editar personaje','openmu:Otra operación de OpenMU','studio:Entregar Item']);
 expect(rows[1].state).toBe('Guardada y verificada');
 expect(rows[0].tone).toBe('muted');
});
test('filters by source and by problems',()=>{
 const rows=activityEntries({studio,openmu},'es');
 expect(filterActivity(rows,'openmu')).toHaveLength(2);
 expect(filterActivity(rows,'problems').map(r=>r.title)).toEqual(['Otra operación de OpenMU','Entregar Item']);
});
test('groups rows by day and skips malformed rows',()=>{
 const rows=activityEntries({studio:[...studio,{title:'x'}],openmu:[null,{operation:'a'}]},'es');
 expect(rows).toHaveLength(3);
 const groups=groupByDay(rows,'es',new Date('2026-12-07T15:00:00'));
 expect(groups.map(g=>g.label).slice(0,2)).toEqual(['Hoy','Ayer']);
});

test('activity target accepts only a plain account and character',()=>{
 expect(activityTarget('?account=test9&character=test9Dw')).toEqual({account:'test9',character:'test9Dw'});
 expect(activityTarget('?account=../x&character='+'x'.repeat(33))).toEqual({});
 expect(activityTarget('?q=1')).toEqual({});
});
test('studio rows keep the account and character they touched',()=>{
 const [row]=activityEntries({studio:[{id:'a'.repeat(48),scope:'items',title:'Mover',status:'resolved',resolution:'applied',createdAt:'2026-12-07T10:00:00Z',updatedAt:'2026-12-07T10:00:01Z',archived:false,accountName:'test9',characterName:'test9Dw'}]});
 expect([row.account,row.character]).toEqual(['test9','test9Dw']);
});
