// Where Studio reaches OpenMU. The host is always loopback; the port follows
// `ServicePorts.game` in state/local.json and defaults to 8090.
import { readFileSync } from 'node:fs';

export function openMuPortFrom(config: any): number {
  const value = config?.ServicePorts?.game;
  return Number.isInteger(value) && value > 0 && value < 65536 ? value : 8090;
}

function readConfig() {
  try { return JSON.parse(readFileSync(new URL('../state/local.json', import.meta.url), 'utf8')); }
  catch { return {}; }
}

export const openMuPort = openMuPortFrom(readConfig());
export const openMuUrl = (host = '127.0.0.1') => `http://${host}:${openMuPort}`;
