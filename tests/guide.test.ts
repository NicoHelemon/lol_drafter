import { videos, timestamp } from '../src/guide/videos';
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
    ban: 'ban',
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

test.each(
  Object.entries({
    'how do I ban a champion': 'ban',
    'how to ban': 'ban',
    'add a champion': 'pool',
    'change my pick': 'undo',
    'remove a champion': 'undo',
    'swap players': 'moves',
    'swap champions': 'moves',
    'import screenshot': 'screenshot',
    'save my pool': 'profile',
    'invite friends': 'room',
    'share a team': 'shared',
    'reset a draft': 'reset',
    'compare a ban': 'compare',
    'find the best team': 'find',
    'win rate': 'data',
    'draft score': 'scores',
    'missing data': 'missing',
    'monte carlo': 'simulation',
    'worst 10%': 'worst',
    'suggested bans': 'bans',
    'draft modes': 'modes',
  }),
)('guide search leads with the right article for %s', (query, id) => {
  expect(search(query)[0]?.id).toBe(id);
});

test('each video has two encodings, a cover and increasing chapter offsets inside the clip', () => {
  expect(
    articles
      .filter((a) => a.video)
      .map((a) => a.video)
      .sort(),
  ).toEqual(Object.keys(videos).sort());
  for (const [id, clip] of Object.entries(videos)) {
    for (const ext of ['webm', 'mp4', 'webp'])
      expect(existsSync('public/guide/' + id + '.' + ext)).toBe(true);
    expect(clip.practice === true).toBe(id === 'portrait');
    expect(clip.steps.length).toBeGreaterThan(0);
    clip.steps.forEach(([at, text], i) => {
      expect(at).toBeGreaterThan(clip.steps[i - 1]?.[0] ?? -1);
      expect(at).toBeLessThan(clip.duration);
      expect(text).not.toMatch(/[·;]/);
    });
  }
  expect(timestamp(73)).toBe('1:13');
});

test('guide explains allied advantage, champion perspective and pick coverage', () => {
  expect(JSON.stringify(articles)).not.toMatch(/draft[ -]index/i);
  expect(current('scores').sections?.[0][1]).toContain('Draft advantage −0.20');
  expect(current('individual').answer).toContain('Individual score');
  expect(current('missing').image).toBe('coverage');
  expect(JSON.stringify(current('swaps'))).toContain('+0.100 → −0.200 (−0.300)');
});
