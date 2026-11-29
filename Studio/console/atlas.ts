type Row = Record<string, unknown>;
const row = (value: unknown): Row => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const int = (value: unknown, min = 0, max = 65535): number => {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > max) throw Error('invalid');
  return value;
};
const names = ['Strength', 'Agility', 'Vitality', 'Energy', 'Leadership'] as const;
// InventoryConstants.LeftHandSlot = 0; RightHandSlot = 1.
const slots = ['Mano izquierda', 'Mano derecha', 'Helm', 'Armor', 'Pants', 'Gloves', 'Boots'];
const specs = [
  {name: 'Dark Wizard', number: 0, points: 5, armor: 3, hands: [[0,5,5],[1,6,14]], slots: [0,1,2,3,4,5,6], skills: [1,2,3,4,5,7,8,9,10,11,12,13]},
  {name: 'Dark Knight', number: 4, points: 5, armor: 1, hands: [[0,0,12]], slots: [0,2,3,4,5,6], skills: [41,48]},
  {name: 'Fairy Elf', number: 8, points: 5, armor: 14, hands: [[0,4,15],[1,4,5]], slots: [0,1,2,3,4,5,6], skills: [26,27,52]},
  {name: 'Magic Gladiator', number: 12, points: 7, armor: 15, hands: [[0,0,14],[1,0,14]], slots: [0,1,3,4,5,6], skills: [4,11,41,55]},
  {name: 'Dark Lord', number: 16, points: 7, armor: 26, hands: [[0,2,9],[1,6,9]], slots: [0,1,2,3,4,5,6], skills: [61]},
  {name: 'Summoner', number: 20, points: 5, armor: 40, hands: [[0,5,16],[1,5,21]], slots: [0,1,2,3,4,5,6], skills: [2,4,7,11,214,215,217,218,219,221]},
  {name: 'Rage Fighter', number: 24, points: 7, armor: 59, hands: [[0,0,32],[1,0,32]], slots: [0,1,2,3,4,6], skills: [262,263,264,265,268]},
] as const;
// Versioned plan contract. Names/item references match the reviewed local Season 6 definitions.
const skills: Record<number, [string, number, number]> = {
  1:['Poison',15,0], 2:['Meteorite',15,1], 3:['Lightning',15,2], 4:['Fire Ball',15,3],
  5:['Flame',15,4], 7:['Ice',15,6], 8:['Twister',15,7], 9:['Evil Spirit',15,8],
  10:['Hellfire',15,9], 11:['Power Wave',15,10], 12:['Aqua Beam',15,11], 13:['Cometfall',15,12],
  26:['Heal',12,8], 27:['Greater Defense',12,9], 41:['Twisting Slash',12,7],
  48:['Swell Life',12,14], 52:['Penetration',12,17], 55:['Fire Slash',12,16], 61:['Fire Burst',12,21],
  214:['Drain Life',15,20], 215:['Chain Lightning',15,19], 217:['Damage Reflection',15,22],
  218:['Berserker',15,23], 219:['Sleep',15,24], 221:['Weakness',15,26],
  262:['Chain Drive',15,30], 263:['Dark Side',15,31], 264:['Dragon Roar',15,32],
  265:['Dragon Slasher',15,33], 268:['Increase Block',15,36],
};
// SkillNumber.cs + VersionSeasonSix/SkillsInitializer.cs; these are granted by Equipment, not learned twice.
const weaponSkills: Record<number, string> = {18:'Defense',19:'Falling Slash',22:'Cyclone',24:'Triple Shot',66:'Force Wave',223:'Explosion',260:'Killing Blow'};
const skillByItem: Record<string, number> = {'0:12':19,'0:14':22,'4:5':24,'2:9':66,'6:9':18,'5:21':223,'0:32':260};
const safeText = (value: unknown): string => {
  if (typeof value !== 'string' || !/^[A-Za-z][A-Za-z0-9 '\-()]{0,79}$/.test(value)) throw Error('invalid');
  return value;
};
type Requirement = {attribute: string; minimum: number};
type Stat = {attribute: string; initial: number; target: number; allocated: number};
type Equipment = {name: string; level: number; slot: string; requirements: Requirement[]; weaponSkill: string | null};
type Skill = {name: string; learnItem: string; learnRequirements: Requirement[]; useRequirements: Requirement[]};
type Profile = {className: string; level: number; pointsPerLevel: number; pointBudget: number; remainingPoints: number; stats: Stat[]; equipment: Equipment[]; skills: Skill[]};
const unavailable = () => ({status: 'unavailable' as const, plannedAt: null as string | null, profiles: [] as Profile[],
  message: 'El plan de pruebas no está disponible o está incompleto. No se muestran requisitos supuestos.'});

/** Only approved scalar fields leave this projection. Never spread raw plan/catalog objects into the response. */
export function normalizeAtlas(value: unknown, catalogValue: unknown) {
  try {
    const plan = row(value), catalog = row(catalogValue);
    if (plan.Version !== 'qa-level200-normal7-v1' || plan.Level !== 200 || !Array.isArray(plan.Profiles) || plan.Profiles.length !== 7 || !Array.isArray(catalog.items)) return unavailable();
    if (typeof plan.CreatedAtUtc !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{1,7}Z$/.test(plan.CreatedAtUtc) || !Number.isFinite(Date.parse(plan.CreatedAtUtc))) return unavailable();
    const itemName = (group: number, number: number) => {
      const found = (catalog.items as unknown[]).map(row).filter(item => item.group === group && item.number === number);
      if (found.length !== 1) throw Error('invalid');
      return safeText(found[0].name);
    };
    const profiles: Profile[] = specs.map(spec => {
      const found = (plan.Profiles as unknown[]).map(row).filter(profile => profile.ClassNumber === spec.number);
      if (found.length !== 1) throw Error('invalid');
      const profile = found[0];
      if (profile.ClassName !== spec.name || profile.PointsPerLevel !== spec.points) throw Error('invalid');
      const pointBudget = int(profile.PointBudget), remainingPoints = int(profile.RemainingPoints);
      if (pointBudget !== 199 * spec.points) throw Error('invalid');
      const statNames = spec.number === 16 ? names : names.slice(0,4);
      if (!Array.isArray(profile.Stats) || profile.Stats.length !== statNames.length) throw Error('invalid');
      const stats = statNames.map(attribute => {
        const found = (profile.Stats as unknown[]).map(row).filter(stat => stat.Attribute === 'Base ' + attribute);
        if (found.length !== 1) throw Error('invalid');
        const initial = int(found[0].Initial), target = int(found[0].Target, initial);
        return {attribute, initial, target, allocated: target - initial};
      });
      if (stats.reduce((sum,stat) => sum + stat.allocated, remainingPoints) !== pointBudget) throw Error('invalid');
      const requirements = (value: unknown): Requirement[] => {
        if (!Array.isArray(value) || value.length > 6) throw Error('invalid');
        const result = value.map(value => {
          const requirement = row(value), source = requirement.Attribute;
          const attribute = source === 'Level' ? 'Level' : source === 'Total Energy Requirement Value' ? 'Energy' : names.find(name => source === 'Total ' + name);
          if (!attribute) throw Error('invalid');
          const minimum = int(requirement.Minimum);
          const available = attribute === 'Level' ? 200 : stats.find(stat => stat.attribute === attribute)?.target;
          if (available === undefined || minimum > available) throw Error('invalid');
          return {attribute, minimum};
        });
        if (new Set(result.map(req => req.attribute)).size !== result.length) throw Error('invalid');
        return result;
      };
      if (!Array.isArray(profile.Equipment) || profile.Equipment.length !== spec.slots.length) throw Error('invalid');
      const equipment = spec.slots.map(slot => {
        const found = (profile.Equipment as unknown[]).map(row).filter(item => item.Slot === slot);
        if (found.length !== 1) throw Error('invalid');
        const item = found[0], group = int(item.Group,0,15), number = int(item.Number,0,511);
        const expectedItem = slot < 2 ? spec.hands.find(hand => hand[0] === slot)?.slice(1) : [slot + 5,spec.armor];
        if (!expectedItem || group !== expectedItem[0] || number !== expectedItem[1]) throw Error('invalid');
        const name = itemName(group,number), level = int(item.Level,0,15);
        if (item.Name !== name || (name === 'Arrows' ? level !== 0 : level !== 7) || typeof item.HasSkill !== 'boolean') throw Error('invalid');
        const expectedSkill = skillByItem[`${group}:${number}`] ?? null;
        if (item.WeaponSkill !== expectedSkill || item.HasSkill !== (expectedSkill !== null)) throw Error('invalid');
        let weaponSkill: string | null = null;
        if (item.HasSkill) {
          const skill = int(item.WeaponSkill);
          if (slot > 1 || !weaponSkills[skill]) throw Error('invalid');
          weaponSkill = weaponSkills[skill];
        } else if (item.WeaponSkill !== null) throw Error('invalid');
        return {name, level, slot: slots[slot], requirements: requirements(item.Requirements), weaponSkill};
      });
      if (!Array.isArray(profile.Skills) || profile.Skills.length !== spec.skills.length) throw Error('invalid');
      const learned = spec.skills.map(number => {
        const found = (profile.Skills as unknown[]).map(row).filter(skill => skill.Number === number);
        if (found.length !== 1) throw Error('invalid');
        const skill = found[0], [name,group,itemNumber] = skills[number];
        if (skill.Name !== name || skill.LearnItemGroup !== group || skill.LearnItemNumber !== itemNumber) throw Error('invalid');
        return {name, learnItem: itemName(group,itemNumber), learnRequirements: requirements(skill.LearnRequirements), useRequirements: requirements(skill.UseRequirements)};
      });
      return {className: spec.name, level: 200, pointsPerLevel: spec.points, pointBudget, remainingPoints, stats, equipment, skills: learned};
    });
    return {status: 'available' as const, plannedAt: plan.CreatedAtUtc, profiles,
      message: 'Perfiles de prueba Level 200; no progresión natural. Preset administrativo con Equipment Normal +7 y Skills elegibles según el plan guardado. No acredita Drops, adquisición natural ni equilibrio de combate.'};
  } catch { return unavailable(); }
}

export async function atlas(
  readPlan: () => Promise<unknown> = () => Bun.file(new URL('../state/qa-profile-plan.json', import.meta.url)).json(),
  readCatalog: () => Promise<unknown> = () => Bun.file(new URL('../state/console-catalog.json', import.meta.url)).json(),
) {
  try {
    const [plan,catalog] = await Promise.all([readPlan(),readCatalog()]);
    return normalizeAtlas(plan,catalog);
  } catch { return unavailable(); }
}
