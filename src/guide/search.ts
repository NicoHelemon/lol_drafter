import { videos } from './videos';
import { live } from './live';
import { analysis } from './analysis';
import { library } from './library';
import { stats } from './stats';
import { categories, type Category } from './model';

export const groups = { draft: live, analyze: analysis, lib: library, trend: stats };
export const chapters = Object.keys(groups) as Category[];
export const articles = chapters.flatMap((category) =>
  groups[category].map((item) => ({ ...item, category })),
);
export const lookup = new Map(articles.map((item) => [item.id, item]));
// Keep the original public chapter links working.
const legacy: Record<string, string> = {
  start: 'room',
  prepare: 'pool',
  draft: 'pick',
  import: 'screenshot',
};
export function current(id: string) {
  return lookup.get(id) ?? lookup.get(legacy[id]) ?? articles[0];
}

const stop = new Set('a an the i my our how do does is are can to in for of we you at from'.split(' '));
const singular = new Map(
  'ban champion pick player role pool friend team draft room candidate composition score swap matchup library profile result'
    .split(' ')
    .map((word) => [word === 'library' ? 'libraries' : word + 's', word]),
);
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .split(/[^a-z0-9+]+/)
    .filter((word) => word && !stop.has(word))
    .map((word) => singular.get(word) ?? word)
    .join(' ');
}
// Keep field boundaries for phrase matches. Prefer names and titles over matches in long explanations.
const index = articles.map((item) => ({
  item,
  fields: [
    item.name,
    item.title,
    item.keywords,
    categories[item.category],
    item.answer,
    [
      ...(item.steps ?? []),
      ...(item.video ? videos[item.video].steps.map(([, text]) => text) : []),
      ...(item.sections?.flat() ?? []),
      ...(item.details?.flat() ?? []),
      item.note,
    ].join(' '),
  ].map(normalize),
}));
export function search(query: string) {
  const q = normalize(query);
  if (!q) return [];
  const terms = q.split(' ');
  return index
    .map(({ item, fields }) => {
      let score = 0;
      for (const word of terms) {
        const best = Math.max(
          ...fields.map((f, i) =>
            (' ' + f + ' ').includes(' ' + word + ' ') ? 2 * (fields.length - i) : f.includes(word) ? 1 : 0,
          ),
        );
        if (!best) return { item, score: 0 };
        score += best;
      }
      if (fields[0].startsWith(q)) score += 8;
      score += Math.max(
        ...fields.map((f, i) =>
          f === q ? 60 : (' ' + f + ' ').includes(' ' + q + ' ') ? (fields.length - i) * 5 : 0,
        ),
      );
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.item);
}
