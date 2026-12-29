import { expect, it } from 'vitest';
import { AnalysisCorpus } from '../src/analysis/model';
import { swapAdvantage } from '../src/components/roomScore';
import { compile, project } from '../src/projection/engine';
import { projectedSwaps, swapEvaluator } from '../src/projection/swaps';
import { roomLineup, type Lineup } from '../src/projection/room';
import { indexPairs } from '../src/domain/scoring';
import { detailsLabel } from '../src/domain/swapActions';
import { evaluateSwaps, swapPlan } from '../src/domain/suggestedSwaps';
import { ROLES, type Pick, type Team } from '../src/domain/types';
import { swapFixture, synergy } from './fixtures/swaps';

it('agrees with 4A and full reprojection for every occupied permutation at ten picks', () => {
  const s = swapFixture(5);
  s.picks.enemy = ['122', '56', '84', '51', '267'].map((championId, i) => ({ role: ROLES[i], championId }));
  for (const a of s.picks.ally)
    for (const b of s.picks.enemy)
      for (const role of ROLES) s.dataset.pairs.push({ ...synergy({ ...a, role }, b, 0), relation: 'vs' });
  const ids = [...s.picks.ally, ...s.picks.enemy].map((p) => p.championId);
  const corpus = new AnalysisCorpus(ids, {
    metadata: s.dataset,
    model: s.shrinkage!,
    catalogue: { ...s.roleCatalogue!, entries: [] },
  });
  for (const id of ids)
    for (const role of ROLES)
      corpus.apply(
        corpus.pack(
          id + ':' + role,
          s.dataset.pairs.filter((p) => p.candidateChampionId === id && p.candidateRole === role),
        ),
      );
  const data = compile(corpus);
  const x = roomLineup(s);
  const before = project(data, x, false).projection!;
  const old = evaluateSwaps(s, 'ally', swapPlan(s, 'ally'), indexPairs(s.dataset.pairs));
  const result = projectedSwaps(data, x, before).ally;
  expect(result.evaluated).toBe(119);
  expect(result.all).toHaveLength(old.all.length);
  for (const row of result.all) {
    const fixed = x.fixed.slice();
    for (const { proposed } of row.moves) fixed[ROLES.indexOf(proposed.role)] = proposed.championId;
    expect(row.after).toBe(project(data, { ...x, fixed }, false).projection!.mean);
    expect(row.gain).toBeCloseTo(old.all.find((r) => r.key === row.key)!.gain, 12);
  }
});

// Symmetric pair coefficients already include the bar's signed normalization.
function partial(team: Team = 'ally') {
  const ids = Array.from({ length: 15 }, (_, i) => String(i + 1)),
    C = ids.length,
    E = 10 * C;
  const data = {
    ids,
    C,
    E,
    K: new Float64Array(E * E),
    covered: new Uint8Array(E * E).fill(2),
    general: Float64Array.from({ length: E }, (_, a) => 1 + (a % C)),
    catalogue: new Uint8Array(E),
    finalScore: () => 0,
  };
  const x: Lineup = { fixed: Array(10).fill(null), pools: Array.from({ length: 10 }, () => []), bans: [] };
  const sign = team === 'ally' ? 1 : -1;
  const pos = (r: number) => (team === 'ally' ? r : (r + 5) % 10);
  const edge = (r: number, c: number) => pos(r) * C + c - 1;
  function pair(a: number, b: number, k: number, directions = 2) {
    for (const i of [a * E + b, b * E + a]) {
      data.K[i] = sign * k;
      data.covered[i] = directions;
    }
  }
  for (const r of [0, 2, 6, 8]) {
    x.fixed[pos(r)] = String(r + 1);
    x.pools[pos(r)] = [String(r + 1)];
  }
  data.catalogue[edge(0, 3)] = data.catalogue[edge(2, 1)] = 1;
  x.pools[pos(1)] = ['11', '12'];
  x.pools[pos(5)] = ['11', '13', '14'];
  const assignment: Pick[] = [
    { role: 'Top', championId: '3' },
    { role: 'Mid', championId: '1' },
  ];
  const fixed = x.fixed.slice();
  fixed[pos(0)] = '3';
  fixed[pos(2)] = '1';
  const before = () => project(data, x, false).projection!;
  const run = () => swapEvaluator(data, x, before());
  const reference = () => project(data, { ...x, fixed }, false).projection!.mean;
  return { x, data, pair, edge, pos, assignment, run, before, reference };
}

it.each(['ally', 'enemy'] as const)(
  'matches a second projection with competing pools, weighted roles and bans for %s',
  (team) => {
    const { x, pair, edge, pos, assignment, run, before, reference } = partial(team);
    pair(edge(0, 1), edge(2, 3), -0.02);
    pair(edge(0, 3), edge(2, 1), 0.05);
    pair(edge(2, 1), edge(6, 7), 0.01);
    pair(edge(0, 3), edge(5, 11), 0.5);
    pair(edge(2, 3), edge(1, 12), 0.03);
    pair(edge(2, 1), edge(3, 15), 0.06);
    pair(edge(1, 11), edge(5, 13), -0.4);
    pair(edge(3, 14), edge(0, 3), 0, 0);
    const deltas = [];
    for (const ban of [false, true]) {
      if (ban) x.bans = ['11'];
      const p = before(),
        row = run().rank(team).all[0];
      expect(row.moves).toHaveLength(2);
      expect(row.before).toBe(p.mean);
      expect(row.after).toBeCloseTo(reference(), 12);
      expect(row.gain).toBeCloseTo((team === 'ally' ? 1 : -1) * (reference() - p.mean), 12);
      expect(run().evaluate(team, assignment)).toEqual(row);
      expect(swapAdvantage(row).delta.startsWith(team === 'ally' ? '+' : '−')).toBe(true);
      deltas.push(row.gain);
    }
    expect(deltas[0]).toBeGreaterThan(deltas[1]);
    x.pools[pos(5)] = ['11'];
    expect(before()).toBeUndefined();
  },
);

it('accepts off-pool flexes, requires changed edges before and after and distinguishes measured zero', () => {
  const { data, x, pair, edge, run } = partial();
  pair(edge(0, 3), edge(2, 1), 0.1, 1);
  pair(edge(6, 7), edge(8, 9), 0, 0);
  const result = () => run().rank('ally');
  expect(result().all).toHaveLength(1);
  for (const a of [edge(0, 1), edge(0, 3)]) {
    pair(a, edge(6, 7), 0, 0);
    expect(result().skipped).toBe(1);
    pair(a, edge(6, 7), 0, 1);
    expect(result().all).toHaveLength(1);
  }
  data.catalogue[edge(0, 3)] = 0;
  expect(result().evaluated).toBe(0);
  x.pools[0].push('3');
  expect(result().evaluated).toBe(1);
});

it('uses the unrounded gain for the arrow even when every delta displays +0.020', () => {
  const { pair, edge, run } = partial();
  for (const gain of [0.01999, 0.02, 0.02001]) {
    pair(edge(0, 3), edge(2, 1), gain);
    const { all } = run().rank('ally');
    expect(swapAdvantage(all[0]).delta).toBe('+0.020');
    expect(!!detailsLabel([...all, ...all], [])).toBe(gain >= 0.02);
  }
});
