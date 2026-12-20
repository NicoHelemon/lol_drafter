import { ROLES, type Role, type LibraryPlayer, type ScoutTeam } from '../../domain/types';
import { RANKS } from '../../domain/scouting';
import type { ScoutLibrary } from '../../lib/scouting';

export type Section = 'players' | 'teams';
export type Entry = LibraryPlayer | ScoutTeam;
export const defaults = { query: '', source: 'all', role: 'all', rank: 'all', team: 'all', sort: 'name' };
export const alpha = (a: Entry, b: Entry) =>
  a.name.localeCompare(b.name, 'en', { sensitivity: 'base', numeric: true });
const match = (entry: Entry, q: string) => entry.name.toLowerCase().includes(q.trim().toLowerCase());
export function indexLibrary(library: ScoutLibrary) {
  const players = new Map(library.players.map((p) => [p.id, p]));
  const memberships = new Map<string, ScoutTeam[]>();
  for (const team of [...library.teams].sort(alpha)) {
    for (const id of Object.values(team.roster)) {
      if (id === null) continue;
      const list = memberships.get(id) ?? [];
      list.push(team);
      memberships.set(id, list);
    }
  }
  return { players, memberships };
}
export function findPlayers(
  library: ScoutLibrary,
  index: ReturnType<typeof indexLibrary>,
  filters: typeof defaults,
  preferred?: Role,
) {
  const { query, team, role, rank, sort } = filters;
  return library.players
    .filter((p) => {
      const teams = index.memberships.get(p.id) ?? [];
      return (
        (match(p, query) || teams.some((t) => match(t, query))) &&
        (team === 'all' || (team === 'none' ? !teams.length : teams.some((t) => t.id === team))) &&
        (filters.source === 'all' || (p.kind ?? 'scout') === filters.source) &&
        (role === 'all' || (p.main_role ?? 'none') === role) &&
        (rank === 'all' || (rank === 'none' ? !p.rank : p.rank?.split(' ')[0] === rank))
      );
    })
    .sort(
      (a, b) =>
        Number(b.main_role === preferred) - Number(a.main_role === preferred) ||
        (sort === 'role'
          ? (a.main_role ? ROLES.indexOf(a.main_role) : 5) - (b.main_role ? ROLES.indexOf(b.main_role) : 5)
          : sort === 'rank'
            ? RANKS.indexOf(b.rank ?? '') - RANKS.indexOf(a.rank ?? '')
            : 0) ||
        alpha(a, b),
    );
}
export function findTeams(library: ScoutLibrary, index: ReturnType<typeof indexLibrary>, query: string) {
  return library.teams
    .filter(
      (t) =>
        match(t, query) ||
        Object.values(t.roster).some((id) => {
          if (id === null) return false;
          const player = index.players.get(id);
          return player && match(player, query);
        }),
    )
    .sort(alpha);
}
