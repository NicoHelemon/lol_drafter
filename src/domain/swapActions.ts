import {pickOwners} from './pickSwaps';
import type {Swap} from './suggestedSwaps';
import type {Role,State,Team} from './types';

export const MIN_HIGHLIGHTED_SWAP_GAIN = 0.020;

export function detailsLabel(ally: Swap[], enemy: Swap[]) {
  const sides = [ally,enemy];
  if (!sides.some(rows=>rows[0]?.gain >= MIN_HIGHLIGHTED_SWAP_GAIN)) return null;
  if (sides.some(rows=>rows.length > 1)) return 'View alternatives';
  return sides.some(rows=>rows[0]?.moves.length > 2) ? 'View swaps' : null;
}

export type CanMove = (team: Team, from: Role, to: Role) => boolean;

// Either icon may initiate a trade. A participant must drag from their own
// occupied seat when the other seat belongs to another human.
export function suggestedMove(state: State, team: Team, row: Swap, canMove: CanMove) {
  if (row.moves.length !== 2 || state.phase !== 'live') return null;
  const [a,b] = row.moves.map(m=>m.current);
  if (![a,b].every(p=>state.picks[team].some(current=>
    current.role===p.role && current.championId===p.championId))) return null;
  const consent = team==='ally' && pickOwners(state,a.role,b.role).every(Boolean);
  for (const [from,to] of [[a.role,b.role],[b.role,a.role]]) {
    if (canMove(team,from,to)) return {from,to,consent};
  }
  return null;
}
