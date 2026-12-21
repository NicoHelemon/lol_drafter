import type { Role, State, Team } from '../src/domain/types';
import { canPick, finishChoice } from '../src/domain/progression';
import { place } from '../src/domain/state';
import { canSelectPick } from '../src/domain/pickPermissions';
import { unavailable } from '../src/domain/scoring';

import { rolePool, setRolePool } from '../src/domain/rolePools';

// Compatibility fixture for SQL 027 and already-open legacy sessions.
export function addRoleCandidate(
  s: State,
  team: Team,
  role: Role,
  id: string,
  actor: string,
  host: boolean,
): State {
  const pool = rolePool(s, team, role);
  if (pool.includes(id)) return s;
  const next = setRolePool(s, team, role, [...pool, id]),
    selected = s.picks[team].find((p) => p.role === role);
  if (
    s.phase !== 'live' ||
    !canSelectPick(s, actor, host, team, role) ||
    !canPick(s, team, selected?.championId) ||
    unavailable(s).has(id)
  )
    return next;
  return finishChoice(place(next, team, role, id));
}
