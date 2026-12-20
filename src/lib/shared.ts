import { supabase } from './client';
import type { ScoutLibrary } from './scouting';
import type { LinkedPlayer, ScoutPlayer, ScoutTeam } from '../domain/types';
export type RecordItem = ScoutPlayer | ScoutTeam;
export type Space = { id: string; name: string; owner: boolean };
export type Member = Space & { self: boolean };
export type Snapshot = ScoutLibrary &
  Omit<Space, 'id'> & {
    links?: LinkedPlayer[];
    revision: number;
    members: Member[];
    leases: { id: string; kind: string; by: string }[];
    code?: string;
    expires?: string;
  };
export const inviteCode = () =>
  location.pathname.startsWith('/library') && location.hash.startsWith('#join=')
    ? location.hash.slice(6)
    : '';
export async function shared<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) throw Error('Shared libraries require a connected account.');
  const { data, error } = await supabase.rpc('scout_' + name, args);
  if (error?.code === '22P02' && name === 'invitation')
    throw Error('Invalid invitation. Ask the owner for a new link.');
  if (error)
    throw Error(error.code === 'PGRST202' ? 'Shared libraries require database update 033.' : error.message);
  return data;
}
export async function snapshot(space: string, known?: number): Promise<Snapshot> {
  const args = { space, known: known ?? null };
  const { data, error } = await supabase!.rpc('scout_linked_snapshot', args);
  if (error?.code === 'PGRST202') return shared<Snapshot>('snapshot', args);
  if (error) throw Error(error.message);
  if (data.players) data.players.push(...data.links);
  return data;
}
export const category = (entry: RecordItem) => ('roster' in entry ? 'team' : 'player');
export const editLease = (space: string, entry: RecordItem, operation: string, lease?: string) =>
  shared<string>('edit', {
    space,
    category: category(entry),
    entry_id: entry.id,
    expected: entry.version,
    operation,
    lease: lease ?? null,
  });
export function saveShared<T extends RecordItem>(
  space: string,
  entry: T,
  lease?: string,
  remove = false,
  teams: ScoutTeam[] = [],
  mixed = false,
) {
  if (mixed && 'roster' in entry)
    return shared<T>('save_team', { space, payload: entry, lease: lease ?? null, removing: remove });
  return shared<T>('write', {
    space,
    category: category(entry),
    payload: entry,
    lease: lease ?? null,
    removing: remove,
    affected: Object.fromEntries(teams.map((t) => [t.id, t.version])),
  });
}
