import { ROLES, type Champion, type Role, type RoleCatalogue } from './types';
export const ROLE_SHARE_MIN = 5;
export function validateCatalogue(raw: unknown, ids: Set<string>): RoleCatalogue {
  const c = raw as RoleCatalogue;
  if (
    !c ||
    c.schemaVersion !== 1 ||
    !Number.isFinite(Date.parse(c.capturedAt)) ||
    !c.source ||
    !c.context ||
    !Array.isArray(c.entries) ||
    c.entries.length < 1 ||
    c.entries.length > ids.size * 5
  )
    throw Error('Invalid role catalogue');
  const seen = new Set<string>();
  for (const e of c.entries) {
    const key = `${e.championId}:${e.role}`;
    if (
      !ids.has(e.championId) ||
      !ROLES.includes(e.role) ||
      seen.has(key) ||
      !Number.isInteger(e.games) ||
      e.games < 0 ||
      [e.lanePercent, e.pickPercent].some((n) => !Number.isFinite(n) || n < 0 || n > 100)
    )
      throw Error('Invalid role catalogue entry');
    seen.add(key);
  }
  return c;
}
export function normalizeChampion(value: string) {
  return value
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function pickRateLabel(rate?: number) {
  return rate === undefined ? '—' : rate > 0 && rate < 0.05 ? '<0.1%' : rate.toFixed(1) + '%';
}

// Only unfiltered, comparable lanes can serve as ten observations per game.
// Each role represents two players and its rounded pick rates should sum to 200%.
function globalDenominator(champions: Champion[], catalogue?: RoleCatalogue) {
  if (!catalogue || catalogue.fictional) return;
  const { context, entries } = catalogue;
  if (
    context.unit !== 'percentage_points' ||
    ['minGames', 'minLanePercent', 'minPickPercent'].some((k) => context[k] !== 0)
  )
    return;
  const ids = new Set(champions.map((c) => c.id));
  const volumes = [];
  for (const role of ROLES) {
    const lane = entries.filter((e) => e.role === role);
    if (
      lane.length !== ids.size ||
      new Set(lane.map((e) => e.championId)).size !== ids.size ||
      lane.some((e) => !ids.has(e.championId))
    )
      return;
    const volume = lane.reduce((n, e) => n + e.games, 0);
    const rates = lane.reduce((n, e) => n + e.pickPercent, 0);
    if (!(volume > 0) || Math.abs(rates - 200) > lane.length * 0.005 + 1e-6) return;
    volumes.push(volume);
  }
  // Reject materially different sampling frames instead of imputing missing games.
  if (Math.max(...volumes) > 1.05 * Math.min(...volumes)) return;
  return volumes.reduce((n, v) => n + v, 0);
}

export function catalogueChoices(
  champions: Champion[],
  catalogue: RoleCatalogue | undefined,
  options: { role: Role | 'all'; sort: 'alphabetical' | 'popularity'; query: string; pinned: string[] },
) {
  const { role, sort, pinned } = options;
  const rows = new Map(catalogue?.entries.map((e) => [`${e.championId}:${e.role}`, e]));
  const totals = new Map<string, number>();
  const denominator = role === 'all' ? globalDenominator(champions, catalogue) : undefined;
  if (role === 'all')
    for (const e of catalogue?.entries ?? [])
      totals.set(e.championId, (totals.get(e.championId) ?? 0) + e.games);
  const query = normalizeChampion(options.query);
  return champions
    .filter((c) => normalizeChampion(c.name).includes(query))
    .map((c) => {
      const row = rows.get(`${c.id}:${role}`);
      const games = role === 'all' ? totals.get(c.id) : row?.games;
      const popularity = denominator && games !== undefined ? (1000 * games) / denominator : row?.pickPercent;
      const outside = !!catalogue && role !== 'all' && (row?.lanePercent ?? -1) < ROLE_SHARE_MIN;
      return { ...c, games, popularity, outside };
    })
    .filter((c) => query || !c.outside || pinned.includes(c.id))
    .sort(
      (a, b) =>
        (query ? Number(a.outside) - Number(b.outside) : 0) ||
        (sort === 'popularity'
          ? (b.popularity ?? -1) - (a.popularity ?? -1) || (b.games ?? -1) - (a.games ?? -1)
          : 0) ||
        a.name.localeCompare(b.name, 'en'),
    );
}
