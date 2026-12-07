import {describe,expect,test} from 'bun:test';
import {createServer} from 'node:net';
import {win32} from 'node:path';
import {inspectorScriptPath,normalizeMaintenance,probeLoopbackPort,reconcileServiceStates,servicePorts,visibleServices} from './maintenance';

const defaults=servicePorts({});

describe('Operation service inspection',()=>{
 test('passes a decoded Windows path with spaces to PowerShell',()=>{
  const path=inspectorScriptPath(new URL('file:///C:/Program%20Files/Open%20MU/Studio/'));
  expect(path).not.toContain('%20');
  expect(path).toContain('Open MU');
  if(process.platform==='win32')expect(path).toBe(win32.join('C:/Program Files/Open MU/Studio','inspect-services.ps1'));
 });

 test('keeps launcher PID results and marks manual listeners as running by port',async()=>{
  const open=new Set([defaults.game,defaults.database]);
  const rows=await reconcileServiceStates([{id:'console',status:'running'},{id:'game',status:'stopped'},{id:'proxy',status:'stopped'}],defaults,async port=>open.has(port));
  expect(rows).toEqual([
   {id:'game',status:'running',detectedBy:'port'},
   {id:'proxy',status:'stopped'},
   {id:'client',status:'unknown'},
   {id:'console',status:'running',detectedBy:'pid'},
   {id:'database',status:'running',detectedBy:'port'},
  ]);
 });

 test('falls back to ports when the PID inspector is unavailable',async()=>{
  const rows=await reconcileServiceStates([],defaults,async port=>port===defaults.console);
  expect(rows.find(row=>row.id==='console')).toEqual({id:'console',status:'running',detectedBy:'port'});
  expect(rows.find(row=>row.id==='game')?.status).toBe('unknown');
 });

 test('a failing probe never turns a stopped service into running',async()=>{
  const rows=await reconcileServiceStates([{id:'game',status:'stopped'}],defaults,async()=>{throw new Error('probe');});
  expect(rows[0]).toEqual({id:'game',status:'stopped'});
 });

 test('uses valid ServicePorts overrides and ignores invalid ones',()=>{
  const ports=servicePorts({ServicePorts:{game:18090,database:5432,proxy:0,client:'5173',console:70000}});
  expect(ports).toEqual({game:18090,proxy:3000,client:5173,console:8091,database:5432});
  const services=normalizeMaintenance([{id:'database',status:'running',detectedBy:'port'}],[],null,null,ports).services;
  expect(services.find(row=>row.id==='database')).toEqual({id:'database',label:'Base de datos PostgreSQL',port:5432,status:'running',detectedBy:'port'});
  expect(services.find(row=>row.id==='game')).toEqual({id:'game',label:'Servidor del juego',port:18090,status:'unknown'});
 });

 test('probes a real loopback listener',async()=>{
  const server=createServer();
  await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
  const port=(server.address() as {port:number}).port;
  try{expect(await probeLoopbackPort(port)).toBe(true);}finally{await new Promise(resolve=>server.close(resolve));}
  expect(await probeLoopbackPort(port,300)).toBe(false);
 });
 test('hides the optional browser bridge and web client unless running or configured',()=>{
  const rows=[{id:'game',status:'stopped'},{id:'proxy',status:'stopped'},{id:'client',status:'running'},{id:'console',status:'running'},{id:'database',status:'unknown'}];
  expect(visibleServices(rows,{}).map(row=>row.id)).toEqual(['game','client','console','database']);
  expect(visibleServices(rows,{ServicePorts:{proxy:3000}}).map(row=>row.id)).toEqual(['game','proxy','client','console','database']);
 });
});
