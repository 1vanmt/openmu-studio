import {expect,test} from 'bun:test';
import {itemIconResponse} from './item-icons';

const headers={'X-Content-Type-Options':'nosniff'};
test('installed thumbnails use only a constrained filename',async()=>{
  const calls:string[]=[];
  const response=await itemIconResponse('/item-icons/item_13_37_0.png',headers,async name=>{calls.push(name);return new Blob([new Uint8Array([137,80,78,71])]);});
  expect(calls).toEqual(['item_13_37_0.png']);expect(response?.status).toBe(200);
  expect(response?.headers.get('Content-Type')).toBe('image/png');expect(response?.headers.get('X-Content-Type-Options')).toBe('nosniff');
});
test('traversal and private or malformed filenames never reach lookup',async()=>{
  let calls=0;
  for(const path of ['/item-icons/../../state/local.json','/item-icons/%2e%2e/local.json','/item-icons/item_16_0_0.png','/item-icons/item_0_-1_0.png','/item-icons/item_0_1_16.png','/item-icons/item_0_1_0.svg','/state/local.json'])
    expect(await itemIconResponse(path,headers,async()=>{calls++;return null;})).toBeNull();
  expect(calls).toBe(0);
});
test('missing or unreadable thumbnails return a fixed non-sensitive reference image',async()=>{
  for(const lookup of [async()=>null,async()=>{throw Error('fixture-private-path');}]){
    const response=await itemIconResponse('/item-icons/item_0_1_0.png',headers,lookup);
    expect(response?.status).toBe(200);expect(response?.headers.get('Content-Type')).toStartWith('image/svg+xml');
    const body=await response?.text();expect(body).toContain('<svg');expect(body).not.toContain('fixture-private-path');
  }
});
test('thumbnail endpoint and presentation helper agree at item number1023',async()=>{
  const names:string[]=[];
  expect((await itemIconResponse('/item-icons/item_15_1023_0.png',headers,async name=>{names.push(name);return null;}))?.status).toBe(200);
  expect(names).toEqual(['item_15_1023_0.png']);
  expect(await itemIconResponse('/item-icons/item_15_1024_0.png',headers,async()=>{throw Error('must not read');})).toBeNull();
});test('placeholders are original per-category glyphs and Excellent Items glow',async()=>{
  const body=async(path:string)=>(await itemIconResponse(path,headers,async()=>null))!.text();
  const sword=await body('/item-icons/item_0_1_0.png'),helm=await body('/item-icons/item_7_1_0.png'),wings=await body('/item-icons/item_12_36_0.png'),jewel=await body('/item-icons/item_14_13_0.png');
  expect(new Set([sword,helm,wings,jewel]).size).toBe(4);
  const exc=await body('/item-icons/item_0_1_0_e.png');
  expect(exc).toContain('flood-color="#5cff8a" flood-opacity="0.9"');expect(sword).toContain('flood-opacity="0"');
  for(const svg of [sword,helm,wings,jewel,exc])expect(svg).not.toMatch(/<image|href=|<script/i);
});
