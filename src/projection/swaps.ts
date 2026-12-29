import { planAssignments, rankSwaps, slot, type Swap } from '../domain/suggestedSwaps';
import { ROLES, type Team, type Pick } from '../domain/types';
import type { compile } from './engine';
import type { Lineup, Projection } from './room';

// A permutation preserves the set of fixed champions and all free-slot
// marginals. Free/free edges therefore cancel, including across teams.
export function swapEvaluator(
  { ids, C, E, K, covered, catalogue }: ReturnType<typeof compile>,
  { fixed, pools }: Lineup,
  { mean, slots }: Projection,
) {
  const index = new Map(ids.map((id, c) => [id, c]));
  const occupied = fixed.flatMap((id, r) => (id ? [r] : []));
  const before = fixed.map((id, r) => (id ? r * C + index.get(id)! : -1));
  // Only build the marginal list if some champion can actually move.
  function freeEdges() {
    const edges: { edge: number; p: number }[] = [];
    for (const [r, id] of fixed.entries()) {
      if (id) continue;
      for (const [c, champion] of ids.entries()) {
        const p = slots[r].values[champion]?.probability;
        if (p) edges.push({ edge: r * C + c, p });
      }
    }
    return edges;
  }
  let open: ReturnType<typeof freeEdges> | undefined;
  const deltas = new Map<number, number>();
  function openDelta(r: number, next: number) {
    const cached = deltas.get(next);
    if (cached !== undefined) return cached;
    let delta = 0;
    open ??= freeEdges();
    for (const { edge, p } of open) delta += p * (K[next * E + edge] - K[before[r] * E + edge]);
    deltas.set(next, delta);
    return delta;
  }

  function evaluate(team: Team, assignment: Pick[]): Swap | null {
    const offset = team === 'ally' ? 0 : 5;
    const after = before.slice();
    const moves: Swap['moves'] = [];
    let delta = 0;
    for (const proposed of assignment) {
      const r = offset + ROLES.indexOf(proposed.role);
      if (fixed[r] === proposed.championId) continue;
      moves.push({ current: { role: proposed.role, championId: fixed[r]! }, proposed });
      after[r] = r * C + index.get(proposed.championId)!;
      delta += openDelta(r, after[r]);
    }
    let provisional = occupied.length < 10;
    let complete = 0;
    for (const [i, r] of occupied.entries()) {
      for (let j = i + 1; j < occupied.length; j++) {
        const t = occupied[j];
        const oldEdge = before[r] * E + before[t],
          newEdge = after[r] * E + after[t];
        if (oldEdge !== newEdge) {
          // One measured direction suffices, even when its value is zero.
          if (!covered[oldEdge] || !covered[newEdge]) return null;
          delta += K[newEdge] - K[oldEdge];
        }
        if (covered[oldEdge] < 2 || covered[newEdge] < 2) provisional = true;
        if (occupied.length === 10) complete += K[newEdge];
      }
    }
    // At ten picks use precisely the bar's addition order.
    const value = occupied.length === 10 ? complete : mean + delta;
    return {
      moves,
      key: assignment.map(slot).join('|'),
      before: mean,
      after: value,
      gain: team === 'ally' ? value - mean : mean - value,
      provisional,
    };
  }
  function rank(team: Team) {
    const offset = team === 'ally' ? 0 : 5;
    const seats = ROLES.flatMap((role, i) => {
      const championId = fixed[offset + i];
      return championId ? [{ role, championId }] : [];
    });
    const plan = planAssignments(seats, ({ role, championId }) => {
      const r = offset + ROLES.indexOf(role);
      return pools[r].includes(championId) || !!catalogue[r * C + index.get(championId)!];
    });
    const rows: Swap[] = [];
    for (const assignment of plan.assignments) {
      const row = evaluate(team, assignment);
      if (row) rows.push(row);
    }
    return { ...rankSwaps(rows), evaluated: rows.length, skipped: plan.assignments.length - rows.length };
  }
  return { rank, evaluate };
}

export function projectedSwaps(...args: Parameters<typeof swapEvaluator>) {
  const { rank } = swapEvaluator(...args);
  return { ally: rank('ally'), enemy: rank('enemy') };
}
