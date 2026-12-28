import { it, expect } from 'vitest';
import { AnalysisCorpus } from '../src/analysis/model';
import { initialState } from '../src/data/provider';
import { scoreForTeam } from '../src/domain/candidates';
import { teamAdvantage } from '../src/domain/teamScore';
import { ROLES } from '../src/domain/types';
import { compile, project } from '../src/projection/engine';
import { checkedMoments } from '../src/projection/moments';
import { alternatives, roomLineup, revision, roomJob, type Lineup } from '../src/projection/room';

const s = initialState('me', 'Nico', 'tournament');
s.phase = 'live';
const entries = s.roleCatalogue!.entries.map((e) => ({ ...e, games: 5000 + Number(e.championId) }));
const ids = entries.map((e) => e.championId);
const data = new AnalysisCorpus(ids, {
  metadata: s.dataset,
  catalogue: { ...s.roleCatalogue!, entries },
  model: s.shrinkage!,
});
for (const id of ids)
  for (const role of ROLES) {
    const key = id + ':' + role;
    data.apply(
      data.pack(
        key,
        s.dataset.pairs.filter((p) => p.candidateRole === role && p.candidateChampionId === id),
      ),
    );
  }
const table = compile(data);
const blank = () => roomLineup(s);
const full = () => ({
  ...blank(),
  fixed: Array.from({ length: 10 }, (_, r) => ids[(r % 5) * 3 + Number(r >= 5)]),
});
function stateFor(fixed: (string | null)[]) {
  const picks = (offset: number) =>
    ROLES.flatMap((role, i) => (fixed[offset + i] ? [{ role, championId: fixed[offset + i]! }] : []));
  return { ...s, picks: { ally: picks(0), enemy: picks(5) } };
}
function historical(fixed: (string | null)[]) {
  return teamAdvantage(stateFor(fixed)).value!;
}
function individual(fixed: (string | null)[], r: number) {
  return scoreForTeam(fixed[r]!, ROLES[r % 5], r < 5 ? 'ally' : 'enemy', stateFor(fixed)).value!;
}
const run = (x: Lineup) => project(table, x).projection!;
it('matches the Room even with missing directions, banned choices and overlapping pools', () => {
  const x: Lineup = full();
  expect(run(blank()).mean).toBeCloseTo(0, 12);
  expect(run(x).mean).toBeCloseTo(historical(x.fixed), 12);
  x.fixed.fill(null, 0, 3);
  x.pools[0] = [ids[0], ids[2], ids[5]];
  x.pools[1] = [ids[3], ids[5]];
  x.pools[2] = [ids[6], ids[8], ids[2]];
  x.bans = [ids[8]];
  const p = run(x),
    scores: number[] = [];
  for (const a of x.pools[0])
    for (const b of x.pools[1])
      for (const c of x.pools[2]) {
        const fixed = [a, b, c, ...x.fixed.slice(3)];
        if (new Set(fixed).size === 10 && !fixed.some((id) => x.bans.includes(id!)))
          scores.push(historical(fixed));
      }
  expect(p.mean).toBeCloseTo(scores.reduce((a, b) => a + b, 0) / scores.length, 12);
  expect(p.known).toBeCloseTo(historical(x.fixed), 12);
  for (const [r, slot] of p.slots.entries()) {
    const options = Object.values(slot.values);
    expect(options.reduce((a, b) => a + b.probability, 0)).toBeCloseTo(1, 12);
    expect(options.reduce((a, b) => a + b.probability * (b.impact ?? 0), 0)).toBeCloseTo(0, 12);
    const alternative = Object.keys(slot.values).find(
      (id) => slot.values[id].after !== null && id !== x.fixed[r],
    )!;
    const y = structuredClone(x);
    y.fixed[r] = alternative;
    const next = run(y);
    expect(next.mean).toBeCloseTo(slot.values[alternative].after!, 12);
    expect(next.slots[r].reference).toBeCloseTo(slot.reference!, 12);
    const old = x.fixed[r] ? slot.values[x.fixed[r]!].impact! : 0;
    expect(next.mean - p.mean).toBeCloseTo((r < 5 ? 1 : -1) * (slot.values[alternative].impact! - old), 12);
  }
  const flip = <T>(a: T[]) => [...a.slice(5), ...a.slice(0, 5)];
  expect(run({ ...x, fixed: flip(x.fixed), pools: flip(x.pools) }).mean).toBeCloseTo(-p.mean, 12);
});
it('handles off-pool picks, impossible references, singleton, dead ends and conflicts separately', () => {
  const x: Lineup = full();
  x.pools[0] = [ids[1]];
  expect(run(x).slots[0].reference).toBeNull();
  expect(run(x).slots[0].values[ids[2]].after).not.toBeNull();
  x.fixed[0] = null;
  expect(project(table, x).reason).toBeTruthy();
  x.pools[0] = [ids[0]];
  const p = run(x);
  expect(p.slots[0].values[ids[0]].impact).toBeCloseTo(0, 12);
  expect(p.slots[5].values[ids[0]].after).toBeNull();
  x.bans = [ids[0]];
  expect(project(table, x).reason).toBeTruthy();
});
it('rescues a legal assignment even with partition below 1e-12', () => {
  const w = new Float64Array(100),
    K = new Float64Array(10000).fill(0.01);
  for (let r = 0; r < 10; r++) w[r * 11] = 1;
  w[0] = 1e-14;
  w[1] = 1 - w[0];
  const result = checkedMoments(w, [0, 1, 11, 22, 33, 44, 55, 66, 77, 88, 99], K, 10)!;
  expect(result.Z / 1e-14).toBeCloseTo(1, 12);
  expect(result.mu).toBeCloseTo(0.45, 12);
  expect(result.forced[22]).toBeCloseTo(0.45, 12);
  expect(result.forced[1]).toBeNaN();
  expect(result.incidentMean[22]).toBeCloseTo(0.09, 12);
  expect(result.incidentMean[1]).toBeNaN();
});
it('reserves places for personal picks and sorts within each displayed group', () => {
  const slot = run(blank()).slots[0];
  const [a, b, c] = slot.hybrid;
  expect(alternatives(slot, [a], undefined, new Set(), 1, true).suggested).toEqual([]);
  expect(alternatives(slot, [a], undefined, new Set(), 2, true).suggested).toEqual([b]);
  expect(alternatives(slot, [], a, new Set([a]), 1, true).suggested).toEqual([b]);
  expect(alternatives(slot, [], undefined, new Set(), 1, false).suggested).toEqual(slot.frequent.slice(0, 1));
  expect(alternatives(slot, [b, c], undefined, new Set([c]), 6, true)).toEqual({
    own: [b],
    suggested: [a],
    blocked: [c],
  });
});
it('uses live Ranked pools only and versions the actual assignments, mode, model and choices', () => {
  const room = structuredClone(s);
  room.dataset.snapshotId = 'a'.repeat(64);
  room.draftMode = 'ranked';
  room.rolePools = { enemy: { Top: ['58'] } };
  const key = () => revision(room, roomJob(room)!);
  const first = key();
  expect(roomLineup(room).pools[5]).toEqual([]);
  room.rankedEnemyPools = { Top: ['122'] };
  expect(roomLineup(room).pools[5]).toEqual(['122']);
  expect(key()).not.toEqual(first);
  room.rankedEnemyPools = {};
  room.side = 'red';
  expect(run(roomLineup(room)).mean).toBeCloseTo(run(blank()).mean, 12);
  room.side = 'blue';
  expect(key()).toEqual(first);
  room.openDraft = true;
  expect(roomLineup(room).pools[5]).toEqual(['58']);
});

