import {describe,expect,test} from 'bun:test';
import {configHelp,launcherView,serverTable,validLauncherStatus} from './public/studio/openmu-launcher.js';

const base={configured:{start:true,stop:false},problems:[],reachable:false,phase:'idle',busy:false,cooldownUntil:null,last:null,servers:null,serversStatus:'down',online:null,port:8090,timeoutSeconds:{start:240,stop:120}};

describe('launcher view',()=>{
 test('rejects an invalid status instead of drawing buttons',()=>{
  expect(validLauncherStatus({...base,phase:'exploding'})).toBe(false);
  expect(launcherView({nope:1},'es')).not.toContain('data-openmu-launcher=');
 });
 test('offers Encender OpenMU when OpenMU is down and configured',()=>{
  const html=launcherView(base,'es');
  expect(html).toContain('data-openmu-launcher="start"');
  expect(html).toContain('Encender OpenMU');
  expect(launcherView(base,'en')).toContain('Start OpenMU');
 });
 test('shows how to configure it instead of a button when the field is absent',()=>{
  const html=launcherView({...base,configured:{start:false,stop:false},problems:['openMuStart.script: el script debe ser un archivo .ps1']},'es');
  expect(html).not.toContain('data-openmu-launcher="start"');
  expect(html).toContain('openMuStart');
  expect(html).toContain('state/local.json');
  expect(html).toContain('archivo .ps1');
 });
 test('disables the button during the cooldown and shows progress while starting',()=>{
  const now=Date.parse('2026-12-08T10:00:00Z');
  expect(launcherView({...base,cooldownUntil:'2026-12-08T10:00:30Z'},'es',{},now)).toMatch(/data-openmu-launcher="start" disabled/);
  const working=launcherView({...base,phase:'starting',busy:true},'es',{startedAt:now-12_000},now);
  expect(working).toContain('Encendiendo OpenMU');
  expect(working).toContain('12 s / 240 s');
  expect(working).toContain('<progress');
  expect(working).not.toContain('data-openmu-launcher="start"');
 });
 test('stop and restart only when openMuStop is configured, never a start-all button',()=>{
  const running={...base,reachable:true};
  expect(launcherView(running,'es')).not.toContain('review-stop');
  const both=launcherView({...running,configured:{start:true,stop:true}},'es');
  expect(both).toContain('data-openmu-launcher="review-stop"');
  expect(both).toContain('data-openmu-launcher="review-restart"');
  expect(both.toLowerCase()).not.toContain('start all');
 });
 test('review shows players online and a confirm button',()=>{
  const html=launcherView({...base,reachable:true,configured:{start:true,stop:true}},'es',{review:{action:'stop',token:'x',online:0,expiresAt:'2026-12-08T10:02:00Z'}});
  expect(html).toContain('data-openmu-launcher="confirm"');
  expect(html).toContain('Jugadores conectados ahora');
 });
 test('reports outcomes and escapes text from the server',()=>{
  const html=launcherView({...base,last:{action:'start',user:'<b>x</b>',startedAt:'2026-12-08T10:00:00Z',finishedAt:'2026-12-08T10:01:00Z',outcome:'timeout',exitCode:null}},'es');
  expect(html).toContain('tiempo de espera');
  expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
 });
 test('server table lists the Connect Server and escapes descriptions',()=>{
  const html=serverTable([{id:0,description:'Connect <Server>',type:'ConnectServer',state:'Started',currentConnections:2,maximumConnections:null},{id:1,description:'Server 0',type:'GameServer',state:'Stopped',currentConnections:0,maximumConnections:200}],'es');
  expect(html).toContain('Connect &lt;Server&gt;');
  expect(html).toContain('data-state="stopped"');
  expect(html).toContain('0 / 200');
  expect(serverTable(null,'es','signin')).toContain('Conecta OpenMU para ver los servidores');
  expect(serverTable(null,'es','error')).toContain('refresh-servers');
  expect(html).toContain('refresh-servers');
  expect(configHelp('en')).toContain('openMuStop');
  expect(configHelp('es')).toContain('44405');
  expect(launcherView({...base,last:{action:'restart',user:'a',startedAt:'2026-12-08T10:00:00Z',finishedAt:null,outcome:'ports_busy',exitCode:null}},'es')).toContain('puerto del juego');
 });
});
