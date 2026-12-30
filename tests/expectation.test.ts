import { expect, it, vi, afterEach } from 'vitest';
import { enemyDiagnostics } from '../src/analysis/enemies';
import { createAnalysisFinalizer, populationMoments } from '../src/analysis/expectation';
import { AnalysisCorpus, prepareAnalysis, NoLegalTeamsError } from '../src/analysis/model';
import { ExactAnalysis } from '../src/analysis/exact';
import { Simulation } from '../src/analysis/simulation';
import { formatGain } from '../src/analysis/presentation';
import * as moments from '../src/projection/moments';
import { ROLES } from '../src/domain/types';
import { analysisFixture } from './fixtures/analysis-state';

const tick = async () => {};
afterEach(() => {
  vi.restoreAllMocks();
});
function fixture(blank = false) {
  const f = analysisFixture(blank ? 'b'.repeat(64) : undefined);
  const ids = [...new Set(f.keys.map((k) => k.split(':')[0]))];
  const data = new AnalysisCorpus(ids, f);
  for (const k of f.keys) data.apply(data.pack(k, blank ? [] : f.raw(k)));
  const picks = ROLES.map((role, i) => ({ role, championId: f.allies[i].split(':')[0] }));
  const p = prepareAnalysis(data, { picks, bans: [], seed: 42 });
  function run(seed: number, n?: number) {
    const engine = n ? new Simulation(p, seed, n) : new ExactAnalysis(p, seed);
    while (!engine.done) engine.step();
    return engine.finish();
  }
  return { data, picks, p, run };
}

it('matches full weighted enumeration even for legal picks missing from the sample', async () => {
  const { data, picks, p, run } = fixture(),
    finish = createAnalysisFinalizer();
  const exact = await finish(data, p, picks, run(42), tick);
  expect(exact.result.method).toBe('exact');
  expect(exact.enemies.bans.suggestions.length).toBeGreaterThan(0);
  const slots = populationMoments(data, p, picks, new Float64Array((10 * data.ids.length) ** 2)).slots;
  for (const [i, pick] of picks.entries())
    expect(slots[i].values[pick.championId].probability).toBeCloseTo(1, 12);
  for (const seed of [42, 20261216]) {
    const sample = run(seed, 1);
    const { result, enemies } = await finish(data, p, picks, sample, tick);
    expect(result).toMatchObject({ method: 'monte-carlo', meanMethod: 'exact', N: 1 });
    expect(result.mean).toBeCloseTo(exact.result.mean, 12);
    expect(result.contributions.sum).toBeCloseTo(result.mean, 12);
    expect(result.histogram).toBe(sample.histogram);
    expect(result.scores).toBe(sample.scores);
    expect(enemies.threats.some((x) => x.status === 'ranked' && !x.count)).toBe(true);
    for (const [i, t] of enemies.threats.entries()) {
      const r = exact.enemies.threats[i];
      expect(t.status).toEqual(r.status);
      expect(t.appearance).toBeCloseTo(r.appearance, 12);
      expect(t.impact).toBeCloseTo(r.impact!, 12);
      if (t.status === 'ranked') expect(t).toMatchObject({ presence: null, lift: null });
    }
    expect(enemies.bans.suggestions.map((x) => x.championId)).toEqual(
      exact.enemies.bans.suggestions.map((x) => x.championId),
    );
    for (const [i, b] of enemies.bans.suggestions.entries())
      for (const k of ['after', 'score', 'enemyGain', 'globalGain'] as const)
        expect(b[k]).toBeCloseTo(exact.enemies.bans.suggestions[i][k], 12);
  }
});

it('keeps sample Lift and the original distribution, and replaces all active edges after a snapshot change', async () => {
  const { data, picks, p, run } = fixture(),
    finish = createAnalysisFinalizer(),
    sample = run(42, 4000);
  const before = await enemyDiagnostics(sample, p, tick);
  const { result, enemies } = await finish(data, p, picks, sample, tick);
  expect(result.mean).not.toBe(sample.mean);
  expect(result).toEqual({
    ...sample,
    meanMethod: 'exact',
    mean: result.mean,
    contributions: result.contributions,
  });
  expect(enemies.worst).toEqual(before.worst);
  const t = enemies.threats.find((x) => x.role === 'Top' && x.championId === '122')!;
  expect(t.appearance).toBeCloseTo(0.6, 12);
  expect(t.lift).toBeCloseTo(t.presence! / (t.count / sample.N), 12);
  const next = fixture(true);
  const changed = await finish(next.data, next.p, next.picks, next.run(42, 1), tick);
  expect(changed.result.mean).toBe(0);
  expect(changed.enemies.bans.suggestions).toEqual([]);
});

it('falls back as a whole only on numerical instability and propagates infeasibility and cancellation', async () => {
  const { data, picks, p, run } = fixture(),
    finish = createAnalysisFinalizer(),
    sample = run(42, 150);
  const check = vi.spyOn(moments, 'checkedMoments');
  check.mockImplementationOnce(() => {
    throw new moments.UnstableMoments('unstable');
  });
  expect(await finish(data, p, picks, sample, tick)).toEqual({
    result: { ...sample, meanMethod: 'monte-carlo' },
    enemies: await enemyDiagnostics(sample, p, tick),
  });
  check.mockReturnValueOnce(null);
  await expect(finish(data, p, picks, sample, tick)).rejects.toThrow(NoLegalTeamsError);
  let ticks = 0;
  await expect(
    finish(data, p, picks, sample, async () => {
      if (++ticks === 2) throw new Error('cancelled');
    }),
  ).rejects.toThrow('cancelled');
});

it('distinguishes positive gains below display precision from zero', () => {
  expect(formatGain(0.000001)).toBe('< +0.0001');
  expect(formatGain(0.00009)).toBe('+0.0001');
  expect(formatGain(0)).toBe('+0.0000');
});