it('keeps the same baseline for Renekton, Ornn and a forced outsider, with allied deltas for both sides', () => {
  const champions = ['58', '516', '150', '517', ...Array.from({ length: 10 }, (_, i) => String(1000 + i))];
  const C = champions.length,
    E = C * 10;
  const fixture = {
    ids: champions,
    finalScore(a: number, partners: number[]): number {
      return partners.reduce((v, b) => v + fixture.K[a * E + b], 0) * (a < 5 * C ? 2.5 : -2.5);
    },
    C,
    E,
    K: new Float64Array(E * E),
    covered: new Uint8Array(E * E).fill(2),
    general: new Float64Array(E).fill(1),
    catalogue: new Uint8Array(E).fill(1),
  };
  const x: Lineup = { fixed: champions.slice(4), pools: Array.from({ length: 10 }, () => []), bans: [] };
  const anchor = C + 5;
  function pair(a: number, value: number) {
    fixture.K[a * E + anchor] = fixture.K[anchor * E + a] = value;
  }
  pair(0, 0.3);
  pair(1, 0.1);
  pair(2, 0.36);
  x.fixed[0] = null;
  x.pools[0] = ['58', '516'];
  for (const id of [null, '58', '150']) {
    x.fixed[0] = id;
    const p = project(fixture, x).projection!,
      slot = p.slots[0];
    expect(slot.reference).toBeCloseTo(0.2, 12);
    expect(slot.values['58'].impact).toBeCloseTo(0.1, 12);
    expect(slot.values['516'].impact).toBeCloseTo(-0.1, 12);
    expect(slot.values['150'].impact).toBeCloseTo(0.16, 12);
    if (id === '58') expect(slot.values['516'].after! - p.mean).toBeCloseTo(-0.2, 12);
  }
  x.fixed[0] = '516';
  x.fixed[5] = null;
  x.pools[5] = ['517', '1005'];
  pair(5 * C + 3, -0.15);
  pair(5 * C + 9, 0.15);
  const result = project(fixture, x).projection!,
    enemy = result.slots[5].values['517'];
  expect(result.mean).toBeCloseTo(0.1, 12);
  expect(enemy.after).toBeCloseTo(-0.05, 12);
  expect(enemy.impact).toBeCloseTo(0.15, 12);
});

