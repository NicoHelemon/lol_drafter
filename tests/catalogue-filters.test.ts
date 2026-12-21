import { it, expect } from 'vitest';
import { ROLES } from '../src/domain/types';
import {
  catalogueChoices,
  validateCatalogue,
  normalizeChampion,
  pickRateLabel,
} from '../src/domain/catalogue';
import { initialState, champions, championIds } from '../src/data/provider';
it('uses champion role share for filtering, observed games for popularity and preserves selected off-role champions', () => {
  const c = initialState('p', 'P').roleCatalogue!;
  c.entries = [
    { championId: '58', role: 'Top', lanePercent: 95, pickPercent: 6, games: 1000 },
    { championId: '103', role: 'Top', lanePercent: 1, pickPercent: 0.1, games: 20 },
    { championId: '164', role: 'Top', lanePercent: 70, pickPercent: 3, games: 500 },
  ];
  const opts = { role: 'Top' as const, sort: 'popularity' as const, query: '', pinned: [] as string[] };
  expect(catalogueChoices(champions, c, opts).map((c) => c.id)).toEqual(['58', '164']);
  expect(catalogueChoices(champions, c, { ...opts, pinned: ['103'] }).map((c) => c.id)).toEqual([
    '58',
    '164',
    '103',
  ]);
  expect(catalogueChoices(champions, c, { ...opts, query: 'cam' }).map((c) => c.id)).toEqual(['164']);
  expect(catalogueChoices(champions, c, { ...opts, sort: 'alphabetical' }).map((c) => c.id)).toEqual([
    '164',
    '58',
  ]);
  expect(catalogueChoices(champions, undefined, opts)).toHaveLength(champions.length);
});
it('validates measured role data without inventing missing values or accepting duplicates', () => {
  const c = initialState('p', 'P').roleCatalogue!;
  expect(validateCatalogue(c, championIds)).toBe(c);
  expect(() => validateCatalogue({ ...c, entries: [c.entries[0], c.entries[0]] }, championIds)).toThrow(
    'catalogue',
  );
  expect(() => validateCatalogue({ ...c, entries: [{ ...c.entries[0], games: -1 }] }, championIds)).toThrow(
    'catalogue',
  );
});

it('matches full names across punctuation and accents, grouping explicit off-role matches last', () => {
  for (const name of [
    'K’Santé',
    "Kai'Sa",
    "Cho'Gath",
    'Lee Sin',
    'Dr. Mundo',
    'Nunu & Willump',
    'Bel’Veth',
  ]) {
    const query = normalizeChampion(name);
    expect(
      catalogueChoices(champions, undefined, { role: 'all', sort: 'alphabetical', query, pinned: [] }).map(
        (c) => normalizeChampion(c.name),
      ),
    ).toContain(query);
  }
  const c = initialState('p', 'P').roleCatalogue!;
  c.entries = [
    { championId: '58', role: 'Top', lanePercent: 5, pickPercent: 3.01, games: 98 },
    { championId: '164', role: 'Top', lanePercent: 5, pickPercent: 3.02, games: 97 },
  ];
  const opts = { role: 'Top' as const, sort: 'popularity' as const, query: 'e', pinned: [] };
  const list = catalogueChoices(champions, c, opts);
  expect(list.slice(0, 2).map((c) => c.id)).toEqual(['164', '58']);
  expect(list.slice(2).every((c) => c.outside)).toBe(true);
  expect(list.length).toBeGreaterThan(2);
  expect([undefined, 0, 0.01, 0.08, 3.02].map(pickRateLabel)).toEqual(['—', '0.0%', '<0.1%', '0.1%', '3.0%']);
});
it('only estimates a global rate with ten comparable appearances per game', () => {
  const c = initialState('p', 'P').roleCatalogue!;
  c.fictional = false;
  Object.assign(c.context, { unit: 'percentage_points', minGames: 0, minPickPercent: 0, minLanePercent: 0 });
  const sample = champions.slice(0, 20);
  c.entries = ROLES.flatMap((role) =>
    sample.map(({ id }, i) => ({
      championId: id,
      role,
      games: i === 0 ? 15 : i === 1 ? 5 : 10,
      pickPercent: i === 0 ? 15 : i === 1 ? 5 : 10,
      lanePercent: 20,
    })),
  );
  const run = () => catalogueChoices(sample, c, { role: 'all', sort: 'popularity', query: '', pinned: [] });
  expect(run()[0].popularity).toBe(75);
  expect(run().reduce((s, x) => s + x.popularity!, 0)).toBe(1000);
  c.context.minGames = 1;
  expect(run()[0]).toMatchObject({ games: 75, popularity: undefined });
  c.context.minGames = 0;
  c.entries[0].games += 30;
  expect(run()[0].popularity).toBeUndefined();
  c.entries[0].games -= 30;
  c.entries.pop();
  expect(run().every((x) => x.popularity === undefined)).toBe(true);
});
