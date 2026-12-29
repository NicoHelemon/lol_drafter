import { roomBans } from './bans';
import { AnalysisCorpus, ANALYSIS_MIN_GAMES } from '../analysis/model';
import { ROLE_SHARE_MIN } from '../domain/catalogue';
import { ROLES } from '../domain/types';
import { quantile } from '../domain/exceptionalPicks';
import { INDIVIDUAL_DENOMINATOR } from '../domain/scoring';
import { TEAM_DENOMINATOR } from '../domain/teamScore';
import { WEIGHTS } from '../domain/weights';
import { checkedMoments } from './moments';
import type { Lineup, Slot, Outcome, Estimate } from './room';

export const PREVIEW_FIT_GAP = 0.5;
const numeric = (a: string, b: string) => Number(a) - Number(b);

// Compile once per immutable snapshot. AnalysisCorpus returns the same
// consolidated, already shrunk directions used by scoreForTeam.
export function compile(corpus: AnalysisCorpus) {
  const { ids, width: n } = corpus,
    C = ids.length,
    E = n * 2;
  const K = new Float64Array(E * E),
    covered = new Uint8Array(E * E);
  const general = new Float64Array(E),
    catalogue = new Uint8Array(E);
  for (const entry of corpus.context.catalogue.entries) {
    const a = corpus.keyIndex(entry.championId, entry.role);
    if (entry.games >= ANALYSIS_MIN_GAMES) {
      general[a] = general[a + n] = entry.games;
      if (entry.lanePercent >= ROLE_SHARE_MIN) catalogue[a] = catalogue[a + n] = 1;
    }
  }
  for (let a = 0; a < E; a++)
    for (let b = a + 1; b < E; b++) {
      const r = Math.floor(a / C),
        t = Math.floor(b / C);
      if (r === t || a % C === b % C) continue;
      const rel = r < 5 && t >= 5 ? 'vs' : 'with';
      const pair = corpus.interaction(a % n, b % n, rel);
      if (pair.value === null) continue;
      const weight = WEIGHTS[ROLES[r % 5]][rel][ROLES[t % 5]]! + WEIGHTS[ROLES[t % 5]][rel][ROLES[r % 5]]!;
      K[a * E + b] = K[b * E + a] =
        ((r < 5 ? 1 : -1) * pair.value * weight) / (INDIVIDUAL_DENOMINATOR * TEAM_DENOMINATOR);
      covered[a * E + b] = covered[b * E + a] = pair.directions;
    }
  // Nine fixed partners: reproduce the historical sum (opponents first)
  // without a round trip through the collective normalisation.
  function finalScore(a: number, partners: number[]) {
    let sum = 0;
    for (const b of partners) {
      const rel = a < n === b < n ? 'with' : 'vs';
      sum += corpus.interaction(a % n, b % n, rel).value ?? 0;
    }
    return sum / INDIVIDUAL_DENOMINATOR;
  }
  return { ids, C, E, general, catalogue, K, covered, finalScore };
}

