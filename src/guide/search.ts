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

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}
// Highest weight first. A query may span fields, but every term must match.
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
            f.includes(word) ? (6 - i) * ((' ' + f + ' ').includes(' ' + word + ' ') ? 2 : 1) : 0,
          ),
        );
        if (!best) return { item, score: 0 };
        score += best;
      }
      if (fields[0].startsWith(q)) score += 8;
      score += Math.max(...fields.map((f, i) => (f.includes(q) ? (6 - i) * 5 : 0)));
      return { item, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.item);
}
