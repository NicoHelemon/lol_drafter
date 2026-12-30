// Port du laboratoire 5B.2. Les 10 bits identifient des postes, les indices des colonnes des champions.
// Les valeurs de K incluent le facteur 2/45 et sont vues du côté allié.
const R = 10,
  N = 1 << R,
  F = N - 1;
const bit = Object.freeze(Array.from({ length: R }, (_, r) => 1 << r));
const sub = Array.from({ length: N }, (_, mask) => {
  const a = [];
  for (let u = mask; u; u = (u - 1) & mask) a.push(u);
  a.push(0);
  return Int32Array.from(a);
});
const lsbIndex = (m: number) => 31 - Math.clz32(m & -m);
const pop = new Int32Array(N);
for (let m = 1; m < N; m++) pop[m] = 1 + pop[m & (m - 1)];

// Les poids positifs définissent la projection. Les requêtes peuvent aussi porter sur
// des arêtes de poids nul. Une ligne fixée n'enlève aucun champion aux autres lignes
// en amont, l'unicité sera imposée au moment de former les produits.
export function moments(w: Float64Array, requetes: number[], K: Float64Array, C: number) {
  const E = R * C,
    acts: number[] = [],
    sup = new Int32Array(C);
  const z = new Float64Array(N),
    G = new Float64Array(N * C),
    H = new Float64Array(N * C);
  const q = new Float64Array(N),
    incident = new Float64Array(N * C);
  z[0] = 1;
  for (let c = 0; c < C; c++) {
    for (let r = 0; r < R; r++)
      if (w[r * C + c] > 0) {
        sup[c] |= bit[r];
        acts.push(r * C + c);
      }
    // Z = produit (1 + L_c), variables de carré nul
    for (let m = F; m; m--) {
      for (let k = m & sup[c]; k; k &= k - 1) {
        z[m] += w[lsbIndex(k) * C + c] * z[m ^ (k & -k)];
      }
    }
  }
  for (let c = 0; c < C; c++) {
    const b = c * N;
    for (let m = 0; m < N; m++) {
      let v = z[m];
      for (let k = m & sup[c]; k; k &= k - 1) v -= w[lsbIndex(k) * C + c] * G[b + (m ^ (k & -k))];
      G[b + m] = v;
    }
    H[b] = 1;
    for (let s = sup[c]; s; s = (s - 1) & sup[c]) {
      // H_c[U] = (-1)^|U| |U|! produit des poids sur U
      let h = 1,
        j = 0;
      for (let k = s; k; k &= k - 1) h *= -++j * w[lsbIndex(k) * C + c];
      H[b + s] = h;
    }
  }
  // Pour chaque champion c on additionne d'abord les termes contenant H_d.
  // La multiplication par H_c est alors mutualisée pour tous ses partenaires.
  const partner = new Float64Array(N * C);
  for (let i = 0; i < acts.length; i++) {
    const a = acts[i],
      c = a % C,
      r = (a / C) | 0;
    for (let j = i + 1; j < acts.length; j++) {
      const b = acts[j],
        d = b % C,
        t = (b / C) | 0;
      if (c === d || r === t) continue;
      const val = K[a * E + b] * w[a] * w[b];
      if (!val) continue;
      const m = bit[r] | bit[t],
        right = sub[sup[d] & ~m],
        left = sub[sup[c] & ~m];
      for (let ii = 0; ii < right.length; ii++) {
        const u = right[ii];
        partner[c * N + (m | u)] += val * H[d * N + u];
      }
      for (let ii = 0; ii < left.length; ii++) {
        const u = left[ii];
        partner[d * N + (m | u)] += val * H[c * N + u];
      }
    }
  }
  // Q est la demi-somme des contributions incidentes. Le numérateur vaut Z Q.
  for (let c = 0; c < C; c++) {
    const g = c * N;
    for (let m = 0; m < N; m++) {
      const f = partner[g + m];
      if (f === 0) continue;
      const l = sub[sup[c] & ~m];
      for (let j = 0; j < l.length; j++) {
        const u = l[j],
          z = f * H[g + u];
        incident[g + (m | u)] += z;
        q[m | u] += z * 0.5;
      }
    }
  }
  let T = 0;
  for (let m = 0; m < N; m++) T += q[m] * z[F ^ m];
  const mass = new Float64Array(E),
    forced = new Float64Array(E).fill(NaN),
    incidentMean = new Float64Array(E).fill(NaN),
    bySlot = new Float64Array(E * R);
  for (let i = 0; i < requetes.length; i++) {
    const a = requetes[i],
      c = a % C,
      r = (a / C) | 0,
      S = F ^ bit[r],
      g = c * N;
    // Score des neuf autres sans le champion c. On retire ses paires de Q.
    const den = (mass[a] = G[g + S]);
    if (den <= 0) continue; // See checkedMoments for legal support and numerical recovery.
    let num = 0;
    for (let u = S; u; u = (u - 1) & S) num += G[g + (S ^ u)] * (q[u] - incident[g + u]);
    // Keep the incident moment separately, without changing the addition
    // order of the collective numerator or subtracting nearly equal totals.
    let local = 0;
    for (let j = 0; j < acts.length; j++) {
      const b = acts[j],
        d = b % C,
        t = (b / C) | 0;
      if (r === t || c === d) continue;
      const mask = S ^ bit[t];
      let x = c,
        y = d;
      if (pop[sup[d] & mask] < pop[sup[c] & mask]) {
        x = d;
        y = c;
      }
      const vlist = sub[sup[x] & mask];
      let pair = 0;
      for (let jj = 0; jj < vlist.length; jj++) {
        const u = vlist[jj];
        pair += H[x * N + u] * G[y * N + (mask ^ u)];
      }
      const term = pair * w[b] * K[a * E + b];
      num += term;
      local += term;
      bySlot[a * R + t] += term;
    }
    forced[a] = num / den;
    incidentMean[a] = local / den;
    for (let t = 0; t < R; t++) bySlot[a * R + t] /= den;
  }
  return { Z: z[F], mu: z[F] > 0 ? T / z[F] : NaN, mass, forced, incidentMean, bySlot };
}

