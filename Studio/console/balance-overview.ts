type RecordValue = Record<string, unknown>;
const record = (value: unknown): RecordValue => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
const classNames = ['Dark Wizard', 'Dark Knight', 'Fairy Elf', 'Magic Gladiator', 'Dark Lord', 'Summoner', 'Rage Fighter'] as const;
type Roster = [string, string][];

function configuredRoster(value: unknown): Roster | null {
  const config = record(value);
  if (Object.keys(config).length !== classNames.length) return null;
  const names = new Set<string>();
  const roster: Roster = [];
  for (const className of classNames) {
    if (!Object.hasOwn(config, className)) return null;
    const name = config[className];
    if (typeof name !== 'string' || !/^[A-Za-z0-9]{3,10}$/.test(name) || names.has(name.toLowerCase())) return null;
    names.add(name.toLowerCase());
    roster.push([className, name]);
  }
  return roster;
}
const integer = (value: unknown, min: number, max: number): number | null => typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
const experience = (value: unknown): string | null => typeof value === 'string' && /^\d{1,20}$/.test(value) ? value : typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? String(value) : null;
const validDate = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value));
const unavailable = () => ({status: 'unavailable' as const, phase: null, checkedAt: null as string | null, classes: [] as Array<{className: string; character: string; level: number; experience: string; maxHP: number; maxMP: number; itemCount: number; skillCount: number}>, message: 'No hay una medición completa y válida disponible. No se sustituyó por valores supuestos.'});

/** Only the seven explicitly configured QA identities and approved scalars can leave this projection. */
function preparedOverview(value: unknown, expected: Roster) {
  const verification = record(value), rows = verification.results, checkedAt = verification.checkedAt;
  if (verification.status !== 'complete' || verification.administrativeFixture !== true || verification.measuredBalance !== false || !validDate(checkedAt) || !Array.isArray(rows) || rows.length !== expected.length) return null;
  const classes = [];
  for (const [className, character] of expected) {
    const matches = rows.filter(row => record(row).character === character);
    if (matches.length !== 1) return null;
    const row = record(matches[0]);
    if (row.className !== className || row.level !== 200 || row.masterLevel !== null || row.entryAndSaveVerified !== true || row.offline !== true || typeof row.experience !== 'string') return null;
    const exp = experience(row.experience), maxHP = integer(row.maximumHP, 1, 4294967295), maxMP = integer(row.maximumMP, 0, 4294967295);
    const maxAG = integer(row.maximumAG, 0, 4294967295), maxSD = integer(row.maximumSD, 0, 4294967295);
    const itemCount = integer(row.items, 0, 10000), skillCount = integer(row.skills, 0, 10000);
    if (exp === null || maxHP === null || maxMP === null || maxAG === null || maxSD === null || itemCount === null || skillCount === null) return null;
    classes.push({className, character, level: 200, experience: exp, maxHP, maxMP, itemCount, skillCount});
  }
  return {status: 'available' as const, phase: 'prepared_qa' as const, checkedAt, classes, message: 'Perfiles QA preparados administrativamente en Level 200. Entrada y guardado comprobados; combate aparte. HP/MP, EXP, Items y Skills corresponden a la verificación fechada; no prueban igualdad entre clases ni rendimiento de DPS.'};
}

/** Prefer verified prepared profiles; retain the independently validated P0 fallback. */
function projectBalanceOverview(value: unknown, expected: Roster) {
  const plan = record(value), prepared = preparedOverview(plan.comparableFixtureVerification, expected);
  if (prepared) return prepared;
  const verification = record(plan.fixtureVerification);
  const rows = verification.fixtures;
  const checkedAt = verification.checkedAt;
  if (verification.status !== 'complete' || verification.mode !== 'protocol_creation_entry_persistence' || !Array.isArray(rows) || rows.length !== expected.length || !validDate(checkedAt)) return unavailable();
  const classes = [];
  for (const [className, character] of expected) {
    const matches = rows.filter(row => record(row).characterName === character);
    if (matches.length !== 1) return unavailable();
    const row = record(matches[0]), entry = record(row.entryBaseline);
    if (row.className !== className || row.characterExists !== true || row.protocolWorldEntry !== true) return unavailable();
    const level = integer(row.level, 1, 400), exp = experience(row.experience);
    const maxHP = integer(entry.maximumHP, 1, 4294967295), maxMP = integer(entry.maximumMP, 0, 4294967295);
    const itemCount = integer(row.inventoryTotal, 0, 10000), skillCount = integer(row.skillsTotal, 0, 10000);
    if (level === null || exp === null || maxHP === null || maxMP === null || itemCount === null || skillCount === null) return unavailable();
    classes.push({className, character, level, experience: exp, maxHP, maxMP, itemCount, skillCount});
  }
  return {status: 'available' as const, phase: 'initial_p0' as const, checkedAt, classes, message: 'Medición inicial P0: entrada normal al mundo y guardado verificados para siete personajes de prueba. HP/MP, Items y Skills corresponden a ese momento; no es un veredicto de equilibrio en combate ni una medición de DPS.'};
}

export function normalizeBalanceOverview(value: unknown, configuredCharacters: unknown) {
  const expected = configuredRoster(configuredCharacters);
  return expected ? projectBalanceOverview(value, expected) : unavailable();
}

async function readOverviewSources() {
  const [plan, comparableFixtureVerification] = await Promise.all([
    Bun.file(new URL('../state/balance-plan.json', import.meta.url)).json().catch(() => null),
    Bun.file(new URL('../state/qa-prepared-verification.json', import.meta.url)).json().catch(() => null),
  ]);
  return {fixtureVerification: record(plan).fixtureVerification, comparableFixtureVerification};
}

export async function balanceOverview(configuredCharacters: unknown, read: () => Promise<unknown> = readOverviewSources) {
  const expected = configuredRoster(configuredCharacters);
  if (!expected) return unavailable();
  try { return projectBalanceOverview(await read(), expected); }
  catch { return unavailable(); }
}
