import { populationMoments } from './expectation';
import { prepareAnalysis, type AnalysisCorpus, type AnalysisInput } from './model';
import type { Diversity, SearchHooks, Space } from './search';
import type { SimulationResult } from './simulation';
import { UnstableMoments } from '../projection/moments';

type Parts = SimulationResult['contributions'];
const size = 1 << 5,
  full = size - 1;
const zero = () => new Float64Array(size);
const vectors = (n: number) => Array.from({ length: n }, zero);

function add(target: Float64Array, scale: number, source: Float64Array) {
  for (let m = 1; m < size; m++) target[m] += scale * source[m];
}

// One coefficient per subset of enemy roles. A champion contributes 1 + L_c,
// where L_c contains the five single-role weights. Products with a repeated
// role vanish. Multiplying in reverse mask order uses a champion at most once;
// forward substitution divides by the same factor without a matrix inverse.
function partition(data: AnalysisCorpus, s: Space) {
  const C = data.ids.length,
    weights = Array.from({ length: C }, () => new Float64Array(5));
  const { pools, synergies } = s.enemy;
  for (const [r, row] of pools.entries()) {
    const total = row.reduce((n, p) => n + p.weight, 0);
    for (const p of row) weights[p.champion][r] = p.weight / total;
  }
  const ops = weights.map((row) => {
    const steps: { mask: number; prev: number; w: number }[] = [];
    for (let mask = 1; mask < size; mask++)
      for (let r = 0; r < 5; r++)
        if (mask & (1 << r) && row[r]) steps.push({ mask, prev: mask ^ (1 << r), w: row[r] });
    return steps;
  });
  const base = zero();
  base[0] = 1;
  for (const steps of ops)
    for (let k = steps.length - 1; k >= 0; k--) {
      const { mask, prev, w } = steps[k];
      base[mask] += w * base[prev];
    }
  function divide(value: Float64Array, c: number) {
    const steps = ops[c];
    for (let k = 0; k < steps.length; k++) {
      const op = steps[k];
      value[op.mask] -= op.w * value[op.prev];
    }
  }
  // Conditioning on c at r replaces its factor with w_rc x_r.
  const candidates = pools.map((row, r) =>
    row.map(({ champion: c, key }) => {
      const term = zero();
      term[1 << r] = weights[c][r];
      divide(term, c);
      return { key, c, term, masks: Array.from(term.keys()).filter((m) => term[m] !== 0) };
    }),
  );
  let maxEnemy = 0,
    maxCross = 0;
  const enemy = zero(),
    incident = vectors(C),
    pairs = new Map<number, Float64Array>();
  const pairKey = (a: number, b: number) => Math.min(a, b) * C + Math.max(a, b);
  for (const { r, s: t, width, values } of synergies) {
    for (const [i, a] of candidates[r].entries())
      for (const [j, b] of candidates[t].entries()) {
        const value = -values[i * width + j];
        if (a.c === b.c || !value) continue;
        maxEnemy = Math.max(maxEnemy, Math.abs(value));
        const term = zero();
        for (const m of a.masks) for (const n of b.masks) if (!(m & n)) term[m | n] += a.term[m] * b.term[n];
        add(enemy, value, term);
        add(incident[a.c], value, term);
        add(incident[b.c], value, term);
        const key = pairKey(a.c, b.c);
        if (!pairs.has(key)) pairs.set(key, zero());
        add(pairs.get(key)!, value, term);
      }
  }
  const matchups = vectors(s.keys.length),
    against = new Map<number, Float64Array>();
  for (const [i, k] of s.keys.entries())
    for (const row of candidates)
      for (const b of row) {
        if (s.champions[i] === b.c) continue;
        const value = data.interaction(k, b.key, 'vs').value ?? 0;
        if (!value) continue;
        maxCross = Math.max(maxCross, Math.abs(value));
        add(matchups[i], value, b.term);
        const key = i * C + b.c;
        if (!against.has(key)) against.set(key, zero());
        add(against.get(key)!, value, b.term);
      }

  const z = zero(),
    e = zero(),
    x = zero();
  return (index: number, parts: Parts) => {
    z.set(base);
    e.set(enemy);
    x.fill(0);
    for (let r = 0; r < 5; r++) {
      const i = s.teams[5 * index + r],
        c = s.champions[i];
      divide(z, c);
      add(x, 1, matchups[i]);
      add(e, -1, incident[c]);
      for (let t = 0; t < r; t++) {
        const j = s.teams[5 * index + t],
          d = s.champions[j];
        // Restore double-subtracted pairs and remove blocked cross-team terms.
        const both = pairs.get(pairKey(c, d)),
          left = against.get(i * C + d),
          right = against.get(j * C + c);
        if (both) add(e, 1, both);
        if (left) add(x, -1, left);
        if (right) add(x, -1, right);
      }
    }
    const mass = z[full];
    if (!(mass > 1e-7 && mass <= base[full] + 1e-10)) return false;
    let enemies = 0,
      cross = 0;
    for (let m = 1; m < size; m++) {
      if (!(z[m] >= -1e-10 && z[m] <= base[m] + 1e-10)) return false;
      enemies += e[m] * z[full ^ m];
      cross += x[m] * z[full ^ m];
    }
    parts.allies = (s.constants[index] * 2) / 45;
    parts.matchups = ((cross / mass) * 2) / 45;
    parts.enemies = ((enemies / mass) * 2) / 45;
    parts.sum = parts.allies + parts.matchups + parts.enemies;
    // A conditional pair mean cannot exceed the largest absolute interaction.
    return (
      Number.isFinite(parts.sum) &&
      Math.abs(parts.enemies) <= (maxEnemy * 10 * 2) / 45 + 1e-8 &&
      Math.abs(parts.matchups) <= (maxCross * 25 * 2) / 45 + 1e-8
    );
  };
}

