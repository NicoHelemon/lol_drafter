import { pairKey } from './scoring';
import { BEST_FIT_MIN_GAMES } from './bestFits';
import { ROLE_SHARE_MIN } from './catalogue';
import { scoreForTeam } from './candidates';
import { rolePool } from './rolePools';
import { teamAdvantage } from './teamScore';
import { ROLES, type Pair, type Pick, type State, type Team } from './types';

export interface Swap {
  moves: { current: Pick; proposed: Pick }[];
  key: string;
  gain: number;
  before: number;
  after: number;
  provisional: boolean;
}
export interface SwapPlan {
  assignments: Pick[][];
  keys: string[];
}

export const slot = (p: Pick) => p.championId + ':' + p.role;

// The order of seats is independent of the order in which picks were revealed.
export function swapPlan(state: State, team: Team): SwapPlan {
  const seats = ROLES.flatMap(role => state.picks[team].filter(p => p.role === role));
  if (seats.length < 2) return { assignments: [], keys: [] };
  const flex = new Set(state.roleCatalogue?.entries.filter(e =>
    e.lanePercent >= ROLE_SHARE_MIN && e.games >= BEST_FIT_MIN_GAMES).map(slot));
  return planAssignments(seats, p => rolePool(state, team, p.role).includes(p.championId) || flex.has(slot(p)));
}

// Seats are occupied roles in canonical role order. Incumbents may always stay.
export function planAssignments(seats: Pick[], eligible: (pick: Pick) => boolean): SwapPlan {
  const assignments: Pick[][] = [];
  const keys = new Set<string>();
  const options = seats.map(({ role, championId }) =>
    seats.map(p => ({ role, championId: p.championId })).filter(p =>
      p.championId === championId || eligible(p)));
  function visit(picks: Pick[]) {
    if (picks.length === seats.length) {
      const moved = picks.filter((p, i) => p.championId !== seats[i].championId);
      if (moved.length) {
        assignments.push(picks);
        for (const p of moved) keys.add(slot(p));
      }
      return;
    }
    for (const p of options[picks.length]) {
      if (!picks.some(other => other.championId === p.championId)) visit([...picks, p]);
    }
  }
  visit([]);
  return { assignments, keys: [...keys].sort() };
}

export function rankSwaps(rows: Swap[]) {
  const all = rows.filter(row => row.gain > 0 && Number(row.gain.toFixed(3)) > 0)
    .sort((a,b) => b.gain - a.gain || a.moves.length - b.moves.length ||
      (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  // In descending gain order only a strictly simpler move can survive.
  const frontier: Swap[] = [];
  let simplest = Infinity;
  for (const row of all) {
    if (row.moves.length < simplest) {
      simplest = row.moves.length;
      frontier.unshift(row);
    }
  }
  return { all, frontier };
}

export function evaluateSwaps(state: State, team: Team, plan: SwapPlan, index: Map<string, Pair>) {
  const baseline = teamAdvantage(state, index);
  if (baseline.value === null) throw Error('Room scores unavailable');
  const current = state.picks[team];
  // Every changed edge touches a moved champion. Its score already checks both
  // directions, counts real zeros, and only considers revealed neighbours.
  function covered(s: State, p: Pick) {
    const score = scoreForTeam(p.championId, p.role, team, s, index);
    return score.known === score.total;
  }
  const missing = new Set(current.filter(p => !covered(state,p)).map(slot));
  let skipped = 0;
  const rows: Swap[] = [];
  for (const assignment of plan.assignments) {
    const moves = assignment.flatMap(proposed => {
      const original = current.find(p => p.role === proposed.role)!;
      return original.championId === proposed.championId ? [] : [{ current: original, proposed }];
    });
    // Keep the Room's summation order, even if its seats were filled out of order.
    const next = { ...state, picks: { ...state.picks, [team]: current.map(p =>
      assignment.find(a => a.role === p.role)!) } };
    if (moves.some(m => missing.has(slot(m.current)) || !covered(next,m.proposed))) {
      skipped++;
      continue;
    }
    const projection = teamAdvantage(next,index);
    const after = projection.value!;
    const gain = (team === 'ally' ? 1 : -1) * (after - baseline.value);
    rows.push({ moves, key: assignment.map(slot).join('|'), before: baseline.value, after, gain,
      provisional: baseline.provisional || projection.provisional });
  }
  return { ...rankSwaps(rows), skipped, evaluated: rows.length };
}

// Only directions between revealed champions can enter this calculation.
// Never mutate the cached index used by the board and Best Fits.
export function swapIndex(state: State, base: Map<string, Pair>, fragments: Pair[][]) {
  if (!fragments.length) return base;
  const ids = new Set([...state.picks.ally, ...state.picks.enemy].map(p => p.championId));
  const index = new Map<string, Pair>();
  for (const pairs of fragments) {
    for (const p of pairs) if (ids.has(p.otherChampionId)) index.set(pairKey(p), p);
  }
  for (const picks of [state.picks.ally, state.picks.enemy]) {
    for (const candidate of picks) {
      for (const other of [...state.picks.ally, ...state.picks.enemy]) {
        for (const role of ROLES) {
          const key = pairKey({ candidateChampionId: candidate.championId, candidateRole: candidate.role,
            relation: picks.includes(other) ? 'with' : 'vs', otherChampionId: other.championId, otherRole: role });
          const pair = base.get(key);
          if (pair) index.set(key, pair);
        }
      }
    }
  }
  return index;
}
