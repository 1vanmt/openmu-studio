import {describe,expect,test} from 'bun:test';
import {configHelp,connectionLimit,launcherView,serverTable,serverTone,validLauncherStatus} from './public/studio/openmu-launcher.js';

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
  const html=launcherView({...base,last:{action:'start',user:'<b>x</b>',startedAt:'2026-12-08T10:00:00Z',finishedAt:'2026-12-08T10:01:00Z',outcome:'timeout',exitCode:null}},'es',{},Date.parse('2026-12-08T10:05:00Z'));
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

describe('launcher view fixes',()=>{
 const rows=[{id:0,description:'Connect Server',type:'ConnectServer',state:'Stopped'},{id:1,description:'Server 0',type:'GameServer',state:'Started'},{id:2,description:'Server 1',type:'GameServer',state:'Stopped'}];
 test('a Game Server stopped on purpose is calm; the first Game Server and the Connect Server stopped are alarms',()=>{
  expect(serverTone(rows[2],rows)).toBe('idle');
  expect(serverTone(rows[0],rows)).toBe('stopped');
  expect(serverTone({...rows[1],state:'Stopped'},rows)).toBe('stopped');
  expect(serverTone(rows[1],rows)).toBe('running');
  const html=serverTable(rows,'es');
  expect(html).toContain('data-state="idle"');
  expect(html).toContain('Detenido a propósito');
 });
 test('the largest 32-bit integer is shown as no limit',()=>{
  const l=(es:string,en:string)=>es;
  expect(connectionLimit(2147483647,l)).toBe(' / sin límite');
  expect(connectionLimit(200,l)).toBe(' / 200');
  expect(connectionLimit(null,l)).toBe('');
  const html=serverTable([{id:9,description:'Discord',type:'Other',state:'Started',currentConnections:0,maximumConnections:2147483647}],'en');
  expect(html).toContain('no limit');
  expect(html).not.toContain('2147483647');
 });
 test('the result of the last run fades: a success after 5 minutes, a problem after 30',()=>{
  const finished='2026-12-08T10:00:00Z',at=(minutes:number)=>Date.parse(finished)+minutes*60_000;
  const ok={...base,reachable:true,last:{action:'start',user:'admin',startedAt:'2026-12-08T09:58:00Z',finishedAt:finished,outcome:'started',exitCode:0}};
  expect(launcherView(ok,'es',{},at(1))).toContain('OpenMU encendido.');
  expect(launcherView(ok,'es',{},at(6))).not.toContain('OpenMU encendido.');
  const bad={...base,last:{...ok.last,outcome:'timeout'}};
  expect(launcherView(bad,'es',{},at(20))).toContain('tiempo de espera');
  expect(launcherView(bad,'es',{},at(31))).not.toContain('tiempo de espera');
 });
 test('the session message disappears after a minute',()=>{
  const status={...base,reachable:true},ui={message:'OpenMU está en marcha.',messageAt:1_000_000};
  expect(launcherView(status,'es',ui,1_030_000)).toContain('OpenMU está en marcha.');
  expect(launcherView(status,'es',ui,1_061_000)).not.toContain('OpenMU está en marcha.');
 });
});
