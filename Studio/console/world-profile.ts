type Reader = () => Promise<unknown>;
type Dependencies = {query: Reader; readReview: Reader; now: () => Date};
type RecordValue = Record<string, unknown>;

const fields = 'ExperienceRate,MasterExperienceRate,MaximumLevel,MaximumMasterLevel,MaximumPartySize';
const record = (value: unknown): RecordValue => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RecordValue : {};
const number = (value: unknown, integer = false): number | null => typeof value === 'number' && Number.isFinite(value) && value >= (integer ? 1 : 0) && (!integer || Number.isInteger(value)) ? value : null;

/** Only these approved scalar values can leave the server; errors and raw replies never do. */
export function normalizeWorldProfile(query: unknown, review: unknown, checkedAt: string) {
  const page = record(query);
  const items = Array.isArray(page.items) ? page.items : [];
  const item = items.length === 1 && page.total === 1 ? record(items[0]) : {};
  const values = {
    experienceRate: number(item.ExperienceRate),
    masterExperienceRate: number(item.MasterExperienceRate),
    maximumLevel: number(item.MaximumLevel, true),
    maximumMasterLevel: number(item.MaximumMasterLevel, true),
    maximumPartySize: number(item.MaximumPartySize, true),
  };
  const available = Object.values(values).filter(value => value !== null).length;
  const status = available === 5 ? 'available' as const : available ? 'partial' as const : 'unavailable' as const;
  const saved = record(review);
  const reviewDate = typeof saved.reviewDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(saved.reviewDate) && Number.isFinite(Date.parse(saved.reviewDate)) ? saved.reviewDate : null;
  const config = record(saved.verifiedCurrentConfiguration);
  const reset = record(config.reset);
  const servers = Array.isArray(config.serverDefinitions) ? config.serverDefinitions : [];
  const resetEnabled = reviewDate && typeof reset.featurePluginActive === 'boolean' ? reset.featurePluginActive : null;
  const pvpValues = servers.map(server => record(server).pvpEnabled);
  const pvpEnabledOnReviewedChannels = reviewDate && pvpValues.length > 0 && pvpValues.every(value => typeof value === 'boolean') && pvpValues.every(value => value === pvpValues[0]) ? pvpValues[0] as boolean : null;
  const hasSnapshot = reviewDate !== null && (resetEnabled !== null || pvpEnabledOnReviewedChannels !== null);
  return {
    live: {
      status,
      checkedAt,
      source: 'Lectura actual del servidor',
      ...values,
      message: status === 'available'
        ? 'EXP y Master EXP globales guardadas. El ExperienceRate del canal multiplica ambos valores; estos datos no confirman sus rates cargados.'
        : status === 'partial'
          ? 'Algunos datos no están disponibles. El multiplicador del canal afecta EXP y Master EXP y no está incluido.'
          : 'Lectura actual no disponible. No se sustituyó por valores de una revisión anterior.',
    },
    reviewSnapshot: {
      status: hasSnapshot ? 'saved_review' as const : 'unavailable' as const,
      reviewDate: hasSnapshot ? reviewDate : null,
      source: 'Revisión guardada; no es estado en vivo',
      resetEnabled: hasSnapshot ? resetEnabled : null,
      pvpEnabledOnReviewedChannels: hasSnapshot ? pvpEnabledOnReviewedChannels : null,
      message: hasSnapshot
        ? 'Estos datos corresponden a la fecha de revisión y pueden haber cambiado. Reset indica la función jugable, no el contador de un personaje. PvP se refiere a los canales revisados, no a conexiones activas.'
        : 'Revisión guardada no disponible.',
    },
  };
}

/** Reads only; no caching, mutations, configuration fallbacks, or permission changes. */
export async function worldProfile(dependencies: Partial<Dependencies> = {}) {
  const checkedAt = (dependencies.now ?? (() => new Date()))().toISOString();
  const query = dependencies.query ?? (async () => {
    const {call} = await import('./mcp');
    return call('config_query', {type: 'GameConfiguration', fields, limit: 2});
  });
  const readReview = dependencies.readReview ?? (() => Bun.file(new URL('../state/config-review.json', import.meta.url)).json());
  const results = await Promise.allSettled([Promise.resolve().then(query), Promise.resolve().then(readReview)]);
  return normalizeWorldProfile(
    results[0].status === 'fulfilled' ? results[0].value : undefined,
    results[1].status === 'fulfilled' ? results[1].value : undefined,
    checkedAt,
  );
}
