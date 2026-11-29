import {describe, expect, test} from 'bun:test';
import {balanceOverview, normalizeBalanceOverview} from './balance-overview';

const classes = [['Dark Wizard', 'TrialMage'], ['Dark Knight', 'TrialBlade'], ['Fairy Elf', 'TrialElf'], ['Magic Gladiator', 'TrialMagic'], ['Dark Lord', 'TrialLord'], ['Summoner', 'TrialWitch'], ['Rage Fighter', 'TrialFist']];
const roster = Object.fromEntries(classes);
const project = (value: unknown) => normalizeBalanceOverview(value, roster);
const fixture = () => ({fixtureVerification: {status: 'complete', mode: 'protocol_creation_entry_persistence', checkedAt: '2026-11-01T02:00:00.000Z', fixtures: classes.map(([className, characterName]) => ({className, characterName, characterExists: true, protocolWorldEntry: true, level: 1, experience: 0, inventoryTotal: 2, skillsTotal: 1, entryBaseline: {maximumHP: 80, maximumMP: 30}}))}});
const preparedFixture = () => ({comparableFixtureVerification: {status: 'complete', administrativeFixture: true, measuredBalance: false, checkedAt: '2026-11-01T02:09:31.139Z', results: classes.map(([className, character]) => ({className, character, level: 200, masterLevel: null, experience: '82370080', maximumHP: 486, maximumMP: 1514, maximumAG: 249, maximumSD: 2739, items: 9, skills: 13, entryAndSaveVerified: true, offline: true}))}});

describe('P0 balance overview', () => {
  test('projects seven measured classes and string experience without combat claims', () => {
    const overview = project(fixture());
    expect(overview.status).toBe('available');
    expect(overview.classes).toHaveLength(7);
    expect(overview.classes[0].experience).toBe('0');
    expect(overview.message).toContain('no es un veredicto');
  });
  test('drops extra secrets, account names, inventories and nested paths', () => {
    const source: any = fixture();
    source.Password = 'private-password'; source.privateCredentialFile = 'state/private-file';
    for (const row of source.fixtureVerification.fixtures) {
      row.loginName = 'private-login'; row.password = 'private-password'; row.id = 'private-id';
      row.starterInventory = [{secret: 'private-item'}]; row.entryBaseline.extra = 'private-extra';
    }
    const output = JSON.stringify(project(source));
    for (const token of ['private-', 'state/', 'loginName', 'password', 'starterInventory', '"id"']) expect(output).not.toContain(token);
  });
  test('refuses missing, duplicate or mismatched QA identities', () => {
    const missing = fixture(); missing.fixtureVerification.fixtures.pop();
    expect(project(missing).status).toBe('unavailable');
    const duplicate = fixture(); duplicate.fixtureVerification.fixtures[6] = duplicate.fixtureVerification.fixtures[0];
    expect(project(duplicate).status).toBe('unavailable');
    const wrong = fixture(); wrong.fixtureVerification.fixtures[0].characterName = 'OutsideQA';
    expect(project(wrong).status).toBe('unavailable');
  });
  test('refuses invalid measurements and unmeasured saved-state reads', () => {
    const invalid = fixture(); invalid.fixtureVerification.fixtures[0].entryBaseline.maximumHP = Number.NaN;
    expect(project(invalid).status).toBe('unavailable');
    const readonly = fixture(); readonly.fixtureVerification.mode = 'read_only';
    expect(project(readonly).status).toBe('unavailable');
  });
  test('does not expose read errors', async () => {
    const output = await balanceOverview(roster, async () => {throw new Error('private-password state/private-file');});
    expect(output.status).toBe('unavailable');
    expect(output.classes).toEqual([]);
    expect(JSON.stringify(output)).not.toContain('private-');
  });
});

