import { expect, test } from 'vitest';
import { articles, current, lookup, search } from '../src/guide/search';
import { illustrations } from '../src/guide/model';
import { existsSync } from 'node:fs';

test('guide has unique permalinks, reachable related questions and local media', () => {
  expect(lookup.size).toBe(articles.length);
  for (const item of articles) {
    expect(current(item.id)).toBe(item);
    expect(item.id).toMatch(/^[a-z]+$/);
    for (const id of item.related) {
      expect(lookup.has(id)).toBe(true);
      expect(id).not.toBe(item.id);
    }
    expect(JSON.stringify(item)).not.toMatch(/[·;]/);
  }
  for (const name of Object.keys(illustrations)) {
    expect(articles.some((a) => a.image === name)).toBe(true);
    expect(existsSync('public/guide/' + name + '.webp')).toBe(true);
  }
  expect(current('import').id).toBe('screenshot');
  expect(current('invalid').id).toBe('pick');
});
test('guide search prioritizes common questions, including synonyms and text inside explanations', () => {
  for (const [q, id] of Object.entries({
    pick: 'pick',
    'champion pool': 'pool',
    swap: 'moves',
    undo: 'undo',
    screenshot: 'screenshot',
    invite: 'room',
    reset: 'reset',
    ban: 'modes',
    'MoNtE-Carlo': 'simulation',
    'win rate': 'data',
    'worst 10%': 'worst',
    'K’Sante': 'pick',
    clipboard: 'screenshot',
    'proportional weights': 'simulation',
    'scores & stats': 'scores',
  })) {
    expect(
      search(q)
        .slice(0, 3)
        .map((a) => a.id),
      q,
    ).toContain(id);
  }
  expect(search('zzz')).toEqual([]);
  expect(search(' ')).toEqual([]);
});
