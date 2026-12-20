import { ROLES, type Pick } from '../domain/types';
import { INDIVIDUAL_DENOMINATOR } from '../domain/scoring';
import type { AnalysisCorpus } from './model';
import type { SimulationResult } from './simulation';

// Only expose a fixed matchup after exhaustive enumeration. Read the same
// consolidated interactions as the simulation, without transferring the corpus.
export function fixedMatchup(data: AnalysisCorpus, result: SimulationResult, allies: Pick[]) {
  if (result.method !== 'exact' || result.N !== 1) return;
  const ids = [
    ...(result.allyTeams
      ? Array.from(result.allyTeams, (i) => result.championIds[i])
      : allies.map((p) => p.championId)),
    ...Array.from(result.teams, (i) => result.championIds[i]),
  ];
  const keys = ids.map((id, i) => data.keyIndex(id, ROLES[i % 5]));
  return ids.map((id, i) => {
    const pairs = keys.map((key, j) => {
      if (i === j) return null;
      const synergy = i < 5 === j < 5;
      const x = data.interaction(keys[i], key, synergy ? 'with' : 'vs');
      return {
        ...x,
        contribution: x.value === null ? null : x.value === 0 ? 0 : ((i < 5 ? 1 : -1) * x.value * 2) / 45,
      };
    });
    return {
      id,
      pairs,
      score: pairs.reduce((sum, pair) => sum + (pair?.value ?? 0), 0) / INDIVIDUAL_DENOMINATOR,
    };
  });
}
