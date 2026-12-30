import { expect, it } from 'vitest';
import { AnalysisCorpus, prepareAnalysis } from '../src/analysis/model';
import { populationMoments } from '../src/analysis/expectation';
import { compareMeans, modes } from '../src/analysis/searchRanking';
import {
  diverseRecommendations,
  findBestCompositions,
  type SearchInput,
  type SearchResult,
} from '../src/analysis/search';
import { ROLES } from '../src/domain/types';
import { analysisFixture } from './fixtures/analysis-state';

const fast = { yield: async () => {} };
function fixture(n: number, flat = false) {
  const ids = Array.from({ length: 100 }, (_, i) => String(i + 1));
  const data = new AnalysisCorpus(ids, analysisFixture());
  const length = (data.width * (data.width - 1)) / 2;
  data.loadCompact({
    with: Float64Array.from({ length }, (_, i) => (flat ? 0 : (i % 7) - 3)),
    vs: Float64Array.from({ length }, (_, i) => (flat ? 0 : (i % 19) - 8)),
    withMask: new Uint8Array(length).fill(3),
    vsMask: new Uint8Array(length).fill(1),
  });
  const input: SearchInput = {
    seed: 42,
    bans: [],
    locks: {},
    pools: Object.fromEntries(ROLES.map((r, i) => [r, ids.slice(16 * i, 16 * i + n)])) as SearchInput['pools'],
    enemy: Object.fromEntries(
      ROLES.map((role, i) => [role, { kind: 'pool', champions: ids.slice(16 * i + 1, 16 * i + 3) }]),
    ),
  };
  return { data, input };
}

it('filters the entire order before any quota, emits stable prefixes and evaluates the union once', async () => {
  const { data, input } = fixture(5, true);
  const partial: SearchResult[] = [];
  const evaluated: string[] = [];
  const final = await findBestCompositions(data, input, {
    ...fast,
    publish: (r) => partial.push(r),
    selection: (phase, teams) => {
      expect(phase).toBe('finalizing');
      for (const team of teams) evaluated.push(team.map((p) => p.championId).join(':'));
    },
  });
  const all = Object.values(input.pools).reduce<string[][]>(
    (acc, pool) => acc.flatMap((team) => pool.map((c) => [...team, c])),
    [[]],
  );
  const exhaustive = all.map((ids) => ({
    ...final.recommendations[0],
    id: ids.join(':'),
    picks: ids.map((championId, i) => ({ championId, role: ROLES[i] })),
  }));
  expect(final.feasible).toBe(3125);
  expect(partial.map((r) => r.complete)).toEqual([false, false]);
  for (const mode of modes) {
    const expected = diverseRecommendations(exhaustive, mode, 50).map((x) => x.id);
    expect(final.lists![mode]).toEqual(expected);
    expect(expected.length).toBeGreaterThan(25);
    for (const [i, r] of [...partial, final].entries()) {
      const ids = expected.slice(0, [5, 25, 50][i]);
      expect(r.lists![mode].slice(0, ids.length)).toEqual(ids);
      expect(ids.every((id) => r.recommendations.some((row) => row.id === id))).toBe(true);
    }
  }
  expect(new Set(evaluated)).toEqual(new Set(Object.values(final.lists!).flat()));
  expect(evaluated.length).toBe(final.finalists);
  expect(new Set(evaluated).size).toBe(evaluated.length);
  expect(final.recommendations).toEqual((await findBestCompositions(data, input, fast)).recommendations);
});

it('uses the same exact expectation as Analyze and preserves simulated distributions across tiers', async () => {
  const { data, input } = fixture(1);
  input.pools.Top = ['1', '2', '3', '4', '5', '6', '7'];
  input.enemy = Object.fromEntries(
    ROLES.map((role, r) => [role, { kind: 'pool', champions: data.ids.slice(16 * r + 1, 16 * r + 11) }]),
  );
  const original = await findBestCompositions(data, input, fast);
  const streamed = await findBestCompositions(data, input, {
    ...fast,
    publish: (r) => expect(r.recommendations).toHaveLength(5),
  });
  expect(streamed.recommendations).toEqual(original.recommendations);
  const changed = await findBestCompositions(data, { ...input, seed: 17 }, fast);
  expect(changed.lists).toEqual(original.lists);
  expect(changed.recommendations.map((r) => r.mean)).toEqual(original.recommendations.map((r) => r.mean));
  expect(original.lists!.balanced).toHaveLength(1);
  expect(original.lists!.overall).toHaveLength(7);
  const matrix = new Float64Array((10 * data.ids.length) ** 2);
  for (const row of original.recommendations) {
    expect(row.method).toBe('monte-carlo');
    const p = prepareAnalysis(data, { ...input, picks: row.picks });
    const ref = populationMoments(data, p, row.picks, matrix);
    expect(row.mean).toBeCloseTo(ref.mean, 11);
    for (const k of ['allies', 'matchups', 'enemies', 'sum'] as const)
      expect(row.contributions[k]).toBeCloseTo(ref.contributions[k], 11);
  }
}, 30000);

it('treats role assignments as distinct even when diversity is zero and uses unrounded values', async () => {
  const { data, input } = fixture(1);
  input.pools.Top = input.pools.Jungle = ['1', '17'];
  const result = await findBestCompositions(data, input, fast);
  expect(result.lists!.overall).toHaveLength(2);
  expect(result.lists!.balanced).toHaveLength(1);
  expect(result.lists!.high).toEqual(result.lists!.balanced);
  expect(result.recommendations[0].mean).not.toBe(result.recommendations[1].mean);
  expect(compareMeans(0.12342, 0.12341, '9:2', '1:2', String)).toBeLessThan(0);
  expect(compareMeans(0.12342, 0.12342, '10:2', '2:2', String)).toBeLessThan(0);
});

it('stops a superseded search after a published tier', async () => {
  const { data, input } = fixture(4);
  let count = 0;
  await expect(
    findBestCompositions(data, input, {
      ...fast,
      publish: () => {
        count++;
      },
      check: () => {
        if (count) throw new Error('cancelled');
      },
    }),
  ).rejects.toThrow('cancelled');
  expect(count).toBe(1);
});

it('refuses the first legal lineup above one million without silently shortening the search', async () => {
  const { data, input } = fixture(16);
  input.enemy = Object.fromEntries(
    ROLES.map((role, i) => [role, { kind: 'pool', champions: data.ids.slice(80, 90 + i) }]),
  );
  await expect(findBestCompositions(data, input, fast)).rejects.toThrow('1,000,000 legal allied compositions');
}, 30000);