it('matches all historical scores with nine partners and marginalises over weighted open roles', () => {
  const x: Lineup = full();
  function compare(a: Lineup) {
    const p = run(a);
    let sum = 0;
    for (const [r, slot] of p.slots.entries()) {
      const id = a.fixed[r];
      const value = id
        ? slot.values[id].individual!
        : Object.values(slot.values).reduce((s, e) => s + e.probability * (e.individual ?? 0), 0);
      sum += (r < 5 ? 1 : -1) * value;
    }
    expect(sum / 5).toBeCloseTo(p.mean, 12);
    return p;
  }
  const complete = compare(x);
  for (const [r, id] of x.fixed.entries()) {
    const expected = individual(x.fixed, r);
    expect(complete.slots[r].values[id!].individual).toBe(expected);
    const opened = structuredClone(x);
    opened.fixed[r] = null;
    expect(compare(opened).slots[r].values[id!].individual).toBe(expected);
  }
  compare(blank());
  x.fixed.fill(null, 0, 3);
  x.fixed[7] = null;
  x.pools[1] = [ids[3], ids[0], ids[5]];
  x.pools[0] = [ids[3], ids[2]];
  x.bans = [ids[6]];
  compare(x);
});

it('enumerates conditional scores with collisions, bans, a forced outsider and a singleton', () => {
  const x: Lineup = full();
  x.fixed.fill(null, 0, 3);
  x.pools[0] = [ids[0], ids[2]];
  x.pools[1] = [ids[3], ids[2], ids[5]];
  x.pools[2] = [ids[5], ids[6], ids[8]];
  x.bans = [ids[8]];
  const p = run(x);
  const flip = <T>(a: T[]) => [...a.slice(5), ...a.slice(0, 5)];
  const mirrored = run({ ...x, pools: flip(x.pools), fixed: flip(x.fixed) });
  for (const a of [...x.pools[0], ids[3]]) {
    const vals: number[] = [];
    for (const b of x.pools[1])
      for (const c of x.pools[2]) {
        const fixed = [a, b, c, ...x.fixed.slice(3)];
        if (new Set(fixed).size !== 10 || x.bans.includes(c)) continue;
        vals.push(individual(fixed, 0));
      }
    const expected = vals.reduce((v, s) => v + s, 0) / vals.length;
    expect(p.slots[0].values[a].individual).toBeCloseTo(expected, 12);
    expect(mirrored.slots[5].values[a].individual).toBeCloseTo(expected, 12);
    const y = structuredClone(x);
    y.pools[0] = [a];
    expect(run(y).slots[0].values[a].individual).toBeCloseTo(expected, 12);
    y.fixed[0] = a;
    y.pools[0] = [ids[1]];
    const slot = run(y).slots[0];
    expect(slot.reference).toBeNull();
    expect(slot.values[a].individual).toBeCloseTo(expected, 12);
    expect(slot.values[ids[1]].individual).toBeNull();
  }
});

it('selects by collective fit or frequency, then sorts each group by unrounded individual scores', () => {
  const slot = run(blank()).slots[0];
  const [a, b, c] = slot.hybrid;
  slot.values[a].individual = 0.301;
  slot.values[b].individual = 0.304;
  slot.values[c].individual = 0.9;
  expect(alternatives(slot, [], undefined, new Set(), 2, true).suggested).toEqual([b, a]);
  expect(alternatives(slot, [a, b], undefined, new Set(), 3, true).own).toEqual([b, a]);
  expect(alternatives(slot, [], undefined, new Set(), 2, false).suggested.sort()).toEqual(
    slot.frequent.slice(0, 2).sort(),
  );
});

it('marks the two tails of the eligible individual scores even with an impossible reopened pool', () => {
  const C = 29,
    E = C * 10;
  const ids = Array.from({ length: C }, (_, i) => String(i + 1));
  const K = new Float64Array(E * E);
  const pool = Array.from({ length: 10 }, () => [] as string[]);
  const fixed = [ids[0], ...ids.slice(20)];
  const anchor = C + 20;
  const table = {
    C,
    E,
    ids,
    K,
    general: new Float64Array(E).fill(1),
    catalogue: new Uint8Array(E).fill(1),
    covered: new Uint8Array(E * E).fill(2),
    finalScore(a: number, partners: number[]) {
      return partners.reduce((v, b) => v + K[a * E + b], 0) * (a < 5 * C ? 2.5 : -2.5);
    },
  };
  function set(index: number, individual: number) {
    K[index * E + anchor] = K[anchor * E + index] = individual / 2.5;
  }
  set(0, 0.5);
  set(1, -0.5);
  pool[0] = [ids[20]];
  const slot = () => project(table, { fixed, pools: pool, bans: [] }).projection!.slots[0];
  const s = slot();
  expect(s.reference).toBeNull();
  expect(s.values[ids[0]].fit?.kind).toBe('positive');
  expect(s.values[ids[1]].fit?.kind).toBe('negative');
  expect(s.values[ids[2]].individual).toBe(0);
  expect(s.values[ids[2]].fit).toBeUndefined();
  set(1, -0.4999);
  expect(slot().values[ids[1]].fit).toBeUndefined();
  table.catalogue[2] = 0;
  expect(slot().values[ids[0]].fit).toBeUndefined();
});