// Recovery without inverse polynomials. Fix one edge a at a time and propagate
// both mass and the sum of interactions incident on a. Each pair is visited
// twice. Descending masks prevent taking the same champion twice.
function direct(w: Float64Array, K: Float64Array, C: number, force?: number) {
  const weights = w.slice();
  if (force !== undefined) {
    const start = force - (force % C);
    weights.fill(0, start, start + C);
    weights[force] = 1;
  }
  const rows = Array.from({ length: C }, (_, c) =>
    bit.flatMap((_, r) => (weights[r * C + c] ? [r * C + c] : [])),
  );
  const z = new Float64Array(N),
    v = new Float64Array(N),
    bySlot = new Float64Array(R);
  let mass = 0,
    sum = 0,
    local = 0;
  for (const group of rows)
    for (const a of group) {
      const mask = F ^ bit[Math.floor(a / C)];
      z.fill(0);
      v.fill(0);
      z[0] = 1;
      for (const partners of rows) {
        if (partners === group || !partners.length) continue;
        for (let m = mask; m; m = (m - 1) & mask)
          for (const b of partners) {
            const slot = bit[Math.floor(b / C)];
            if (!(m & slot)) continue;
            const prev = m ^ slot;
            z[m] += weights[b] * z[prev];
            v[m] += weights[b] * (v[prev] + z[prev] * K[a * w.length + b]);
          }
      }
      if (a < C) mass += weights[a] * z[mask];
      sum += weights[a] * v[mask];
      // Only this traversal counts each pair touching the forced pick once.
      if (a === force) local = v[mask];
      // In the reverse traversal the forced edge is certain. The mass
      // containing partner a gives its share without another DP.
      else if (force !== undefined)
        bySlot[Math.floor(a / C)] += weights[a] * z[mask] * K[a * w.length + force];
    }
  const mu = sum / (2 * mass);
  if (!(mass > 0) || !Number.isFinite(mu)) throw new UnstableMoments('Unstable projection');
  return { mass, mu, incidentMean: local / mass, bySlot: bySlot.map((v) => v / mass) };
}

export class UnstableMoments extends Error {}

// A small coefficient is not proof of infeasibility. Test a distinct-champion
// matching independently. Reopening a row replaces its support, even off pool.
export function checkedMoments(w: Float64Array, queries: number[], K: Float64Array, C: number) {
  const rows = bit.map((_, r) => Array.from({ length: C }, (_, c) => c).filter((c) => w[r * C + c] > 0));
  function legal(force?: number) {
    const owner = new Int16Array(C).fill(-1),
      seen = new Uint8Array(C);
    const skip = force === undefined ? -1 : Math.floor(force / C);
    if (force !== undefined) seen[force % C] = 1;
    function assign(r: number, tag: number): boolean {
      for (const c of rows[r]) {
        if (seen[c] === 1 || seen[c] === tag) continue;
        seen[c] = tag;
        if (owner[c] < 0 || assign(owner[c], tag)) {
          owner[c] = r;
          return true;
        }
      }
      return false;
    }
    return rows.every((_, r) => r === skip || assign(r, r + 2));
  }
  if (!legal()) return null;
  const result = moments(w, queries, K, C);
  const { mass, forced, incidentMean, bySlot } = result;
  // Bound cancellation relative to a row-normalised partition, not to game counts.
  const fragile = 1e-7;
  if (result.Z < fragile || !Number.isFinite(result.mu)) {
    const stable = direct(w, K, C);
    result.Z = stable.mass;
    result.mu = stable.mu;
  }
  function recover(a: number) {
    if (!legal(a)) {
      mass[a] = 0;
      forced[a] = incidentMean[a] = NaN;
      return;
    }
    const stable = direct(w, K, C, a);
    mass[a] = stable.mass;
    forced[a] = stable.mu;
    incidentMean[a] = stable.incidentMean;
    bySlot.set(stable.bySlot, a * R);
  }
  for (const a of queries)
    if (mass[a] < fragile || !Number.isFinite(forced[a]) || !Number.isFinite(incidentMean[a])) recover(a);
  // Every current row must marginalise to the same partition and expectation.
  for (const [r, row] of rows.entries()) {
    const edges = row.map((c) => r * C + c);
    function consistent() {
      let z = 0,
        t = 0;
      for (const a of edges)
        if (mass[a] > 0) {
          z += w[a] * mass[a];
          t += w[a] * mass[a] * forced[a];
        }
      return Math.abs(z / result.Z - 1) < 1e-8 && Math.abs(t / result.Z - result.mu) < 1e-8;
    }
    if (!consistent()) {
      edges.forEach(recover);
      if (!consistent()) throw new UnstableMoments('Inconsistent projection');
    }
  }
  return result;
}
