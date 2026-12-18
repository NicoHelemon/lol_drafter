import {expect, it} from 'vitest';
import {describeWeightedScores} from '../src/analysis/exact';
import {summarizeSearchScores} from '../src/analysis/search';

for (const summarize of [describeWeightedScores, summarizeSearchScores]) {
  it(`${summarize.name} keeps the left Q90 after normalization`, () => {
    const raw = Float64Array.of(.01, .06, .83, .10);
    const mass = raw.reduce((a, b) => a + b);
    const result = summarize(Float64Array.of(-1, 0, 1, 2), raw.map(w => w / mass));
    expect(result.q90).toBe(1);
    expect(result.worst10Average).toBeCloseTo(.2, 14);
    expect(result.mean).toBeCloseTo(1.02, 14);
    expect(result.favorable).toBeCloseTo(.93, 14);
  });

  for (const [key, threshold] of [['q10', .1], ['median', .5], ['q90', .9]] as const) {
    it(`${summarize.name} distinguishes both sides of ${key} across weight scales`, () => {
      for (const scale of [1e-12, 1, 1e12]) {
        for (const offset of [-1e-14, 0, 1e-14]) {
          const p = threshold + offset;
          const result = summarize(Float64Array.of(3, -2), Float64Array.of((1-p)*scale, p*scale));
          expect(result[key]).toBe(offset < 0 ? 3 : -2);
          expect(result.worst10Average).toBeCloseTo(-2 + 5 * Math.max(0, .1-p) / .1, 13);
        }
      }
    });
  }

  it(`${summarize.name} handles repeated scores and fractional tail mass`, () => {
    const result = summarize(Float64Array.of(2, -5, -5, 4), Float64Array.of(44, 2, 4, 50));
    expect(result.median).toBe(2);
    expect(result.q10).toBe(2);
    expect(result.worst10Average).toBeCloseTo(-2.2, 14);
  });
}
