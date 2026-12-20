import { supabase, identity, saveRoom } from './rooms';
import {
  ROLES,
  type LibraryPlayer,
  type ScoutPlayer,
  type ScoutTeam,
  type Room,
  type Role,
  type Team,
} from '../domain/types';
import {
  emptyRolePools,
  importProfiles,
  validateRoster,
  releasePlayer,
  rosterSize,
  RANKS,
} from '../domain/scouting';
import { validatePool } from '../domain/rolePools';
export interface ScoutLibrary {
  players: LibraryPlayer[];
  teams: ScoutTeam[];
}
const localKey = 'draftroom-scout-library';
const playerFields = ({ id, name, main_role, rank, role_pools, version }: ScoutPlayer): ScoutPlayer => ({
  id,
  name,
  main_role,
  rank,
  role_pools,
  version,
});
const teamFields = ({ id, name, roster, version }: ScoutTeam): ScoutTeam => ({ id, name, roster, version });
function readLocal(): ScoutLibrary {
  return JSON.parse(localStorage.getItem(localKey) ?? '{"players":[],"teams":[]}');
}
export async function readLibrary(): Promise<ScoutLibrary> {
  if (!supabase) return readLocal();
  const [players, teams] = await Promise.all([
    supabase.from('scout_players').select('id,name,main_role,rank,role_pools,version').order('name'),
    supabase.from('scout_teams').select('id,name,roster,version').order('name'),
  ]);
  if (players.error) throw players.error;
  if (teams.error) throw teams.error;
  return { players: (players.data ?? []).map(playerFields), teams: (teams.data ?? []).map(teamFields) };
}
// Serialize local read/check/write across same-origin tabs where Web Locks is supported.
function changeLocal<T>(change: (library: ScoutLibrary) => T): Promise<T> {
  const run = () => {
    const library = readLocal();
    const result = change(library);
    writeLocal(library);
    return result;
  };
  return globalThis.navigator?.locks ? navigator.locks.request(localKey, run) : Promise.resolve(run());
}
function writeLocal(library: ScoutLibrary) {
  localStorage.setItem(localKey, JSON.stringify(library));
}
export async function saveScoutPlayer(player: ScoutPlayer): Promise<ScoutPlayer> {
  if (
    !player.name.trim() ||
    player.name.trim().length > 32 ||
    !ROLES.includes(player.main_role) ||
    (player.rank !== null && !RANKS.includes(player.rank))
  )
    throw Error('Choose a name, role and valid rank');
  for (const role of ROLES) validatePool(player.role_pools[role]);
  if (!supabase)
    return changeLocal((l) => {
      const existing = l.players.find((p) => p.id === player.id);
      if (player.id ? existing?.version !== player.version : player.version !== 0)
        throw Error('Conflict: reload the library');
      const saved = {
        ...player,
        name: player.name.trim(),
        id: player.id || crypto.randomUUID(),
        role_pools: structuredClone(player.role_pools),
        version: player.version + 1,
      };
      l.players = l.players.filter((p) => p.id !== saved.id).concat(saved);
      return saved;
    });
  const { data, error } = await supabase.rpc('save_scout_player', {
    player_id: player.id || null,
    new_name: player.name.trim(),
    new_role: player.main_role,
    new_rank: player.rank,
    new_pools: player.role_pools,
    expected_version: player.version,
  });
  if (error) throw error;
  return playerFields(data);
}
export async function saveScoutTeam(team: ScoutTeam): Promise<ScoutTeam> {
  if (!team.name.trim() || team.name.trim().length > 32) throw Error('Choose a team name');
  if (!supabase)
    return changeLocal((l) => {
      validateRoster(team.roster, l.players);
      const old = l.teams.find((t) => t.id === team.id);
      if (team.id ? old?.version !== team.version : team.version !== 0)
        throw Error('Conflict: reload the library');
      const saved = {
        ...team,
        id: team.id || crypto.randomUUID(),
        name: team.name.trim(),
        version: team.version + 1,
      };
      l.teams = l.teams.filter((t) => t.id !== saved.id).concat(saved);
      return saved;
    });
  const { data, error } = await supabase.rpc('save_scout_team', {
    team_id: team.id || null,
    new_name: team.name.trim(),
    new_roster: team.roster,
    expected_version: team.version,
  });
  if (error?.message.includes('Choose five different') && rosterSize(team) < 5)
    throw Error('Saving partial teams requires database update 032.');
  if (error) throw error;
  return teamFields(data);
}
export async function deleteScoutEntry(
  entry: ScoutPlayer | ScoutTeam,
  kind: 'player' | 'team',
  references: ScoutTeam[] = [],
) {
  const expected = Object.fromEntries(references.map((t) => [t.id, t.version]));
  if (!supabase)
    return changeLocal((l) => {
      const current = (kind === 'player' ? l.players : l.teams).find((p) => p.id === entry.id);
      if (current?.version !== entry.version) throw Error('Conflict: reload the library');
      if (kind === 'player') {
        const affected = l.teams.filter((t) => Object.values(t.roster).includes(entry.id));
        if (affected.length !== references.length || affected.some((t) => expected[t.id] !== t.version))
          throw Error('Conflict: team assignments changed. Reload the library.');
        l.teams = l.teams.map((t) => releasePlayer(t, entry.id));
        l.players = l.players.filter((p) => p.id !== entry.id);
      } else l.teams = l.teams.filter((t) => t.id !== entry.id);
    });
  if (kind === 'player' && references.length) {
    const { error } = await supabase.rpc('delete_scout_player', {
      player_id: entry.id,
      expected_version: entry.version,
      expected_teams: expected,
    });
    if (error?.code === 'PGRST202') throw Error('Removing assigned players requires database update 032.');
    if (error) throw error;
    return;
  }
  const { error } = await supabase.rpc('delete_scout_entry', {
    entry_id: entry.id,
    entry_kind: kind,
    expected_version: entry.version,
  });
  if (error) throw error;
}
export async function importScouting(
  room: Room,
  team: Team,
  role: Role | null,
  entry: LibraryPlayer | ScoutTeam | null,
): Promise<Room> {
  if (room.host_id !== (await identity())) throw Error('Only the host can import profiles');
  const isTeam = !!entry && 'roster' in entry;
  if (isTeam && !rosterSize(entry)) throw Error('No players added yet');
  if (!supabase) {
    const library = await readLibrary();
    if (isTeam) {
      const current = library.teams.find((t) => t.id === entry.id);
      if (
        !current ||
        current.version !== entry.version ||
        ROLES.some((r) => current.roster[r] !== entry.roster[r])
      )
        throw Error('Conflict: reopen the team selector');
      validateRoster(entry.roster, library.players);
    }
    const seats = isTeam
      ? Object.fromEntries(
          ROLES.map((r) => [r, library.players.find((p) => p.id === entry.roster[r]) ?? null]),
        )
      : { [role!]: entry as ScoutPlayer | null };
    return saveRoom(room, importProfiles(room.state, team, seats, isTeam ? entry : undefined));
  }
  const args = {
    room_id: room.id,
    target_team: team,
    target_role: role,
    player_id: entry && !isTeam ? entry.id : null,
    team_id: isTeam ? entry.id : null,
    expected_version: room.version,
  };
  const space = (entry as { library_id?: string } | null)?.library_id;
  if (space && entry) {
    const { error, data } = await supabase.rpc(
      ('roster' in entry ? Object.values(entry.roster) : [entry.id]).some((id) => id?.startsWith('profile:'))
        ? 'scout_import_mixed'
        : 'scout_import',
      {
        ...args,
        space,
        entry_version: entry.version,
      },
    );
    if (error) throw error;
    return data;
  }
  let result = await supabase.rpc(
    'import_scouting',
    isTeam ? { ...args, expected_team_version: entry.version } : args,
  );
  // Only a missing overload on 031 permits a retry, never an application or network error.
  if (isTeam && result.error?.code === 'PGRST202' && rosterSize(entry) === 5)
    result = await supabase.rpc('import_scouting', args);
  if (result.error) throw result.error;
  return result.data;
}
export const newScoutPlayer = (role: Role = 'Top'): ScoutPlayer => ({
  id: '',
  name: '',
  main_role: role,
  rank: null,
  role_pools: emptyRolePools(),
  version: 0,
});
export const newScoutTeam = (): ScoutTeam => ({
  id: '',
  name: '',
  roster: { Top: null, Jungle: null, Mid: null, ADC: null, Support: null },
  version: 0,
});
