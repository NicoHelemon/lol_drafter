import { draftPosition } from './draftHistory';
import { copyDraftState } from './stateCopy';
import { record, validateState } from './state';
import { swapPlan, type Swap } from './suggestedSwaps';
import type { Room, State, Team } from './types';

export const MIN_HIGHLIGHTED_SWAP_GAIN = 0.02;

export function detailsLabel(ally: Swap[], enemy: Swap[]) {
  return [ally, enemy].some((rows) => rows[0]?.gain >= MIN_HIGHLIGHTED_SWAP_GAIN) ? 'Suggested swaps' : null;
}

export type SwapOffer = Pick<Swap, 'moves' | 'before' | 'after'> & { team: Team; projected: boolean };
export type CollectiveSwap = SwapOffer & {
  id: string;
  author: string;
  required: string[];
  accepted: string[];
  expires_at: string;
};

// Receivers use their own calibrated result. The server authorizes the
// permutation but a client-supplied score must never determine consent.
export function matchingSwap(offer: SwapOffer, rows: Swap[]) {
  return rows.find(
    (row) =>
      row.moves.length === offer.moves.length &&
      row.moves.every(({ current, proposed }, i) => {
        const m = offer.moves[i];
        return (
          current.role === m.current.role &&
          current.championId === m.current.championId &&
          proposed.role === m.proposed.role &&
          proposed.championId === m.proposed.championId
        );
      }) &&
      Math.abs(row.before - offer.before) < 1e-9 &&
      Math.abs(row.after - offer.after) < 1e-9,
  );
}

export function holders(state: State, team: Team, row: Pick<Swap, 'moves'>) {
  if (team === 'enemy') return [];
  return state.players.filter((p) => row.moves.some((m) => m.current.role === p.role)).map((p) => p.id);
}

// Local Rooms use the same eligibility and consent rules as the shared RPC.
function validate(room: Room, author: string, offer: SwapOffer) {
  const { state } = room;
  const { team, moves } = offer;
  const member = state.players.find((p) => p.id === author);
  if (state.phase !== 'live' || !member || (!member.role && room.host_id !== author))
    throw Error('Cannot propose this swap');
  const roles = new Set(moves.map((m) => m.current.role));
  if (
    roles.size !== moves.length ||
    !moves.every(
      ({ current, proposed }) =>
        current.role === proposed.role &&
        current.championId !== proposed.championId &&
        state.picks[team].some((p) => p.role === current.role && p.championId === current.championId),
    ) ||
    !swapPlan(state, team).assignments.some((a) =>
      a.every((p) => {
        const move = moves.find((m) => m.current.role === p.role);
        return (
          p.championId ===
          (move?.proposed.championId ?? state.picks[team].find((q) => q.role === p.role)?.championId)
        );
      }),
    )
  )
    throw Error('This swap is no longer available');
  return holders(state, team, offer);
}

function commit(room: Room, offer: SwapOffer): Room {
  const { team, moves } = offer;
  const state = copyDraftState(room.state);
  state.picks[team] = state.picks[team].map((p) => ({
    ...p,
    role: moves.find((m) => m.proposed.championId === p.championId)?.proposed.role ?? p.role,
  }));
  validateState(state);
  record(state, (team === 'ally' ? 'Allied' : 'Enemy') + ' champions swapped');
  const undo = [...(room.draft_undo ?? []), draftPosition(room.state)].slice(-60);
  return {
    ...room,
    state,
    version: room.version + 1,
    suggested_swaps: [],
    draft_undo: undo,
    draft_redo: [],
    undo_count: undo.length,
    redo_count: 0,
  };
}

export function localOffer(room: Room, actor: string, offer: SwapOffer, now = Date.now()): Room {
  const required = validate(room, actor, offer);
  const pending = (room.suggested_swaps ?? []).filter((q) => Date.parse(q.expires_at) > now);
  if (
    pending.some(
      (q) =>
        q.team === offer.team &&
        q.moves.some((m) => offer.moves.some((n) => n.current.role === m.current.role)),
    )
  )
    throw Error('A swap is already pending');
  if (required.every((id) => id === actor)) return commit(room, offer);
  const request: CollectiveSwap = {
    ...offer,
    id: crypto.randomUUID(),
    author: actor,
    required,
    accepted: required.filter((id) => id === actor),
    expires_at: new Date(now + 5000).toISOString(),
  };
  return { ...room, version: room.version + 1, suggested_swaps: [...pending, request] };
}

export function localReply(room: Room, actor: string, id: string, accept: boolean, now = Date.now()): Room {
  const q = room.suggested_swaps?.find((r) => r.id === id);
  if (!q || Date.parse(q.expires_at) <= now) throw Error('This request expired');
  if (!q.required.includes(actor) && (accept || q.author !== actor))
    throw Error('Only affected players can respond');
  const remaining = room.suggested_swaps!.filter((r) => r.id !== id);
  if (accept) {
    const current = validate(room, q.author, q);
    if (current.length !== q.required.length || current.some((p) => !q.required.includes(p)))
      throw Error('Players changed');
    if (q.accepted.includes(actor)) return room;
    const accepted = [...q.accepted, actor];
    if (current.every((p) => accepted.includes(p))) return commit(room, q);
    remaining.push({ ...q, accepted });
  }
  return { ...room, version: room.version + 1, suggested_swaps: remaining };
}
