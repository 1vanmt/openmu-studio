/** Offline progression uses server-owned curves and the existing single-use characters_update preview. */
export function prepareProgression(body: any, state: any) {
  if (state.online) throw new Error('Para editar Progreso, sal de la cuenta y actualiza el personaje.');
  const rules = state.progressionRules;
  const before = state.progression;
  if (!rules || !before || rules.allowDecrease !== false || !Number.isInteger(rules.maximumLevel)
      || !Number.isInteger(rules.maximumMasterLevel) || rules.maximumPoints !== 65535) {
    throw new Error('El servidor todavía no ofrece el editor de Progreso coherente. Actualiza OpenMU antes de usarlo.');
  }
  const input = body.payload ?? body;
  const integer = (field: string, minimum: number, maximum: number) => {
    const value = input[field];
    if (!Number.isInteger(value) || value < minimum || value > maximum) {
      throw new Error(`${field}: introduce un entero entre ${minimum} y ${maximum}.`);
    }
    return value;
  };
  const progression = {
    level: integer('level', 1, rules.maximumLevel),
    masterLevel: integer('masterLevel', 0, rules.maximumMasterLevel),
    levelUpPoints: integer('levelUpPoints', 0, rules.maximumPoints),
    masterLevelUpPoints: integer('masterLevelUpPoints', 0, rules.maximumPoints),
  };
  if (progression.level < before.level || progression.masterLevel < before.masterLevel) {
    throw new Error('Bajar Level o Master Level no está disponible: se conservan los Stats, Skills y Equipment existentes.');
  }
  if ((progression.masterLevel > 0 || progression.masterLevelUpPoints > 0)
      && (!rules.isMasterClass || progression.level !== rules.maximumLevel)) {
    throw new Error('El progreso Master requiere una clase Master y el Level máximo configurado.');
  }
  if (progression.masterLevel === 0 && progression.masterLevelUpPoints !== 0) {
    throw new Error('Master Level 0 requiere Master Points 0.');
  }
  return {
    tool: 'characters_update' as const,
    args: { characterName: body.characterName, patch: JSON.stringify({ progression }) },
    title: `Ajustar Progreso de ${body.characterName}: Level ${progression.level}, Master Level ${progression.masterLevel}, Points ${progression.levelUpPoints}, Master Points ${progression.masterLevelUpPoints}`,
  };
}