// IDs are colon-separated decimal strings in role order. Never compare display values.
export function compareMeans<T>(a: number, b: number, left: T, right: T, id: (v: T) => string) {
  return b - a || id(left).localeCompare(id(right));
}

export const modes: Diversity[] = ['overall', 'balanced', 'high'];
const tiers = [5, 25, 50] as const;
export async function rankSearch(
  data: AnalysisCorpus,
  s: Space,
  order: number[],
  inputFor: (index: number) => AnalysisInput,
  h: SearchHooks,
) {
  const evaluate = partition(data, s);
  const means = new Float64Array(s.count);
  const scratch: Parts = { allies: 0, matchups: 0, enemies: 0, sum: 0 };
  let matrix: Float64Array | undefined;
  const checked = (i: number) => {
    if (evaluate(i, scratch)) return scratch;
    // Matching already proved feasibility. Rebuild from the reduced pools to
    // avoid cancellation, including when all compatible draws are extremely rare.
    const input = inputFor(i),
      prepared = prepareAnalysis(data, input);
    matrix ??= new Float64Array((10 * data.ids.length) ** 2);
    const { mean, contributions } = populationMoments(data, prepared, input.picks, matrix);
    if (!Number.isFinite(mean)) throw new UnstableMoments('Unstable conditional mean');
    return { ...contributions, sum: mean };
  };
  let last = performance.now();
  for (const [k, i] of order.entries()) {
    means[i] = checked(i).sum;
    if ((k % 1024 === 0 || matrix) && performance.now() - last >= 25) {
      h.progress('exploring', k + 1, order.length);
      await h.yield();
      h.check();
      last = performance.now();
    }
  }
  h.progress('exploring', order.length, order.length);
  await h.yield();
  h.check();
  const id = (i: number) =>
    s.ids[s.teams[i * 5]] +
    ':' +
    s.ids[s.teams[i * 5 + 1]] +
    ':' +
    s.ids[s.teams[i * 5 + 2]] +
    ':' +
    s.ids[s.teams[i * 5 + 3]] +
    ':' +
    s.ids[s.teams[i * 5 + 4]];
  order.sort((a, b) => compareMeans(means[a], means[b], a, b, id));
  const lists: Record<Diversity, number[]> = { overall: order.slice(0, 50), balanced: [], high: [] };
  for (const mode of ['balanced', 'high'] as const) {
    const masks: Uint8Array[] = [],
      maximum = mode === 'balanced' ? 3 : 2;
    outer: for (const [k, i] of order.entries()) {
      if (k % 16384 === 0) {
        await h.yield();
        h.check();
      }
      const start = i * 5;
      for (const mask of masks) {
        let shared = 0;
        for (let t = 0; t < 5; t++) shared += mask[s.champions[s.teams[start + t]]];
        if (shared > maximum) continue outer;
      }
      lists[mode].push(i);
      if (lists[mode].length === 50) break;
      const mask = new Uint8Array(data.ids.length);
      for (let t = 0; t < 5; t++) mask[s.champions[s.teams[start + t]]] = 1;
      masks.push(mask);
    }
  }
  // Only materialise decompositions for the distinct finalists. Insertion
  // order makes every complete tier a prefix of the single evaluation pass.
  const parts = new Map<number, Parts>(),
    ends = new Set<number>();
  for (const limit of tiers) {
    for (const mode of modes)
      for (const i of lists[mode].slice(0, limit)) {
        if (!parts.has(i)) parts.set(i, { ...checked(i) });
      }
    ends.add(parts.size);
  }
  return {
    parts,
    ends,
    lists: { overall: lists.overall.map(id), balanced: lists.balanced.map(id), high: lists.high.map(id) },
  };
}
