import { expect, it } from 'vitest';
import { initialState } from '../src/data/provider';
import { banValue } from '../src/components/roomScore';
import { shortlist } from '../src/projection/bans';
import { project } from '../src/projection/engine';
import { roomJob, type Lineup } from '../src/projection/room';

const effect = (id: number, score: number) => ({
  championId: String(id),
  ally: 0,
  enemy: 0,
  score,
  after: score,
  globalGain: score,
  enemyGain: score,
});
it('applies the inclusive raw quarter cutoff, numerical tolerance and numeric tie breaker', () => {
  for (const n of [0, 1, 2, 3, 10, 11]) {
    const rows = Array.from({ length: n }, (_, i) => effect(n - i, 1.01e-12));
    expect(shortlist(rows).map((b) => Number(b.championId))).toEqual(
      Array.from({ length: Math.min(n, 10) }, (_, i) => i + 1),
    );
  }
  expect(shortlist([effect(1, 1e-12), effect(2, 0)])).toEqual([]);
  expect(
    shortlist([
      effect(2, 0.25),
      effect(3, 0.25 - 1e-10),
      effect(11, 0.25),
      effect(25, 0.25 + 1e-10),
      effect(5, 1),
    ]).map((b) => b.championId),
  ).toEqual(['5', '25', '2', '11']);
  expect(banValue(0.00049, true)).toBe('< +0.001');
  expect(banValue(0, true)).toBe('0.000');
  expect(banValue(-0.00001)).toBe('0.000');
  expect(banValue(0.00051, true)).toBe('+0.001');
});

// Each nonzero pair involves a fixed jungler, so the expected values
// can also be computed by hand from the legal completions.
function fixture() {
  const C = 16,
    E = 10 * C,
    ids = Array.from({ length: C }, (_, i) => String(i + 1));
  const K = new Float64Array(E * E),
    general = new Float64Array(E).fill(1);
  const data = {
    C,
    E,
    ids,
    K,
    general,
    covered: new Uint8Array(E * E).fill(2),
    catalogue: new Uint8Array(E).fill(1),
    finalScore: (a: number, partners: number[]) =>
      partners.reduce((s, b) => s + K[a * E + b], 0) * (a < 5 * C ? 2.5 : -2.5),
  };
  const x: Lineup = { fixed: ids.slice(0, 10), pools: Array.from({ length: 10 }, () => []), bans: [] };
  function open(r: number, ...pool: string[]) {
    x.fixed[r] = null;
    x.pools[r] = pool;
  }
  function value(r: number, id: number, score: number) {
    const a = r * C + id - 1,
      anchor = C + 1;
    K[a * E + anchor] = K[anchor * E + a] = score;
  }
  const run = (replacing?: string) => project(data, x, { replacing }).projection!;
  return { data, x, open, value, run };
}

it('separates enemy-only denial from the global change under joint uniqueness', () => {
  const { open, value, run, x } = fixture();
  open(0, '11', '12');
  open(5, '11', '13');
  value(0, 11, -0.3);
  value(5, 11, -0.6);
  const { mean, suggestions } = run();
  expect(mean).toBeCloseTo(-0.3, 12);
  expect(suggestions).toHaveLength(1);
  const [b] = suggestions;
  expect(b.championId).toBe('11');
  expect(b.ally).toBeCloseTo(1 / 3, 12);
  expect(b.enemy).toBeCloseTo(1 / 3, 12);
  expect(b.score).toBeCloseTo(0.15, 12);
  expect(b.globalGain).toBeCloseTo(0.3, 12);
  expect(run('11').suggestions).toEqual([]);
  open(5, '13');
  expect(b.enemyGain).toBeCloseTo(run().mean - mean, 12);
  open(5, '11', '13');
  x.bans = ['11'];
  expect(b.after).toBeCloseTo(run().mean, 12);
  expect(run().suggestions).toEqual([]);
});

it('aggregates across enemy roles and rejects a harmful global exclusion', () => {
  const { open, value, run, x } = fixture();
  open(5, '11', '12');
  open(6, '11', '13');
  value(5, 11, -0.3);
  value(6, 11, -0.6);
  const [b] = run().suggestions;
  expect(b.enemy).toBeCloseTo(2 / 3, 12);
  expect(b.score).toBeCloseTo(0.3, 12);
  x.bans = ['11'];
  expect(b.after).toBeCloseTo(run().mean, 12);
  x.bans = [];
  open(0, '11', '14');
  value(0, 11, 1.5);
  expect(run().suggestions.map((b) => b.championId)).not.toContain('11');
});

it('discards impossible exclusions before ranking, even with nonempty competing pools', () => {
  const { open, value, run } = fixture();
  open(0, '11', '12');
  open(5, '11', '12');
  open(6, '13', '14');
  value(5, 11, -10);
  value(6, 13, -0.01);
  expect(run().suggestions.map((b) => b.championId)).toEqual(['13']);
  open(6, '13');
  expect(run().suggestions).toEqual([]);
});

it.each([0, 5])(
  'keeps a full manual ban legal but recovers the reference for a replacement (slot %i)',
  (r) => {
    const { open, value, run, x } = fixture();
    open(r, '11');
    open(6, '13', '14');
    value(6, 13, -0.2);
    x.bans = ['11'];
    expect(run()).toBeUndefined();
    x.bans = [];
    expect(run('11').suggestions.map((b) => b.championId)).toEqual(['13']);
  },
);
it('preserves a legal residual mass well below the subtraction precision', () => {
  const { open, value, run, data } = fixture();
  open(5);
  const offset = data.C * 5;
  data.general.fill(0, offset, offset + data.C);
  data.general[offset + 10] = 1;
  data.general[offset + 11] = 1e-17;
  value(5, 11, -0.5);
  const [b] = run().suggestions;
  expect(b.championId).toBe('11');
  expect(b.globalGain).toBeCloseTo(0.5, 12);
});
it('releases only the requested ban, without changing shared state or other bans', () => {
  const s = initialState('me', 'Name', 'tournament');
  s.phase = 'live';
  s.dataset.snapshotId = 'test';
  s.openDraft = true;
  s.bans.ally = ['1', '2', '3', '4', '5'];
  s.bans.enemy[0] = '6';
  expect(roomJob(s)?.banAction).toBeUndefined();
  const job = roomJob(s, '2')!;
  expect(job.banAction).toEqual({ replacing: '2' });
  expect(job.lineup.bans).toEqual(['1', '3', '4', '5', '6']);
  expect(s.bans.ally[1]).toBe('2');
});

it('excludes the released champion before computing the best eligible score', () => {
  const { open, value, run } = fixture();
  open(5, '11', '12');
  open(6, '13', '14');
  value(5, 11, -1);
  value(6, 13, -0.01);
  expect(run().suggestions.map((b) => b.championId)).toEqual(['11']);
  expect(run('11').suggestions.map((b) => b.championId)).toEqual(['13']);
});
it('keeps all three alternatives with only the last allied slot playable', () => {
  const s = initialState('me', 'Name', 'tournament');
  s.phase = 'live';
  s.side = 'blue';
  s.draftStep = 13;
  s.bans.ally = ['1', '2', '3', '4', null];
  s.dataset.snapshotId = 'test';
  expect(roomJob(s)?.banAction).toBeDefined();
  const { open, value, run } = fixture();
  open(5, '11', '12', '13', '14');
  for (const id of [11, 12, 13]) value(5, id, -0.2);
  expect(run().suggestions).toHaveLength(3);
  s.draftStep = 12;
  expect(roomJob(s)?.banAction).toBeUndefined();
});
