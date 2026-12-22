import { supabase } from './client';
import type { Room } from '../domain/types';

export const currentRoomKey = 'draftroom-current';
export type RoomShortcut = Pick<Room, 'id' | 'name' | 'slug'> & { phase: string };

// This marker only identifies the most recently visited room. Access is checked
// against the current session by the rooms SELECT policy. Never hydrate a board,
// refresh statistics, send a heartbeat or use an invitation just to show a link.
export async function readShortcut(slug: string): Promise<RoomShortcut | null> {
  if (!supabase) {
    const room: Room | null = JSON.parse(localStorage.getItem('draftroom-demo') || 'null');
    if (room?.slug !== slug) return null;
    return { id: room.id, name: room.name, slug, phase: room.state.phase };
  }
  const { data, error } = await supabase
    .from('rooms')
    .select('id,name,slug,phase:state->>phase')
    .eq('slug', slug)
    .maybeSingle();
  if (error) throw error;
  return data?.slug === slug ? data : null;
}

export function forgetCurrentRoom(slug: string) {
  if (localStorage.getItem(currentRoomKey) === slug) localStorage.removeItem(currentRoomKey);
}
