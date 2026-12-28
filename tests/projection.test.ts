import { it, expect } from 'vitest';
import { AnalysisCorpus } from '../src/analysis/model';
import { initialState } from '../src/data/provider';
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
function historical(fixed: (string | null)[]) {
  const picks = (offset: number) =>
    ROLES.flatMap((role, i) => (fixed[offset + i] ? [{ role, championId: fixed[offset + i]! }] : []));
  return teamAdvantage({ ...s, picks: { ally: picks(0), enemy: picks(5) } }).value!;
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
