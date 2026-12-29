import { rankPositiveBans, type BanEffect } from '../analysis/bans';
import { checkedMoments } from './moments';
import type { Lineup } from './room';

export type ConditionalSlot = { values: Record<string, { probability: number; after: number | null }> };

export function shortlist(effects: BanEffect[]) {
  const ranked = rankPositiveBans(effects);
  if (!ranked.length) return [];
  const cutoff = ranked[0].score / 4;
  return ranked.slice(0, 10).filter((b) => b.score >= cutoff);
}

// Under uniqueness the events "champion c fills slot r" are disjoint. Their
// probabilities and forced means are already available from the pick projection.
export function exactBanEffects(
  { ids, K, C }: { ids: string[]; K: Float64Array; C: number },
  weights: Float64Array,
  { fixed, bans }: Pick<Lineup, 'fixed' | 'bans'>,
  slots: ConditionalSlot[],
  mean: number,
  replacing?: string,
) {
  const unavailable = new Set([...fixed, ...bans, replacing]);
  const effects: BanEffect[] = [];
  // With interchangeable teams the global gain is exactly zero for every ban.
  const half = weights.length / 2;
  if (weights.subarray(0, half).every((v, i) => v === weights[i + half])) return [];
  for (const [c, championId] of ids.entries()) {
    if (unavailable.has(championId)) continue;
    let ally = 0,
      enemy = 0,
      allyLoss = 0,
      enemyLoss = 0;
    for (const [r, slot] of slots.entries()) {
      if (fixed[r]) continue;
      const value = slot.values[championId];
      if (!value?.probability || value.after === null) continue;
      const loss = value.probability * (mean - value.after);
      if (r < 5) {
        ally += value.probability;
        allyLoss += loss;
      } else {
        enemy += value.probability;
        enemyLoss += loss;
      }
    }
    if (!enemy) continue;
    function gain(both: boolean) {
      const kept = 1 - enemy - (both ? ally : 0);
      if (kept >= 1e-6) return (enemyLoss + (both ? allyLoss : 0)) / kept;
      // Avoid subtracting nearly equal masses. Recheck the full matching
      // (including competing pools) and use the stable reduced partition.
      const remaining = weights.slice();
      for (let r = both ? 0 : 5; r < 10; r++) remaining[r * C + c] = 0;
      const edges = [];
      for (const [i, w] of remaining.entries()) if (w > 0) edges.push(i);
      const next = checkedMoments(remaining, edges, K, C);
      return next ? next.mu - mean : null;
    }
    const globalGain = gain(true);
    if (globalGain === null) continue;
    const enemyGain = ally ? gain(false) : globalGain;
    if (enemyGain === null) continue;
    effects.push({
      championId,
      ally,
      enemy,
      globalGain,
      enemyGain,
      after: mean + globalGain,
      score: Math.min(globalGain, enemyGain),
    });
  }
  return effects;
}
