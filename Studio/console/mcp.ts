import { readFile } from 'node:fs/promises';
import {openMuUrl} from './openmu-endpoint';
const configuration = JSON.parse(await readFile(new URL('../state/local.json', import.meta.url), 'utf8'));
export const key = configuration.ConsoleApiKey;
let sequence = 0;
export async function rpc(method: string, params: unknown = {}) {
  const id = ++sequence;
  const response = await fetch(openMuUrl()+'/mcp', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'X-Api-Key': key, 'MCP-Protocol-Version': '2025-03-26' },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }), signal: AbortSignal.timeout(45000),
  });
  const body = await response.text();
  if (!response.ok) throw new Error(`OpenMU ${response.status}: ${body.slice(0, 240)}`);
  const messages = body.startsWith('data:') || body.startsWith('event:') ? body.split('\n').filter(line => line.startsWith('data:')).map(line => JSON.parse(line.slice(5))) : [JSON.parse(body)];
  const message = messages.find(message => message.id === id) ?? messages.at(-1);
  if (message.error) throw new Error(message.error.message);
  return message.result;
}
export async function call(name: string, args: object = {}) {
  const result = await rpc('tools/call', { name, arguments: args });
  const message = result.content?.find((block: any) => block.type === 'text')?.text ?? '{}';
  if (result.isError && !result.structuredContent) throw new Error(message);
  const value = result.structuredContent ?? JSON.parse(message);
  if (result.isError || value.error) throw new Error(typeof value.error === 'string' ? value.error : JSON.stringify(value));
  return value;
}
/** Like call, for tools whose result carries its own status field named `error` (such as castle_siege_get). */
export async function callWithStatus(name: string, args: object = {}) {
  const result = await rpc('tools/call', { name, arguments: args });
  const message = result.content?.find((block: any) => block.type === 'text')?.text ?? '{}';
  if (result.isError) throw new Error(message);
  return result.structuredContent ?? JSON.parse(message);
}
