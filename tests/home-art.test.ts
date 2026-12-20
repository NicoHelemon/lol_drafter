import { expect, it } from 'vitest';
import { dailyArt } from '../src/pages/homeArt';

it('uses three distinct, locally bundled portraits per UTC day and cycles after six days', () => {
  const start = Date.parse('2026-12-21T00:00:00Z');
  const seen = new Set<string>();
  for (let i = 0; i < 6; i++) {
    const time = start + i * 86_400_000;
    const group = dailyArt(time);
    expect(group).toHaveLength(3);
    expect(group).toEqual(dailyArt(time + 86_399_999));
    expect(group).not.toEqual(dailyArt(time - 1));
    for (const art of group) {
      expect(art.src).toMatch(/\.webp$/);
      seen.add(art.name);
    }
  }
  expect(seen.size).toBe(18);
  expect(dailyArt(start + 6 * 86_400_000)).toEqual(dailyArt(start));
  expect(dailyArt(Date.parse('2026-12-20T21:00:00-03:00')).map((a) => a.name)).toEqual([
    'Renekton',
    'Ahri',
    'Jhin',
  ]);
});
