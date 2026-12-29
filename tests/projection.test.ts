import { it, expect } from 'vitest';
import { AnalysisCorpus } from '../src/analysis/model';
import { initialState } from '../src/data/provider';
import { scoreForTeam } from '../src/domain/candidates';
import { teamAdvantage } from '../src/domain/teamScore';
import { ROLES } from '../src/domain/types';
import { compile, project } from '../src/projection/engine';
import { checkedMoments } from '../src/projection/moments';
import { contributionLabels, scoreLabel } from '../src/components/roomScore';
import {
  suggestionLabel,
  displayOrder,
  alternatives,
  roomLineup,
  revision,
  roomJob,
  type Lineup,
} from '../src/projection/room';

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
  for (let t = 0; t < 10; t++) expect(result.bySlot[220 + t]).toBeCloseTo(t === 2 ? 0 : 0.01, 12);
  expect(result.incidentMean[1]).toBeNaN();
});
it('reserves places for personal picks before ordering the row', () => {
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

it('selects by collective fit or frequency independently of the display scores', () => {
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
  // The first choice wins both criteria, even though it appears only once.
  expect(s.frequent[0]).toBe(ids[0]);
  expect(suggestionLabel(s, ids[0], true)).toBe('Best pick');
  expect(suggestionLabel(s, ids[1], true)).toBe('2nd most likely pick');
  table.general[1] = 3;
  set(3, 0.2);
  const mixed = slot();
  expect(suggestionLabel(mixed, ids[1], true)).toBe('Most likely pick');
  expect(suggestionLabel(mixed, ids[3], true)).toBe('Balanced pick');
  expect(suggestionLabel(mixed, ids[0], true)).toBe('Best pick');
  set(3, 0);
  table.general[1] = 1;
  set(1, -0.4999);
  expect(slot().values[ids[1]].fit).toBeUndefined();
  table.catalogue[2] = 0;
  expect(slot().values[ids[0]].fit).toBeUndefined();
});

it('sorts the mixed row from the role outward, never evicting a pool pick', () => {
  const slot = run(blank()).slots[0];
  const expected = ['150', '58', '114', '799', '54'];
  for (const [i, id] of expected.entries())
    slot.values[id] = { ...slot.values[slot.hybrid[0]], individual: [1.01, 0.45, 0.29, 0.05, -0.85][i] };
  slot.hybrid = ['114', '799', '58', '150', '54'];
  const pool = ['54', '799', '799'];
  const ranked = (n: number) => displayOrder(slot, alternatives(slot, pool, undefined, new Set(), n, true));
  expect(ranked(5)).toEqual(expected);
  expect(ranked(2)).toEqual(['799', '54']);
  expect(ranked(3)).toEqual(['114', '799', '54']);
  slot.values['799'].individual = 0.291;
  slot.values['54'].individual = null;
  expect(ranked(5)).toEqual(['150', '58', '799', '114', '54']);
  slot.values['799'].individual = 0.29;
  expect(ranked(5)).toEqual(expected);
  expect(displayOrder(slot, alternatives(slot, pool, '58', new Set(['54', '799', '58']), 2, true))).toEqual([
    '150',
    '114',
    '54',
    '799',
  ]);
});

it.each([0, 3, 6, 9])(
  'reconstructs both teams with %i revealed partners and ten explicit pools',
  (count) => {
    const fixed = full().fixed;
    for (const target of [0, 5]) {
      const x: Lineup = {
        pools: fixed.map((id) => [id]),
        fixed: fixed.map((id, i) => (i !== target && (i < target ? i : i - 1) < count ? id : null)),
        bans: [],
      };
      const projection = run(x),
        estimate = projection.slots[target].values[fixed[target]];
      const cells = projection.interactions.subarray(estimate.offset, estimate.offset + 10);
      let known = 0,
        open = 0;
      for (const [i, v] of cells.entries()) {
        const a = target * table.C + table.ids.indexOf(fixed[target]),
          b = i * table.C + table.ids.indexOf(fixed[i]);
        expect(v).toBeCloseTo(table.K[a * table.E + b] * (target === 0 ? 22.5 : -22.5), 11);
        if (x.fixed[i]) known += v;
        else open += v;
      }
      expect((known + open) / 9).toBeCloseTo(estimate.individual!, 11);
      const labels = contributionLabels(estimate.individual!, known / 9, open / 9);
      expect(Number(labels[0]) + Number(labels[1])).toBeCloseTo(Number(scoreLabel(estimate.individual)), 12);
      if (count === 9) expect(labels[1]).toBe('+0.00');
      if (count === 0) expect(labels[0]).toBe('+0.00');
    }
  },
);

it('reproduces the Ambessa reference and reconciles opposite signs without negative zero', () => {
  const fixed = full().fixed;
  const K = new Float64Array(table.K.length);
  const raw = [0, -1.15, 1, -0.25, 0.29, 0.63, -0.36, 0.18, 0.04, 0.07];
  const a = table.ids.indexOf(fixed[0]);
  raw.forEach((v, i) => {
    const b = i * table.C + table.ids.indexOf(fixed[i]);
    K[a * table.E + b] = K[b * table.E + a] = v / 22.5;
  });
  const p = project(
    { ...table, K },
    { fixed: fixed.map((id, i) => (i > 0 && i < 7 ? id : null)), pools: fixed.map((id) => [id]), bans: [] },
  ).projection!;
  const { offset, individual } = p.slots[0].values[fixed[0]];
  const sum = (start: number, end: number) =>
    p.interactions.subarray(offset + start, offset + end).reduce((v, y) => v + y, 0);
  expect(sum(1, 7)).toBeCloseTo(0.16, 12);
  for (let i = 7; i < 10; i++) expect(sum(i, i + 1)).toBeCloseTo(raw[i], 12);
  expect(scoreLabel(individual)).toBe('+0.05');
  expect(contributionLabels(individual!, sum(1, 7) / 9, sum(7, 10) / 9)).toEqual(['+0.02', '+0.03']);
  expect(contributionLabels(0.015, 0.011, 0.004)).toEqual(['+0.01', '+0.01']);
  expect(contributionLabels(-0.002, -0.004, 0.002)).toEqual(['+0.00', '+0.00']);
  expect(contributionLabels(-0.018, -0.055, 0.037)).toEqual(['-0.06', '+0.04']);
});

it('uses full probability ranks before pool reservations, capacity and Individual score sorting', () => {
  const slot = run(blank()).slots[0];
  slot.frequent = slot.hybrid = Array.from({ length: 21 }, (_, i) => String(i + 1));
  const base = Object.values(slot.values)[0];
  for (const id of slot.frequent) {
    slot.values[id] = {
      ...base,
      individual: id === '3' ? 0.1004 : 0.1001,
      reason: id === '1' ? 'best' : 'frequency',
    };
  }
  for (const prioritize of [true, false]) {
    const choices = alternatives(slot, ['2'], undefined, new Set(), 3, prioritize);
    expect(choices.own).toEqual(['2']);
    expect(displayOrder(slot, choices)).toEqual(['3', '1', '2']);
    expect(suggestionLabel(slot, '1', prioritize)).toBe(prioritize ? 'Best pick' : 'Most likely pick');
    for (const ordinal of ['2nd', '3rd', '4th', '11th', '12th', '13th', '21st']) {
      expect(suggestionLabel(slot, String(parseInt(ordinal)), prioritize)).toBe(ordinal + ' most likely pick');
    }
    expect(suggestionLabel(slot, 'missing', prioritize)).toBeUndefined();
  }
});
