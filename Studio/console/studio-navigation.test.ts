import {expect,test} from 'bun:test';
import {existsSync,readFileSync} from 'node:fs';
import {renderStudioSidebar,studioDestinations} from './public/studio/studio-sidebar.js';
import {searchTerms} from './public/studio/studio-jump.js';
import {studioText} from './public/studio/navigation-state.js';
import {sessionExpiryMarkup,sessionExpiryState,SESSION_WARNING_MS} from './public/studio/session-expiry.js';

const read=(path:string)=>readFileSync(new URL(path,import.meta.url),'utf8');
const folded=(text:string)=>text.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
// Same rule as the Ctrl+K dialog: every typed word is part of the section's name or its extra terms.
const found=(query:string)=>studioDestinations.filter(key=>{
 const label=studioText(key,'es')+' '+studioText(key,'en');
 return folded(query).trim().split(/\s+/).every(word=>folded(label+' '+(searchTerms as any)[key]).includes(word));
});

test('every section of the sidebar can be found with Ctrl+K, in Spanish and English', () => {
 expect(Object.keys(searchTerms).sort()).toEqual([...studioDestinations].sort());
 for (const key of studioDestinations) expect(studioText(key, 'es') && studioText(key, 'en')).toBeTruthy();
 const cases: Record<string, string> = {
  inicio: 'home', home: 'home', actividad: 'activity', activity: 'activity', registros: 'logs', logs: 'logs',
  administradores: 'admins', 'admin users': 'admins', compensacion: 'compensation', compensation: 'compensation',
  'castle siege': 'castleSiege', asedio: 'castleSiege', economia: 'economy', economy: 'economy',
  reglas: 'rules', rules: 'rules', plugins: 'plugins', guia: 'guide', 'api keys': 'admins',
 };
 for (const [query, key] of Object.entries(cases)) expect(found(query)).toContain(key);
});

test('the sidebar links the player guide and the original panel with the port Studio learned', () => {
 const store: Record<string, string> = {'studio-brand': JSON.stringify({name: 'Mi MU', port: 9123})};
 (globalThis as any).localStorage = {getItem: (key: string) => store[key] ?? null, setItem: () => {}};
 try {
  const html = renderStudioSidebar({active: 'home', hostname: '127.0.0.1', language: 'es'});
  expect(html).toContain('data-studio-destination="guide" href="/guide/" target="_blank"');
  expect(html).toContain('href="http://127.0.0.1:9123/"');
  for (const key of studioDestinations) expect(html).toContain('data-studio-destination="' + key + '"');
 } finally { delete (globalThis as any).localStorage; }
});

test('the shop page link to OpenMU follows the learned port', async () => {
 const store: Record<string, string> = {'studio-brand': JSON.stringify({name: 'Mi MU', port: 9333})};
 (globalThis as any).localStorage = {getItem: (key: string) => store[key] ?? null, setItem: () => {}};
 try {
  const source = read('./public/studio/shop-panel.js');
  expect(source).not.toContain(':8090');
  expect(source).toContain('data-openmu-port href="${openMuOrigin(hostname)}/login"');
 } finally { delete (globalThis as any).localStorage; }
});

test('the guide page has a way back to Studio and routes nothing uses are gone', () => {
 expect(read('./public/guide/index.html')).toContain('href="/studio/home/"');
 const server = read('./server.ts');
 for (const route of ['/api/package-guide', '/api/balance-overview', '/api/atlas/acquisition']) expect(server).not.toContain(route);
 expect(server).not.toContain('BalanceFixtureCharacters');
 for (const file of ['./package-guide.ts', './balance-overview.ts']) expect(existsSync(new URL(file, import.meta.url))).toBe(false);
 // The guide itself still reads the acquisition data through its own module.
 expect(read('./player-guide.ts')).toContain('normalizeAcquisition');
 expect(server).toContain('/studio/session-expiry.js');
});

test('a session notice appears ten minutes before the end and offers to sign in again', () => {
 const end = Date.UTC(2026, 11, 12, 18, 0, 0);
 expect(sessionExpiryState(end, end - SESSION_WARNING_MS - 1000).phase).toBe('none');
 expect(sessionExpiryState(end, end - SESSION_WARNING_MS)).toEqual({phase: 'warning', minutes: 10});
 expect(sessionExpiryState(end, end - 61000)).toEqual({phase: 'warning', minutes: 2});
 expect(sessionExpiryState(end, end - 1000)).toEqual({phase: 'warning', minutes: 1});
 expect(sessionExpiryState(end, end).phase).toBe('expired');
 expect(sessionExpiryState(undefined as any, end).phase).toBe('none');
 const es = (text: string) => text, en = (_: string, text: string) => text;
 const warning = sessionExpiryMarkup({phase: 'warning', minutes: 5}, es);
 expect(warning).toContain('vence en 5 minutos');
 expect(warning).toContain('data-session-reenter');
 expect(sessionExpiryMarkup({phase: 'warning', minutes: 1}, en)).toContain('ends in 1 minute.');
 expect(sessionExpiryMarkup({phase: 'expired', minutes: 0}, en)).toContain('has ended');
 expect(sessionExpiryMarkup({phase: 'none', minutes: 0}, es)).toBe('');
});
