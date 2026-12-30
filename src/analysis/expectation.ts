import { ROLES, type Pick } from '../domain/types';
import { checkedMoments, UnstableMoments } from '../projection/moments';
import { exactBanEffects, type ConditionalSlot } from '../projection/bans';
import { rankPositiveBans, symmetricPools } from './bans';
import { type AnalysisCorpus, NoLegalTeamsError, type PreparedAnalysis } from './model';
import type { preparePool } from './pool';
import type { SimulationResult } from './simulation';
import { enemyDiagnostics } from './enemies';

type Prepared = PreparedAnalysis | ReturnType<typeof preparePool>;
export type AnalysisResult = SimulationResult & {
  // method describes the distribution. The mean and all conditional diagnostics
  // are either exact together, or all estimated from the original sample.
  meanMethod: SimulationResult['method'];
};
export type PopulationMoments = ReturnType<typeof populationMoments>;

// Worker-local scratch space. Only active edges are queried, even when a ban
// requires recomputing the reduced population. Rewrite every active pair per job.
export function populationMoments(data: AnalysisCorpus, prepared: Prepared, picks: Pick[], K: Float64Array) {
  const ids = data.ids,
    C = ids.length,
    E = 10 * C;
  const groups =
    'joint' in prepared
      ? prepared.joint
      : [
          ...ROLES.map((role) => {
            const id = picks.find((p) => p.role === role)!.championId;
            return [{ champion: data.championIndex(id), key: data.keyIndex(id, role), weight: 1 }];
          }),
          ...prepared.pools,
        ];
  const weights = new Float64Array(E),
    queries: number[] = [];
  for (const [r, group] of groups.entries()) {
    const total = group.reduce((sum, p) => sum + p.weight, 0);
    for (const p of group) {
      const a = r * C + p.champion;
      weights[a] = p.weight / total;
      queries.push(a);
    }
  }

  function pair(r: number, s: number, values?: Float64Array) {
    const left = groups[r],
      right = groups[s];
    const relation = r < 5 && s >= 5 ? 'vs' : 'with';
    for (const [i, p] of left.entries()) {
      const a = r * C + p.champion;
      for (const [j, q] of right.entries()) {
        if (p.champion === q.champion) continue;
        const b = s * C + q.champion;
        const raw = values
          ? values[i * right.length + j]
          : (data.interaction(p.key, q.key, relation).value ?? 0);
        K[a * E + b] = K[b * E + a] = ((r < 5 ? raw : -raw) * 2) / 45;
      }
    }
  }
  if ('joint' in prepared) {
    for (const p of prepared.pairs) pair(p.r, p.s, p.values);
  } else {
    // The fixed-ally sampler stores only the sums of its cross-team interactions.
    for (let r = 0; r < 5; r++) for (let s = r + 1; s < 10; s++) pair(r, s);
    for (const p of prepared.synergies) pair(p.r + 5, p.s + 5, p.values);
  }

  const calc = checkedMoments(weights, queries, K, C);
  if (!calc) throw new NoLegalTeamsError('No legal matchup exists across the ten roles.');
  const { Z, mu, mass, forced, bySlot } = calc;
  const symmetric = symmetricPools(groups);
  const mean = symmetric ? 0 : mu;
  const slots: ConditionalSlot[] = groups.map(() => ({ values: {} }));
  let allies = 0,
    matchups = 0,
    enemies = 0;
  for (const a of queries) {
    const r = Math.floor(a / C);
    const probability = (weights[a] * mass[a]) / Z;
    if (!(probability >= 0 && probability <= 1 + 1e-8) || (probability && !Number.isFinite(forced[a])))
      throw new UnstableMoments('Invalid marginal');
    slots[r].values[ids[a % C]] = { probability, after: probability ? forced[a] : null };
    if (!probability) continue;
    // Marginalise the first endpoint of each unordered pair exactly once.
    for (let s = r + 1; s < 10; s++) {
      const term = probability * bySlot[a * 10 + s];
      if (s < 5) allies += term;
      else if (r < 5) matchups += term;
      else enemies += term;
    }
  }
  if (!(Math.abs(allies + matchups + enemies - mean) < 1e-8))
    throw new UnstableMoments('Inconsistent contributions');
  if (symmetric) {
    allies = (allies - enemies) / 2;
    enemies = -allies;
    matchups = 0;
  }
  // The prepared groups already exclude bans and fix selected or singleton roles.
  const fixed = groups.map((group) => (group.length === 1 ? ids[group[0].champion] : null));
  const bans = symmetric ? [] : rankPositiveBans(exactBanEffects({ ids, K, C }, weights, { fixed, bans: [] }, slots, mean));
  return {
    mean,
    slots,
    bans,
    contributions: { allies, matchups, enemies, sum: allies + matchups + enemies },
  };
}

export function createAnalysisFinalizer() {
  let matrix: Float64Array | undefined;
  return async (
    data: AnalysisCorpus,
    prepared: Prepared,
    picks: Pick[],
    sample: SimulationResult,
    checkpoint: () => Promise<void>,
  ) => {
    let moments: PopulationMoments | undefined;
    if (sample.method === 'monte-carlo') {
      await checkpoint();
      const length = (10 * data.ids.length) ** 2;
      if (matrix?.length !== length) matrix = new Float64Array(length);
      try {
        moments = populationMoments(data, prepared, picks, matrix);
      } catch (error) {
        if (!(error instanceof UnstableMoments)) throw error;
      }
      await checkpoint();
    }
    // Preserve the empirical mean through variance, paired exclusions and tail diagnostics.
    const enemies = await enemyDiagnostics(sample, prepared, checkpoint, moments);
    const result: AnalysisResult = moments
      ? { ...sample, meanMethod: 'exact', mean: moments.mean, contributions: moments.contributions }
      : { ...sample, meanMethod: sample.method };
    return { result, enemies };
  };
}
