import type { PopulationMoments } from './expectation';
import {banEffects,rankBans,type BanDiagnostics} from './bans';
import {ROLES, type Role} from '../domain/types';
import {hasLegalTeam, type PreparedAnalysis} from './model';
import type {SimulationResult} from './simulation';
import type {Diversity} from './search';

export const MIN_APPEARANCES = 200;
export const WORST_LIMIT = 50;
type Status = 'ranked' | 'fixed' | 'impossible' | 'unseen' | 'rare';
export interface Threat {
  championId: string;
  role: Role;
  status: Status;
  count: number;
  appearance: number;
  presence: number | null;
  mean: number | null;
  impact: number | null;
  lift: number | null;
}
export interface EnemyDiagnostics {
  threats: Threat[];
  bans: BanDiagnostics;
  alliedPicks?: Threat[];
  // Indices into the original transferable scenario buffers.
  worst: Record<Diversity, number[]>;
}

// These sufficient statistics are additive across roles for a given champion
// because the five champions in a legal draw are distinct.
function emptyMass() {
  return {count: 0, mass: 0, scoreSum: 0, squares: 0, strictTail: 0, tied: 0};
}

type Population = Pick<PreparedAnalysis,'pools'> & {joint?: PreparedAnalysis['pools']};

// Both sides use aligned indices. Dropping the role offset aggregates a
// champion once per matchup even if the champion flexes across roles.
export function scenarioMasses(result: SimulationResult, teams: Uint16Array, byRole=true, upper=false) {
  const {championIds: ids, scores, weights, N} = result;
  const boundary = upper ? result.q90 : result.q10;
  const rows = Array.from({length: (byRole ? 5 : 1) * ids.length}, emptyMass);
  const total = emptyMass();
  for (let i = 0; i < N; i++) {
    const score = scores[i], w = weights?.[i] ?? 1;
    const strictTail = (upper ? score > boundary : score < boundary) ? w : 0, tied = score === boundary ? w : 0;
    const square = w*(score-result.mean)**2;
    total.mass += w;
    total.strictTail += strictTail;
    total.tied += tied;
    for (let r = 0; r < 5; r++) {
      const a = rows[(byRole ? r * ids.length : 0) + teams[i * 5 + r]];
      a.count++;
      a.mass += w;
      a.scoreSum += w * score;
      a.squares += square;
      a.strictTail += strictTail;
      a.tied += tied;
    }
  }
  return {rows,total};
}

function summarize(result: SimulationResult, prepared: Population, side: 'ally' | 'enemy', exact?: PopulationMoments) {
  const {championIds: ids, N} = result;
  const allied = side === 'ally';
  const {rows,total} = scenarioMasses(result, allied ? result.allyTeams! : result.teams, true, allied);
  if(result.symmetric){
    // Enemy appearances in the mirror are the original allied appearances.
    // The upper tail becomes the lower tail, including its boundary ties.
    const mirror=scenarioMasses(result,result.allyTeams!,true,true);
    total.strictTail=(total.strictTail+mirror.total.strictTail)/2;
    total.tied=(total.tied+mirror.total.tied)/2;
    rows.forEach((row,i)=>{
      const other=mirror.rows[i];
      row.count=(row.count+other.count)/2;
      row.mass=(row.mass+other.mass)/2;
      row.scoreSum=(row.scoreSum-other.scoreSum)/2;
      row.squares=(row.squares+other.squares)/2;
      row.strictTail=(row.strictTail+other.strictTail)/2;
      row.tied=(row.tied+other.tied)/2;
    });
  }
  const roles = prepared.joint ?? prepared.pools;
  const offset = allied ? 0 : roles.length - 5;
  // Every atom at the boundary receives the same fraction of its own probability.
  const tail = total.mass / 10;
  const fraction = Math.max(0, Math.min(1, (tail - total.strictTail) / total.tied));
  const threats: Threat[] = [];
  roles.slice(offset,offset+5).forEach((pool, r) => {
    const slot = exact?.slots[r + (allied ? 0 : 5)];
    // The moment calculation already checks feasibility, including unobserved edges.
    const possible = pool.filter(p => slot ? slot.values[ids[p.champion]].probability > 0
      : rows[r * ids.length + p.champion].count ||
        (result.method === 'monte-carlo' && hasLegalTeam(roles.map((ps, j) => j === r + offset ? [p] : ps))));
    for (const p of pool) {
      const a = rows[r * ids.length + p.champion];
      const championId = ids[p.champion];
      const value = slot?.values[championId];
      const sparse = result.method === 'monte-carlo' && a.count < MIN_APPEARANCES;
      const status: Status = !possible.includes(p) ? 'impossible'
        : possible.length === 1 ? 'fixed'
        : exact ? 'ranked'
        : !a.count ? 'unseen'
        : sparse ? 'rare' : 'ranked';
      const sampledAppearance = a.mass / total.mass;
      const appearance = status === 'fixed' ? 1 : value?.probability ?? sampledAppearance;
      const presence = status === 'fixed' ? 1 : exact && sparse ? null
        : Math.min(1, (a.strictTail + fraction * a.tied) / tail);
      const overall = exact?.mean ?? result.mean;
      const mean = status === 'fixed' ? overall : value ? value.after
        : a.count === N ? result.mean : a.mass ? a.scoreSum / a.mass : null;
      threats.push({championId, role: ROLES[r], status, count: a.count,
        appearance, presence, mean, impact: mean === null ? null : mean - overall,
        lift: sampledAppearance && presence !== null ? presence / sampledAppearance : null});
    }
  });
  return {threats,rows,total};
}

