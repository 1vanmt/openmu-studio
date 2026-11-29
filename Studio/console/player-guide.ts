import {normalizeAcquisition} from './atlas-acquisition';

type Reader = () => Promise<unknown>;
type Dependencies = {readCatalog: Reader; readReference: Reader; readWorld: Reader; now: () => Date; timeoutMs: number};
type Shape = ((value: unknown) => unknown) | {[key: string]: Shape} | [Shape, number];
const row = (v: unknown): Record<string, any> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {};
const text = (v: unknown) => {
  if (typeof v !== 'string' || v.length > 600 || /[\u0000-\u001f]/.test(v)) throw Error('invalid-public-field');
  return v;
};
const number = (min: number, max: number, integer = false) => (v: unknown) => {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max || (integer && !Number.isSafeInteger(v))) throw Error('invalid-public-number');
  return v;
};
const bool = (v: unknown) => {if (typeof v !== 'boolean') throw Error('invalid-public-flag'); return v;};
const date = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?Z)?$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10)!==v.slice(0,10)) throw Error('invalid-public-date');
  return v;
};
const time = (v: unknown) => {if (typeof v !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(v)) throw Error('invalid-public-time'); return v;};
const id = (v: unknown) => {if (typeof v !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v)) throw Error('invalid-public-id'); return v;};
const integer = number(0, 65535, true), coordinate = number(0,255,true), money = number(0,2147483647,true);
function project(value: unknown, shape: Shape): any {
  if (typeof shape === 'function') return shape(value);
  if (Array.isArray(shape)) {
    if (!Array.isArray(value) || value.length > shape[1]) throw Error('invalid-public-list');
    return value.map(item => project(item,shape[0]));
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('invalid-public-object');
  return Object.fromEntries(Object.entries(shape).map(([key,spec]) => [key,project(row(value)[key],spec)]));
}
const requirement = {attribute:text,minimum:number(0,1_000_000_000)};
const classSchema: Shape = [{number:integer,name:text,role:text,description:text,progression:text,
  referenceSkills:[{name:text,learnItem:text,learnRequirements:[requirement,30],useRequirements:[requirement,30]},200]},7];
const eventSchema: Shape = [{name:text,type:text,observedAt:date,scheduleObservedAt:date,timesUtc:[time,100],
  definitions:[{level:integer,minLevel:integer,maxLevel:integer,specialMinLevel:integer,specialMaxLevel:integer,requiresMasterClass:bool,
    ticket:text,ticketLevel:coordinate,entranceFee:money,duration:time,entryDuration:time,maximumPlayers:integer,allowParty:bool,active:bool},20]},3];
const questSchema: Shape = [{name:text,classNumber:integer,number:integer,minimumLevel:integer,npc:text,
  npcLocations:[{map:text,x:coordinate,y:coordinate},100],startZen:money,
  materials:[{itemId:id,name:text,amount:integer},30],rewards:[{kind:text,value:number(-2147483648,2147483647)},30],observedAt:date},100];
const families = new Map([[0,'Dark Wizard'],[4,'Dark Knight'],[8,'Fairy Elf'],[12,'Magic Gladiator'],[16,'Dark Lord'],[20,'Summoner'],[24,'Rage Fighter']]);
const events = new Set(['BloodCastle','DevilSquare','ChaosCastle']);
const emptySection = <T>(read: () => T, fallback: T): T => {try {return read();} catch {return fallback;}};
const validDate = (v: unknown) => emptySection(() => date(v),null as string | null);
const scalar = (v: unknown, min: number, max: number, integral = false) => emptySection(() => number(min,max,integral)(v),null as number | null);
const STATUS_DATE = '2026-11-01';
const topics = [
  {id:'play',title:'Juego local',description:'Mapa, movimiento, combate, Inventory y guardado comprobados en casos locales. Navegador y MuMain usan Server 0.',status:'comprobado'},
  {id:'stability',title:'Correcciones de esta revisión',description:'Correcciones instaladas para los 13 hallazgos confirmados en esta ronda. Las pruebas cubren casos concretos; no certifican una auditoría completa, balance de clases ni todas las funciones de Helper.',status:'comprobado'},
  {id:'helper',title:'Helper',description:'El Helper online de MuMain inició y se pausó en una prueba. El funcionamiento continuo sin cliente y las funciones avanzadas requieren pruebas jugables propias.',status:'parcial'},
  {id:'events',title:'Eventos clásicos',description:'Rangos, tickets y horarios guardados. No se anuncian entradas abiertas ni premios comprobados ahora.',status:'configurado'},
  {id:'vault',title:'Vault',description:'Apertura y traslado de ida y vuelta comprobados en una prueba. Respetar las restricciones de cada Item.',status:'comprobado'},
  {id:'reset',title:'Reset jugable',description:'Consultar la revisión fechada de esta guía. El contador de Resets no activa la función.',status:'configurado'},
  {id:'friends',title:'Amigos desde otras casas',description:'El acceso continúa en etapa local; abrir la guía no habilita conexiones externas.',status:'pendiente'},
  {id:'balance',title:'Balance de clases',description:'Los requisitos y primeras pruebas no demuestran equilibrio de clases, DPS ni progresión natural.',status:'en pruebas'},
  {id:'market',title:'Comercio y personajes automáticos',description:'Marketplace, Jewel Bank y vendedores automáticos siguen como propuestas. No se anuncian bots activos.',status:'pendiente'},
];
const faqs = [
  ['¿Cómo empiezo?','Solicita una cuenta al administrador y abre el cliente web o MuMain en la PC del proyecto. Ambos acceden a Server 0. Las conexiones desde otras casas siguen pendientes.','comenzar'],
  ['¿Dónde consigo un poder?','Busca su Skill o Scroll/Orb. La ficha reúne Shops, NPC y coordenadas configurados. Cumple los requisitos y usa el objeto dentro del juego; obtenerlo no aprende el Skill automáticamente.','skills'],
  ['¿Qué significan los rates?','EXP y Master EXP globales se consultan por separado. El multiplicador del canal afecta ambos valores y no está incluido aquí. Esta lectura no mide la EXP efectiva de combate.','progresion'],
  ['¿El Drop está garantizado?','No. Un porcentaje de grupo no es la probabilidad final de cada Item: intervienen selecciones, condiciones y Level del monstruo. Una ficha configurada no demuestra un Drop obtenido.','items'],
  ['¿Puedo usar Reset?','Consulta el dato y la fecha de la revisión de Reset. Un contador de Resets no activa la función jugable ni concede premios.','progresion'],
  ['¿Por qué no puedo guardar un Item en Vault?','Algunos Items están ligados al personaje o no permiten almacenamiento. Abre el Vault Keeper y consulta las restricciones del Item.','items'],
  ['¿Helper funciona al cerrar el juego?','El funcionamiento continuo sin cliente todavía necesita una prueba jugable propia. La PC que aloja el mundo debe seguir encendida.','helper'],
  ['¿Cuánto cuesta Helper?','En una prueba online de MuMain con Level 200 cobró 4000 Zen al iniciar. Ese caso no establece una tarifa universal para todos los niveles.','helper'],
  ['¿Cómo evoluciono?','Consulta NPC, Level, Zen y materiales en Evoluciones. Se comprobó un piloto de Dark Knight con las dos Quests de Sevina desde Level 150 y 3M Zen en total; los demás flujos jugables siguen pendientes.','progresion'],
  ['¿Puedo entrar a un evento?','Revisa el tramo de Level, clase y ticket. Las definiciones y horarios guardados no confirman que una entrada esté abierta en este instante.','eventos'],
  ['¿La hora es mi hora local?','Los horarios de eventos se muestran en UTC y conservan su fecha de referencia. No se presenta una cuenta atrás como anuncio de apertura.','eventos'],
  ['¿Los Skills de referencia son una build recomendada?','No. Son requisitos guardados para conocer opciones. No prueban adquisición natural, equilibrio o la mejor distribución de Stats.','proyecto'],
  ['¿Puedo regalar o vender cualquier Item?','Depende de sus restricciones. Bound puede impedir traslados; aparecer en el catálogo no garantiza comercio ni almacenamiento.','items'],
  ['¿Las dos conexiones de Server 0 son canales distintos?','No. Navegador y MuMain usan protocolos distintos del mismo Server 0. La guía no anuncia otros canales abiertos.','comenzar'],
  ['¿Qué está disponible y qué falta?','Estado del proyecto separa lo comprobado, configurado y pendiente. Las mejoras que todavía están en prueba no se presentan como instaladas.','proyecto'],
].map(([question,answer,category]) => ({question,answer,category}));

/** Build the public contract from chosen fields only. Raw replies, status reports and exceptions never escape. */
export function projectPlayerGuide(catalogValue: unknown, referenceValue: unknown, worldValue: unknown, checkedAt: string) {
  const source = normalizeAcquisition(validDate(row(catalogValue).observedAtUtc) ? catalogValue : null);
  const acquisition = {
    status:source.status,observedAtUtc:source.observedAtUtc,
    items:source.items,npcs:source.npcs,recipes:source.recipes,dropGroups:source.dropGroups,
    source:'Catálogo de configuración guardado',
    message:'Referencias configuradas con fecha. No confirman compras, Drops, Recipes ni disponibilidad actual probados en juego.',
  };
  const reference = row(referenceValue).mode === 'public-guide-preview' ? row(referenceValue) : {};
  const classes = emptySection(() => {
    const values = project(reference.classes,classSchema) as any[];
    if (values.length !== 7 || new Set(values.map(c => c.number)).size !== 7 || values.some(c => families.get(c.number) !== c.name)) throw Error('invalid-families');
    return values.map(c => ({...c,creationNote:'Familia configurada; los requisitos de creación y evolución dependen de la cuenta y la clase.',
      referenceNote:'Skills y requisitos de una referencia guardada. No describen una build ni demuestran adquisición natural.'}));
  },[] as any[]);
  const eventRows = emptySection(() => {
    const values = project(reference.events,eventSchema) as any[];
    if (new Set(values.map(e => e.type)).size !== values.length || values.some(e => !events.has(e.type))) throw Error('invalid-events');
    return values.map(e => ({...e,playTested:false}));
  },[] as any[]);
  const quests = emptySection(() => {
    const values = project(reference.quests,questSchema) as any[];
    if (new Set(values.map(q => q.classNumber+':'+q.number)).size !== values.length || values.some(q => !families.has(q.classNumber))) throw Error('invalid-quests');
    return values.map(q => ({...q,materials:q.materials.map((m:any) => ({...m,source:'Requisito configurado; comprobar variante y Level en el juego.'})),
      evidence:'Configuración guardada; esta ficha no acredita una prueba jugable de la Quest.'}));
  },[] as any[]);
  const world = row(worldValue), live = row(world.live), review = row(world.reviewSnapshot);
  const liveDate = validDate(live.checkedAt), reviewDate = validDate(review.reviewDate);
  const mayUseLive = liveDate !== null && (live.status === 'available' || live.status === 'partial');
  const values = {
    experienceRate:mayUseLive?scalar(live.experienceRate,0,1_000_000):null,
    masterExperienceRate:mayUseLive?scalar(live.masterExperienceRate,0,1_000_000):null,
    levelCap:mayUseLive?scalar(live.maximumLevel,1,65535,true):null,
    masterLevelCap:mayUseLive?scalar(live.maximumMasterLevel,0,65535,true):null,
    partySize:mayUseLive?scalar(live.maximumPartySize,1,100,true):null,
  };
  const hasRates = Object.values(values).some(value => value !== null);
  const resetEnabled = reviewDate && review.status==='saved_review' && typeof review.resetEnabled==='boolean' ? review.resetEnabled : null;
  const maps = [...new Set(acquisition.npcs.flatMap((npc:any) => npc.locations.map((location:any) => location.map)))]
    .sort().map(name => ({name,source:'Mapas con NPC en este catálogo; no es una lista completa del mundo.',npcCount:acquisition.npcs.filter((npc:any) => npc.locations.some((location:any) => location.map===name)).length}));
  const generatedAt = validDate(reference.generatedAt);
  return {
    mode:'public-guide-preview',generatedAt,checkedAt:date(checkedAt),acquisition,classes,maps,events:eventRows,quests,
    overview:{serverName:'Mi MU',season:'Season 6',localOnly:true,activeWorlds:[0],...values,resetEnabled,
      ratesSource:{kind:hasRates?'persisted-read':'unavailable',date:hasRates?liveDate:null,channelMultiplierIncluded:false,
        message:hasRates?'Configuración global guardada consultada. El multiplicador de canal no está incluido.':'Lectura no disponible; no se sustituyen valores por una revisión antigua.'},
      resetSource:{kind:resetEnabled===null?'unavailable':'saved-review',date:resetEnabled===null?null:reviewDate}},
    faqs:faqs.map(f => ({...f})),topics:topics.map(t => ({...t})),
    sources:[
      {name:'Catálogo de adquisición',date:acquisition.observedAtUtc,kind:'saved-configuration',limits:acquisition.message},
      {name:'Clases y Skills de referencia',date:generatedAt,kind:'saved-reference',limits:'Requisitos guardados; no es una recomendación de build ni adquisición comprobada.'},
      {name:'Eventos y horarios',date:eventRows[0]?.scheduleObservedAt??null,kind:'saved-configuration',limits:'UTC; referencias guardadas. No anuncia partidas, entradas abiertas ni premios obtenidos.'},
      {name:'Quests de primera evolución',date:quests[0]?.observedAt??null,kind:'saved-configuration',limits:'Referencia de configuración. Por separado, un piloto histórico de Dark Knight completó las dos Quests de Sevina con recursos de prueba; no verifica cambios posteriores en estas fichas.'},
      {name:'Estado del proyecto',date:STATUS_DATE,kind:'verified-snapshot',limits:'Estado verificado tras la instalación local: los 13 hallazgos confirmados de esta ronda están cerrados. No es una auditoría completa del motor. El balance de clases y el funcionamiento completo de Helper siguen necesitando pruebas jugables.'},
      {name:'Reset jugable',date:resetEnabled===null?null:reviewDate,kind:'saved-review',limits:resetEnabled===null?'Revisión no disponible.':resetEnabled?'Habilitado en la revisión fechada; no confirma disponibilidad en este instante.':'Desactivado en la revisión fechada; el contador de un personaje no activa la función.'},
    ],
    availability:{catalog:source.status,classes:classes.length?'available':'unavailable',events:eventRows.length?'available':'unavailable',quests:quests.length?'available':'unavailable'},
  };
}
async function readJson(url: URL) {
  const file = Bun.file(url);
  if (file.size > 2_000_000) throw Error('public-reference-too-large');
  return file.json();
}

/** Bounded, read-only provider. Dependencies make every I/O edge testable without credentials or services. */
export function createPlayerGuideReader(dependencies: Partial<Dependencies> = {}) {
  const d: Dependencies = {
    readCatalog:() => readJson(new URL('../state/atlas-acquisition-audit.json',import.meta.url)),
    readReference:() => readJson(new URL('../design-lab/data/guide.json',import.meta.url)),
    readWorld:async () => (await import('./world-profile')).worldProfile(),
    now:() => new Date(),timeoutMs:2500,...dependencies,
  };
  let cached: {value: unknown; until: number} | null = null;
  let inFlight: Promise<unknown> | null = null;
  async function bounded(read: Reader): Promise<unknown> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {return await Promise.race([Promise.resolve().then(read),new Promise<null>(resolve => {timer=setTimeout(() => resolve(null),d.timeoutMs);})]);}
    catch {return null;}
    finally {if (timer!==undefined) clearTimeout(timer);}
  }
  const world = async () => {
    if (cached && d.now().getTime()<cached.until) return cached.value;
    if (!inFlight) inFlight=Promise.resolve().then(d.readWorld).catch(() => null).then(value => {
      cached={value,until:d.now().getTime()+30_000};return value;
    }).finally(() => {inFlight=null;});
    const pending = inFlight;
    return bounded(() => pending);
  };
  return async () => {
    const [catalog,reference,current] = await Promise.all([bounded(d.readCatalog),bounded(d.readReference),world()]);
    return projectPlayerGuide(catalog,reference,current,d.now().toISOString());
  };
}
const defaultReader = createPlayerGuideReader();
export const readPlayerGuide = () => defaultReader();