// A reference may be empty even when the current draft has a legal completion.
export function project(
  data: ReturnType<typeof compile>,
  lineup: Lineup,
  banAction: { replacing?: string } | false = {},
): Outcome {
  const { ids, C, E, general, catalogue, K, covered } = data;
  const { fixed, pools, bans } = lineup;
  const banned = new Set(bans);
  const picks = fixed.flatMap((id, r) => (id ? [r * C + ids.indexOf(id)] : []));
  const rows = fixed.map((_, r) => ids.flatMap((id, c) => (banned.has(id) ? [] : [r * C + c])));
  const w = new Float64Array(E),
    base = new Float64Array(E);
  for (const [r, row] of rows.entries()) {
    const pool = new Set(pools[r]);
    let sum = 0;
    for (const a of row) {
      const id = ids[a % C];
      base[a] = pool.size ? Number(pool.has(id)) : general[a];
      w[a] = fixed[r] ? Number(fixed[r] === id) : base[a];
      sum += w[a];
    }
    if (!sum)
      return {
        reason: pool.size && !fixed[r] ? 'A pool has no available picks.' : 'No eligible choices for a role.',
      };
    for (const a of row) w[a] /= sum;
  }
  const calc = checkedMoments(w, rows.flat(), K, C);
  if (!calc) return { reason: 'Picks, bans and pools leave no legal draft.' };
  const { mu, mass, forced, incidentMean, bySlot } = calc;
  let known = 0;
  for (const [i, a] of picks.entries()) for (const b of picks.slice(i + 1)) known += K[a * E + b];
  const mean = picks.length === 10 ? known : mu;
  const slots = rows.map((row, r): Slot => {
    const sign = r < 5 ? 1 : -1,
      others = picks.filter((b) => Math.floor(b / C) !== r);
    const partners = others.length === 9 && r < 5 ? [...others.slice(4), ...others.slice(0, 4)] : others;
    const legal = row.filter((a) => Number.isFinite(forced[a]));
    function average(weights: Float64Array) {
      let z = 0,
        t = 0;
      for (const a of legal) {
        const m = weights[a] * mass[a];
        z += m;
        t += m * forced[a];
      }
      return { z, value: z ? t / z : null };
    }
    const { z, value: reference } = average(base),
      g = average(general);
    const values: Record<string, Estimate> = {};
    for (const a of row) {
      const ok = Number.isFinite(forced[a]);
      // Keep the existing scalar result authoritative. The packed matrix
      // stores raw interaction units (before division by nine), ally slots first.
      const offset = a * fixed.length;
      if (ok) {
        for (let t = 0; t < fixed.length; t++)
          bySlot[offset + t] *= (sign * TEAM_DENOMINATOR * INDIVIDUAL_DENOMINATOR) / 2;
      }
      values[ids[a % C]] = {
        offset,
        after: ok ? forced[a] : null,
        // Each pair in K counts both players with identical unit weights.
        // Undo the factor 2/5 and orient the incident score to the picker.
        individual: !ok
          ? null
          : partners.length === 9
            ? data.finalScore(a, partners)
            : sign * incidentMean[a] * (TEAM_DENOMINATOR / 2),
        impact: !ok || reference === null ? null : sign * (forced[a] - reference),
        probability: z && ok ? (base[a] * mass[a]) / z : 0,
      };
    }
    const eligible = legal
      .filter((a) => catalogue[a] && others.every((b) => covered[a * E + b]))
      .map((a) => {
        const id = ids[a % C],
          score = sign * (forced[a] - g.value!),
          p = (general[a] * mass[a]) / g.z;
        return { a, id, score, p, t: p * Math.max(0, score) };
      });
    if (eligible.length >= 20) {
      const sorted = eligible.map((e) => values[e.id].individual!).sort((a, b) => a - b);
      const low = quantile(sorted, 0.05),
        median = quantile(sorted, 0.5),
        high = quantile(sorted, 0.95);
      for (const { a, id } of eligible) {
        const v = values[id].individual!,
          gap = v - median;
        const kind =
          v >= high && gap >= PREVIEW_FIT_GAP
            ? 'positive'
            : v <= low && gap <= -PREVIEW_FIT_GAP
              ? 'negative'
              : null;
        if (kind && Math.round((Math.abs(v) + Number.EPSILON) * 100) > 0 && v > 0 === (kind === 'positive')) {
          values[id].fit = {
            kind,
            gap,
            total: others.length,
            provisional: others.length < 9 || others.some((b) => covered[a * E + b] < 2),
          };
        }
      }
    }
    const frequent = [...eligible].sort((a, b) => b.p - a.p || numeric(a.id, b.id)).map((e) => e.id);
    const best = [...eligible].sort((a, b) => b.score - a.score || numeric(a.id, b.id))[0];
    const ranked = eligible.sort((a, b) => b.t - a.t || b.p - a.p || numeric(a.id, b.id));
    const hybrid = best ? [...new Set([best.id, frequent[0], ...ranked.map((e) => e.id)])] : [];
    for (const { id, t } of eligible) {
      values[id].reason =
        id === best?.id
          ? 'Best for team'
          : id === frequent[0]
            ? 'Most popular'
            : t > 0
              ? 'Balanced pick'
              : 'By popularity';
    }
    return { reference, personal: pools[r].length > 0, values, frequent, hybrid };
  });
  // Fixed slots have a point mass on their pick, not their reopened pool.
  // Open slots use the joint distribution conditioned on global uniqueness.
  let total = 0;
  for (const [r, slot] of slots.entries()) {
    const id = fixed[r];
    const expected = id
      ? slot.values[id].individual!
      : Object.values(slot.values).reduce((sum, v) => sum + v.probability * (v.individual ?? 0), 0);
    total += (r < 5 ? 1 : -1) * expected;
  }
  if (!(Math.abs(total / TEAM_DENOMINATOR - mean) < 1e-8)) throw Error('Inconsistent individual scores');
  const suggestions = banAction ? roomBans(data, w, lineup, slots, mean, banAction.replacing) : [];
  return { projection: { mean, known, slots, interactions: bySlot, fixed, suggestions } };
}
