type Shape = ((v: unknown) => unknown) | {[key: string]: Shape} | [Shape, number];
const text = (v: unknown) => {if (typeof v !== 'string' || v.length > 600 || /[\u0000-\u001f]/.test(v)) throw Error('invalid'); return v;};
const num = (min: number, max: number) => (v: unknown) => {if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) throw Error('invalid'); return v;};
const integer = (min: number, max: number) => (v: unknown) => {num(min,max)(v);if (!Number.isSafeInteger(v)) throw Error('invalid');return v;};
const bool = (v: unknown) => {if (typeof v !== 'boolean') throw Error('invalid');return v;};
const selection = (v: unknown) => {if (v !== 'Any' && v !== 'All') throw Error('invalid');return v;};
const id = (v: unknown) => {if (typeof v !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) throw Error('invalid');return v;};
const nullable = (shape: Shape) => (v: unknown): unknown => v === null ? null : project(v,shape);
const small = integer(0,65535), level = integer(0,255), percent = num(0,100), signed = integer(-100,100);
const strings: Shape = [text,500], ids: Shape = [id,2000];
function project(value: unknown, shape: Shape): any {
  if (typeof shape === 'function') return shape(value);
  if (Array.isArray(shape)) {
    if (!Array.isArray(value) || value.length > shape[1]) throw Error('invalid');
    return value.map(v => project(v,shape[0]));
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid');
  return Object.fromEntries(Object.entries(shape).map(([key,spec]) => [key,project((value as Record<string,unknown>)[key],spec)]));
}
const schema: Shape = {
  configurationId: id,
  items: [{id,name:text,group:integer(0,15),number:integer(0,1023),skill:nullable({number:small,name:text}),dropsFromMonsters:bool,dropLevel:level,maximumDropLevel:nullable(level)},2000],
  npcs: [{id,name:text,number:small,active:bool,hasShop:bool,unresolvedStock:small,recipeIds:ids,
    locations:[{map:text,mapNumber:small,mapActive:bool,x1:level,y1:level,x2:level,y2:level,quantity:small,trigger:text},1000],
    stock:nullable([{itemId:id,name:text,level:integer(0,15),hasSkill:bool},1000])},200],
  recipes:[{id,name:text,number:small,customHandler:bool,settings:nullable({money:integer(0,2147483647),moneyPerFinalSuccessPercentage:integer(0,2147483647),npcPriceDivisor:integer(0,2147483647),
    baseSuccessPercent:percent,maximumSuccessPercent:percent,resultSelection:selection,luckAddition:signed,excellentAddition:signed,ancientAddition:signed,guardianAddition:signed,socketAddition:signed,
    requirements:[{reference:level,names:strings,itemIds:ids,minimumAmount:level,maximumAmount:level,minimumLevel:level,maximumLevel:level,options:strings,successResult:text,failResult:text,addPercentage:percent,npcPriceDivisor:integer(0,2147483647)},100],
    results:[{itemId:nullable(id),name:text,minimumLevel:level,maximumLevel:level,reference:level,addLevel:level},100]})},200],
  dropGroups:[{id,name:text,groupChance:num(0,1),itemType:text,minimumMonsterLevel:nullable(level),maximumMonsterLevel:nullable(level),itemLevel:nullable(level),itemIds:ids,monsterRestriction:nullable(text),scopes:strings},1000],
};
const unavailable = () => ({status:'unavailable' as const,observedAtUtc:null,items:[],npcs:[],recipes:[],dropGroups:[],message:'La guía de adquisición no está disponible. No se muestran procedencias supuestas.'});

/** Whitelist every scalar. Never serve raw configuration, a player object, or the complete audit file. */
export function normalizeAcquisition(value: unknown) {
  try {
    const raw = value as Record<string,unknown>;
    if (!raw || raw.schemaVersion !== 1 || raw.evidenceKind !== 'persisted-configuration' || typeof raw.observedAtUtc !== 'string' || !/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(raw.observedAtUtc) || !Number.isFinite(Date.parse(raw.observedAtUtc))) return unavailable();
    const result = project(raw,schema);
    for (const key of ['items','npcs','recipes','dropGroups']) if (new Set(result[key].map((r:any) => r.id)).size !== result[key].length) return unavailable();
    return {status:'available' as const,observedAtUtc:raw.observedAtUtc,evidenceKind:'persisted-configuration',
      source:'API oficial Persistence · GameConfiguration predeterminada · Items, MerchantStore, MonsterSpawns, DropItemGroups y SimpleCraftingSettings',
      ...result,message:'Configuración persistida guardada. No confirma compras, Drops, Recipes o disponibilidad actual probados en juego.'};
  } catch {return unavailable();}
}
export async function acquisitionAtlas(read: () => Promise<unknown> = () => Bun.file(new URL('../state/atlas-acquisition-audit.json',import.meta.url)).json()) {
  try {return normalizeAcquisition(await read());} catch {return unavailable();}
}