describe('prepared QA balance overview', () => {
  test('prefers complete Level 200 entry and save measurements over P0', () => {
    const overview = project({...fixture(), ...preparedFixture()});
    expect(overview.status).toBe('available');
    expect(overview.phase).toBe('prepared_qa');
    expect(overview.checkedAt).toBe('2026-11-01T02:09:31.139Z');
    expect(overview.classes).toHaveLength(7);
    expect(overview.classes[0]).toEqual({className: 'Dark Wizard', character: 'TrialMage', level: 200, experience: '82370080', maxHP: 486, maxMP: 1514, itemCount: 9, skillCount: 13});
    expect(overview.message).toContain('administrativamente');
    expect(overview.message).toContain('Entrada y guardado comprobados; combate aparte');
  });
  test('projects only approved fields, dropping credentials, IDs and snapshots', () => {
    const source: any = preparedFixture();
    source.comparableFixtureVerification.privateSnapshot = {password: 'private-password'};
    for (const row of source.comparableFixtureVerification.results) {
      Object.assign(row, {account: 'private-account', id: 'private-id', passwordHash: 'private-hash', privateSnapshot: {items: ['private-item']}});
    }
    const overview = project(source);
    expect(Object.keys(overview).sort()).toEqual(['checkedAt', 'classes', 'message', 'phase', 'status']);
    for (const row of overview.classes) expect(Object.keys(row).sort()).toEqual(['character', 'className', 'experience', 'itemCount', 'level', 'maxHP', 'maxMP', 'skillCount']);
    expect(JSON.stringify(overview)).not.toContain('private-');
  });
  test('refuses missing, duplicate, mismatched or unrelated QA identities', () => {
    for (const mutate of [
      (source: any) => source.results.pop(),
      (source: any) => {source.results[6] = source.results[0];},
      (source: any) => {source.results[0].className = 'Dark Knight';},
      (source: any) => {source.results[0].character = 'OutsideQA';},
    ]) {
      const source = preparedFixture(); mutate(source.comparableFixtureVerification);
      expect(project(source).status).toBe('unavailable');
    }
  });
  test('refuses incomplete or malformed preparation evidence', () => {
    for (const [key, value] of [['status', 'partial'], ['administrativeFixture', false], ['measuredBalance', true], ['checkedAt', 'invalid'], ['results', {}]]) {
      const source: any = preparedFixture(); source.comparableFixtureVerification[key] = value;
      expect(project(source).status).toBe('unavailable');
    }
    for (const [key, value] of [['level', 199], ['masterLevel', 1], ['entryAndSaveVerified', false], ['offline', false], ['experience', 82370080], ['experience', '-1'], ['maximumHP', Number.NaN], ['maximumMP', -1], ['maximumAG', null], ['maximumSD', undefined], ['items', []], ['skills', 1.5]]) {
      const source: any = preparedFixture(); source.comparableFixtureVerification.results[0][key] = value;
      expect(project(source).status).toBe('unavailable');
    }
  });
  test('falls back to valid P0 when prepared evidence is absent or invalid', () => {
    expect(project(fixture()).phase).toBe('initial_p0');
    const source = {...fixture(), ...preparedFixture()}; source.comparableFixtureVerification.results.pop();
    const overview = project(source);
    expect(overview.phase).toBe('initial_p0');
    expect(overview.classes[0].level).toBe(1);
    expect(overview.checkedAt).toBe('2026-11-01T02:00:00.000Z');
  });
  test('injected readers use only injected data, including an empty read', async () => {
    expect((await balanceOverview(roster, async () => preparedFixture())).phase).toBe('prepared_qa');
    expect((await balanceOverview(roster, async () => fixture())).phase).toBe('initial_p0');
    expect((await balanceOverview(roster, async () => ({}))).status).toBe('unavailable');
  });
});

describe('per-install QA roster', () => {
  test('leaves the source unread when there is no valid roster', async () => {
    const {Summoner: _omitted, ...partial} = roster;
    for (const invalid of [undefined, null, [], partial, {...roster, Unknown: 'OutsideQA'}, {...roster, Summoner: 'bad name'}, {...roster, Summoner: roster['Dark Wizard'].toUpperCase()}]) {
      let reads = 0;
      const result = await balanceOverview(invalid, async () => { reads++; return preparedFixture(); });
      expect(result.status).toBe('unavailable');
      expect(result.classes).toEqual([]);
      expect(reads).toBe(0);
      expect(normalizeBalanceOverview(fixture(), invalid).status).toBe('unavailable');
    }
  });

  test('checks the configured class and exact identity in both evidence formats', () => {
    const swapped = {...roster, Summoner: roster['Fairy Elf'], 'Fairy Elf': roster.Summoner};
    expect(normalizeBalanceOverview(fixture(), swapped).status).toBe('unavailable');
    expect(normalizeBalanceOverview(preparedFixture(), swapped).status).toBe('unavailable');
  });
});