function compareTeams(teams: Uint16Array, a: number, b: number) {
  for (let r = 0; r < 5; r++) {
    const d = teams[a * 5 + r] - teams[b * 5 + r];
    if (d) return d;
  }
  return 0;
}

// Same champion-set distance as Best compositions. A membership mask for
// each retained team avoids allocating picks or sets for the whole sample.
function diverseEnough({teams,allyTeams,championIds}: SimulationResult, i: number, masks: Uint8Array[], minimum: number) {
  const k = 5 * i;
  for (const m of masks) {
    const shared = m[teams[k]] + m[teams[k+1]] + m[teams[k+2]] + m[teams[k+3]] + m[teams[k+4]];
    let distance = 5 - shared;
    if (allyTeams) {
      distance += 5;
      for (let r=0;r<5;r++) distance -= m[championIds.length+allyTeams[k+r]];
    }
    if (distance < minimum) return false;
  }
  return true;
}

// A min heap yields only the score prefix needed by all three views.
// Compare raw scores, then role order for deterministic ties and duplicates.
function orderedIndices({teams, allyTeams, scores}: SimulationResult) {
  const heap = new Uint32Array(scores.length);
  for (let i = 0; i < heap.length; i++) heap[i] = i;
  let size = heap.length;
  function less(a: number, b: number) {
    return scores[a] < scores[b] || (scores[a] === scores[b] && ((allyTeams && compareTeams(allyTeams,a,b)) || compareTeams(teams,a,b)) < 0);
  }
  function sift(i: number) {
    const value = heap[i];
    while (2 * i + 1 < size) {
      let child = 2 * i + 1;
      if (child + 1 < size && less(heap[child + 1], heap[child])) child++;
      if (!less(heap[child], value)) break;
      heap[i] = heap[child];
      i = child;
    }
    heap[i] = value;
  }
  for (let i = Math.floor(size / 2) - 1; i >= 0; i--) sift(i);
  return () => {
    const first = heap[0];
    heap[0] = heap[--size];
    if (size) sift(0);
    return first;
  };
}

export async function enemyDiagnostics(result: SimulationResult, prepared: Population,
  checkpoint: () => Promise<void>, exact?: PopulationMoments): Promise<EnemyDiagnostics> {
  const enemy = summarize(result, prepared, 'enemy', exact);
  await checkpoint();
  const {teams, allyTeams, scores} = result;
  const allied = !result.symmetric && allyTeams && prepared.joint ? summarize(result, prepared, 'ally', exact) : undefined;
  if (allied) await checkpoint();
  const symmetric = !!result.symmetric;
  const suggestions = symmetric ? [] : exact?.bans ?? rankBans(
    banEffects(result,enemy.total.mass,enemy.rows,allied?.rows),result.method==='monte-carlo');

  const next = orderedIndices(result);
  await checkpoint();
  const worst: EnemyDiagnostics['worst'] = {overall: [], balanced: [], high: []};
  const masks = {balanced: [] as Uint8Array[], high: [] as Uint8Array[]};
  const modes = ['balanced', 'high'] as const;
  let previous = -1;
  for (let j = 0; j < scores.length; j++) {
    if (j && j % 16384 === 0) await checkpoint();
    const i = next();
    // Identical assignments have identical scores and are adjacent in score order.
    if (previous >= 0 && !compareTeams(teams, previous, i) && (!allyTeams || !compareTeams(allyTeams,previous,i))) continue;
    previous = i;
    if (worst.overall.length < WORST_LIMIT) worst.overall.push(i);
    for (const mode of modes) {
      if (worst[mode].length === WORST_LIMIT ||
          !diverseEnough(result, i, masks[mode], mode === 'balanced' ? 2 : 3)) continue;
      const mask = new Uint8Array(result.championIds.length * (allyTeams ? 2 : 1));
      for (let r = 0; r < 5; r++) mask[teams[5 * i + r]] = 1;
      if (allyTeams) for (let r=0;r<5;r++) mask[result.championIds.length+allyTeams[5*i+r]]=1;
      masks[mode].push(mask);
      worst[mode].push(i);
    }
    if (worst.high.length === WORST_LIMIT && worst.balanced.length === WORST_LIMIT) break;
  }
  const alliedPicks=result.symmetric?enemy.threats.map(t=>({...t,
    mean:t.mean===null?null:-t.mean||0,impact:t.impact===null?null:-t.impact||0
  })):allied?.threats;
  return {threats:enemy.threats, alliedPicks, bans:{symmetric,suggestions}, worst};
}
