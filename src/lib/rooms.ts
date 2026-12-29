import {localOffer,localReply,type SwapOffer} from '../domain/swapActions';
import {claimImportedSeats} from '../domain/scouting';
import {copyDraftState} from '../domain/stateCopy';
import {trackDraft,controlLocalDraft,type DraftControl} from '../domain/draftHistory';
import {assertScreenshotTarget,importLocalScreenshot,type ScreenshotAdditions} from '../domain/screenshot';
import { RoomExpiredError } from "./errors";
import {isRankedEnemy,validateGuidedTransition,selectLobbyMode,type LobbyMode} from '../domain/progression';
import {exchangeLiveRoles,makeRoleSwap,matchesRoleSwap} from '../domain/roleSwaps';
import { makePickSwap, moveDraftPick, pickOwners, approvePickSwap, matchesPickSwap } from "../domain/pickSwaps";
import { addDraftCandidate } from "../domain/draft";
import {reconcileRolePools,setRolePool,validatePool} from '../domain/rolePools';
import {supabase} from './client';
export {supabase} from './client';
import type { Room, State, RoleSwapRequest, PickSwapRequest, Role, Team } from "../domain/types";
import { initialState, DemoProvider } from "../data/provider";
import { validateState } from "../domain/state";
import { StatisticsCache, persistedState, snapshotMetadata } from "../data/shared";
const statistics = new StatisticsCache(async (snapshot, keys) => {
  if (!supabase) throw Error('Shared statistics require Supabase');
  const { data, error } = await supabase.from('statistics_shards')
    .select('candidate_key,pairs').eq('snapshot_id', snapshot).in('candidate_key', keys);
  if (error) throw error;
  return data ?? [];
},{readReference:async(snapshot,picks)=>{
  if(!supabase)throw Error('Shared reference requires Supabase');
  const {data,error}=await supabase.rpc('draft_reference_pairs',{snapshot_id:snapshot,context_picks:picks});
  if(error)throw error;if(!data)throw new RoomExpiredError();return data;
},readCatalogue:async(snapshot)=>{
  if(!supabase)throw Error('Shared role catalogue requires Supabase');
  const {data,error}=await supabase.from('statistics_role_catalogues').select('catalogue').eq('snapshot_id',snapshot).maybeSingle();
  if(error)throw error;return data?.catalogue;
},readCalibration:async(snapshot)=>{
  if(!supabase)throw Error('Shared calibration requires Supabase');
  const {data,error}=await supabase.from('statistics_calibrations').select('model').eq('snapshot_id',snapshot).maybeSingle();
  if(error)throw error;
  return data?.model;
}});
export const loadSwapFragments = (dataset:State['dataset'], keys:string[]) =>
  statistics.swapFragments(dataset,keys);

export const previewRoomStatistics=(room:Room)=>statistics.preview(room);
export const hydrateRoomStatistics=(room:Room,onCore?:(room:Room)=>void)=>statistics.hydrate(room,onCore);
async function preparedRoom(room:Room):Promise<Room>{
 if(supabase&&room.state.phase==='setup'){
  const {data,error}=await supabase.rpc('refresh_room_statistics',{room_id:room.id});
  if(error)throw error;
  if(!data)throw new RoomExpiredError();
  room=data as Room;
 }
 return room;
}
export async function currentStatistics(){
 if(!supabase)return null;
 const {data:current,error}=await supabase.from('statistics_current').select('snapshot_id').maybeSingle();
 if(error)throw error;if(!current)return null;
 const {data,error:metadataError}=await supabase.from('statistics_snapshots').select('metadata').eq('id',current.snapshot_id).single();
 if(metadataError)throw metadataError;
 return snapshotMetadata(data.metadata);
}
export async function updateRoomStatistics(room:Room):Promise<Room>{
 if(!supabase)return room;
 const {data,error}=await supabase.rpc('refresh_room_statistics',{room_id:room.id,expected_version:room.version});
 if(error)throw error;if(!data)throw new RoomExpiredError();
 return data as Room;
}
export const clearStatisticsCache = () => statistics.clear();
let identityPromise: Promise<string> | null = null;
supabase?.auth.onAuthStateChange(()=>{identityPromise=null;});
export function identity() {
  return (identityPromise ??= resolveIdentity().catch((e) => {
    identityPromise = null;
    throw e;
  }));
}
async function resolveIdentity() {
  if (!supabase) return "local-player";
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session.user.id;
  const result = await supabase.auth.signInAnonymously();
  if (result.error) throw result.error;
  return result.data.user!.id;
}
export async function createRoom(
  name: string, mode:LobbyMode='open',
): Promise<{ room: Room; token: string }> {
  const uid = await identity(),
    state = selectLobbyMode(initialState(uid, name,'tournament'),mode),
    token = crypto.randomUUID() + crypto.randomUUID();
  state.dataset = await new DemoProvider().load();
  if (!supabase) {
    const base =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "player";
    const room = {
      id: crypto.randomUUID(),
      slug: `${base}s-room`,
      name: `${name}'s room`,
      host_id: uid,
      version: 0,
      state,
    };
    localStorage.setItem("draftroom-demo", JSON.stringify(room));
    return { room, token: "" };
  }
  const current = await supabase.from('statistics_current').select('snapshot_id').maybeSingle();
  if (current.error) throw current.error;
  if (current.data) {
    const snapshot = await supabase.from('statistics_snapshots').select('metadata').eq('id', current.data.snapshot_id).single();
    if (snapshot.error) throw snapshot.error;
    state.dataset = snapshotMetadata(snapshot.data.metadata);
  }
  const { data, error } = await supabase.rpc("create_room", {
    initial_state: persistedState(state),
    invite_token: token,
  });
  if (error) throw error;
  return { room: data as Room, token };
}
export async function joinRoom(
  slug: string,
  token: string,
  name: string,
): Promise<Room> {
  await identity();
  if (!supabase) throw Error("Shared rooms are unavailable in local demo mode");
  const { data, error } = await supabase.rpc("join_room", {
    room_slug: slug,
    invite_token: token,
    nickname: name,
  });
  if (error?.message === "Room not found") throw new RoomExpiredError();
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return data as Room;
}
export async function resolveRoom(slug: string): Promise<Room> {
  if (!supabase) {
    const stored = localStorage.getItem("draftroom-demo");
    if (!stored) throw new RoomExpiredError();
    const r = JSON.parse(stored) as Room;
    if (r.slug !== slug) throw new RoomExpiredError();
    return r;
  }
  const { data, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return preparedRoom(data);
}
export async function readRoom(id: string): Promise<Room> {
  if (!supabase) {
    const stored = localStorage.getItem("draftroom-demo");
    if (!stored) throw new RoomExpiredError();
    const room = JSON.parse(stored) as Room;
    if (room.id !== id) throw new RoomExpiredError();
    return room;
  }
  const { data, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return preparedRoom(data);
}
export async function saveRoom(room: Room, next: State): Promise<Room> {
  if(!supabase){
    next=copyDraftState(next);
    // The local guest has no saved account pool to load when taking a virtual seat.
    for(const member of next.players)if(member.role&&member.role!==room.state.players.find(p=>p.id===member.id)?.role&&room.state.lineups?.ally?.[member.role])member.pool=[];
    next=claimImportedSeats(room.state,next);
  }
  next=reconcileRolePools(room.state,next);
  validateState(next);
  if(room.state.draftMode||next.draftMode)validateGuidedTransition(room.state,next,room.host_id===await identity());
  if (!supabase) {
    const stored = await readRoom(room.id);
    if (stored.version !== room.version)
      throw Error("Conflict: room updated. Please try again.");
    const updated = trackDraft(room,next);
    localStorage.setItem("draftroom-demo", JSON.stringify(updated));
    return updated;
  }
  const { data, error } = await supabase.rpc("save_room", {
    room_id: room.id,
    expected_version: room.version,
    next_state: persistedState(next),
  });
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return data as Room;
}
export const clearDraft=(room:Room)=>controlDraft(room,'clear');
export async function importRoomScreenshot(room:Room,additions:ScreenshotAdditions):Promise<Room>{
 if(room.host_id!==await identity())throw Error('Only the host can import screenshots');
 assertScreenshotTarget(room.state);
 if(!supabase){const current=await readRoom(room.id);if(current.version!==room.version)throw Error('Conflict: room updated. Try importing again.');const next=importLocalScreenshot(room,additions);localStorage.setItem('draftroom-demo',JSON.stringify(next));return next;}
 const {data,error}=await supabase.rpc('import_draft_screenshot',{room_id:room.id,expected_version:room.version,additions});
 if(error){if(error.message.startsWith('Conflict:'))throw Error('The room changed. Try importing again.');throw error;}if(!data)throw new RoomExpiredError();return data as Room;
}
export async function controlDraft(room:Room,action:DraftControl):Promise<Room>{
 if(room.host_id!==await identity())throw Error('Only the host can control draft history');
 if(!supabase){
  const stored=await readRoom(room.id);
  if(stored.version!==room.version)throw Error('Conflict: room updated. Please try again.');
  const updated=controlLocalDraft(room,action);localStorage.setItem('draftroom-demo',JSON.stringify(updated));
  localStorage.removeItem(`draftroom-swaps-${room.id}`);localStorage.removeItem(`draftroom-pick-swaps-${room.id}`);return updated;
 }
 const {data,error}=await supabase.rpc('control_draft',{room_id:room.id,expected_version:room.version,action});
 if(error)throw error;if(!data)throw new RoomExpiredError();return data as Room;
}
// Candidate RPCs always write to the prepared pools. For Ranked opponents,
// commit only the temporary list via versioned save_room.
function useDraftCandidates(room:Room,team:Team){
 if(!isRankedEnemy(room.state,team))return false;
 if(room.state.phase!=='live')throw Error('Enemy candidates are entered during the draft');
 return true;
}
export async function setCandidates(room:Room,team:Team,role:Role,pool:string[]):Promise<Room>{
 validatePool(pool);
 if(useDraftCandidates(room,team)||!supabase)return saveRoom(room,setRolePool(room.state,team,role,pool));
 const {data,error}=await supabase.rpc('set_role_candidates',{room_id:room.id,team,role,champion_ids:pool,expected_version:room.version});
 if(error)throw error;if(!data)throw new RoomExpiredError();return data as Room;
}
export function watchRoom(
  id: string,
  receive: (r: Room) => void,
  status: (s: string) => void,
  expired: () => void,
) {
  let active = true;
  const refresh = () =>
    readRoom(id)
      .then(r => { if (active) receive(r); })
      .catch(error => {
        if (!active) return;
        if (error instanceof RoomExpiredError) { active = false; expired(); }
        else status("Reconnecting…");
      });
  if (!supabase) {
    status("Local demo");
    const timer = setInterval(refresh, 20000);
    const sync=(e:StorageEvent)=>{if(e.key==='draftroom-demo')void refresh()};
    window.addEventListener('storage',sync);
    return () => { active = false; clearInterval(timer);window.removeEventListener('storage',sync); };
  }
  const channel = supabase
    .channel(`room:${id}`)
    .on(
      "postgres_changes",
      {
        event: "UPDATE",
        schema: "public",
        table: "rooms",
        filter: `id=eq.${id}`,
      },
      (payload) => {
        if(!active)return;
        const row=payload.new as Room;
        if(row?.id===id&&Number.isInteger(row.version)&&row.state?.dataset)receive(row);
        else void refresh();
      },
    )
    .subscribe((s) => {
      status(s === "SUBSCRIBED" ? "Connected" : s);
      if (s === "SUBSCRIBED") void refresh();
    });
  const timer = setInterval(() => {
    // PostgREST builders are lazy thenables: void alone never sends the RPC.
    void supabase!.rpc("heartbeat", { room_id: id }).then(
      ({ error }) => { if (error && active) status("Reconnecting…"); },
      () => { if (active) status("Reconnecting…"); },
    );
    void refresh();
  }, 20000);
  window.addEventListener("online", refresh);
  return () => {
    active = false;
    clearInterval(timer);
    window.removeEventListener("online", refresh);
    void supabase!.removeChannel(channel);
  };
}
export async function presence(id: string) {
  if (!supabase) return ["local-player"];
  const { data } = await supabase
    .from("room_members")
    .select("user_id,last_seen")
    .eq("room_id", id);
  return (data ?? [])
    .filter((p) => Date.now() - Date.parse(p.last_seen) < 65000)
    .map((p) => p.user_id as string);
}

export async function leaveRoom(room: Pick<Room, 'id'>): Promise<void> {
  if (!supabase) {
    localStorage.removeItem("draftroom-demo");
    return;
  }
  const { error } = await supabase.rpc("leave_room", {
    room_id: room.id,
  });
  if (error) throw error;
}
export async function readSwaps(roomId: string): Promise<RoleSwapRequest[]> {
  if (!supabase)
    return JSON.parse(
      localStorage.getItem(`draftroom-swaps-${roomId}`) ?? "[]",
    ).filter((q:RoleSwapRequest)=>Date.parse(q.expires_at)>Date.now());
  const { data, error } = await supabase
    .from("role_swap_requests")
    .select("*")
    .eq("room_id", roomId)
    .gt("expires_at", new Date().toISOString());
  if (error) throw error;
  return data ?? [];
}
export async function requestRoleSwap(
  room: Room,
  targetId: string,
): Promise<Room> {
  if (!supabase)
    throw Error("Role swaps require a shared room with another player");
  const { data, error } = await supabase.rpc("request_role_swap", {
    room_id: room.id,
    target_id: targetId,
    expected_version: room.version,
  });
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return data as Room;
}
export async function respondRoleSwap(
  room: Room,
  requestId: string,
  accept: boolean,
): Promise<Room> {
  if (!supabase){
    const current=await readRoom(room.id),actor=await identity(),pending=await readSwaps(room.id),q=pending.find(r=>r.id===requestId);
    if(!q)return current;
    if((accept&&actor!==q.target_id)||(!accept&&![q.requester_id,q.target_id].includes(actor)))throw Error('Only the requested player can accept');
    localStorage.setItem(`draftroom-swaps-${room.id}`,JSON.stringify(pending.filter(r=>r.id!==q.id)));
    const state=accept&&matchesRoleSwap(q,current.state) ? current.state.phase==='live'
      ? exchangeLiveRoles(current.state,q.from_role,q.to_role)
      : {...current.state,players:current.state.players.map(p=>p.id===q.requester_id?{...p,role:q.to_role}:p.id===q.target_id?{...p,role:q.from_role}:p)}
      :current.state;
    return saveRoom(current,state);
  }
  const { data, error } = await supabase.rpc("respond_role_swap", {
    room_id: room.id,
    request_id: requestId,
    accept,
  });
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return data as Room;
}

export async function moveLiveRole(room:Room,to:Role):Promise<Room> {
 if(!supabase){
  const current=await readRoom(room.id),actor=await identity();
  if(current.version!==room.version)throw Error('Conflict: room updated. Please try again.');
  const me=current.state.players.find(p=>p.id===actor);
  if(!me?.role||current.state.phase!=='live')throw Error('Choose a role during preparation first');
  if(me.role===to)return current;
  if(reservedForSuggestion(current,me.role,to))throw Error('A swap is already pending');
  const pending=await readSwaps(room.id),picks=await readPickSwaps(room.id);
  if([...pending,...picks].some(q=>[q.from_role,q.to_role].some(r=>r===me.role||r===to)))throw Error('A swap is already pending');
  if(current.state.players.some(p=>p.role===to)){
   const q=makeRoleSwap(current,actor,to);
   localStorage.setItem(`draftroom-swaps-${room.id}`,JSON.stringify([...pending,q]));
   const next={...current,version:current.version+1};localStorage.setItem('draftroom-demo',JSON.stringify(next));return next;
  }
  return saveRoom(current,exchangeLiveRoles(current.state,me.role,to));
 }
 const {data,error}=await supabase.rpc('move_live_role',{room_id:room.id,to_role:to,expected_version:room.version});
 if(error)throw error;return data as Room;
}

export async function addCandidate(
  room: Room,
  playerId: string,
  championId: string,
): Promise<Room> {
  if (!supabase)
    return saveRoom(room, addDraftCandidate(room.state, playerId, championId));
  const { data, error } = await supabase.rpc("add_draft_candidate", {
    room_id: room.id,
    player_id: playerId,
    champion_id: championId,
    expected_version: room.version,
  });
  if (error) throw error;
  if (!data) throw new RoomExpiredError();
  return data as Room;
}


export async function readPickSwaps(roomId:string):Promise<PickSwapRequest[]> {
  if (!supabase) return JSON.parse(localStorage.getItem(`draftroom-pick-swaps-${roomId}`) ?? '[]')
    .filter((r:PickSwapRequest) => Date.parse(r.expires_at)>Date.now());
  const {data,error}=await supabase.from('pick_swap_requests').select('*').eq('room_id',roomId).gt('expires_at',new Date().toISOString());
  if(error) throw error;
  return data ?? [];
}
function reservedForSuggestion(room:Room,from:Role,to:Role){
  return room.suggested_swaps?.some(q=>Date.parse(q.expires_at)>Date.now()&&q.moves.some(m=>[from,to].includes(m.current.role)));
}
export async function movePick(room:Room, team:Team, from:Role, to:Role):Promise<Room> {
  const actor=await identity();
  if (!supabase) {
    const current=await readRoom(room.id);
    if(current.version!==room.version) throw Error('Conflict: room updated. Please try again.');
    if(team==='ally'&&reservedForSuggestion(current,from,to))throw Error('A swap is already pending');
    const [a,b]=pickOwners(current.state,from,to);
    if(team==='ally' && a && b && from!==to) {
      const pending=await readPickSwaps(room.id);
      if(pending.some(q=>[q.from_role,q.to_role].some(r=>r===from||r===to))) throw Error('A champion swap is already pending');
      const request=makePickSwap(current,from,to,actor);
      localStorage.setItem(`draftroom-pick-swaps-${room.id}`,JSON.stringify([...pending,request]));
      const next={...current,version:current.version+1};
      localStorage.setItem('draftroom-demo',JSON.stringify(next));
      return next;
    }
    return saveRoom(current,moveDraftPick(current.state,team,from,to));
  }
  const {data,error}=await supabase.rpc('move_draft_pick',{room_id:room.id,team,from_role:from,to_role:to,expected_version:room.version});
  if(error) throw error;
  return data as Room;
}
export async function respondPickSwap(room:Room, requestId:string, accept:boolean):Promise<Room> {
  if(!supabase) {
    const current=await readRoom(room.id),actor=await identity(),pending=await readPickSwaps(room.id);
    const request=pending.find(r=>r.id===requestId);
    if(!request) return current;
    const nextRequest=approvePickSwap(request,actor,accept);
    const valid=matchesPickSwap(request,current.state);
    const apply=valid && nextRequest?.from_accepted && nextRequest?.to_accepted;
    const rest=pending.filter(r=>r.id!==requestId);
    if(nextRequest && valid && !apply) rest.push(nextRequest);
    localStorage.setItem(`draftroom-pick-swaps-${room.id}`,JSON.stringify(rest));
    const next=apply?trackDraft(current,moveDraftPick(current.state,'ally',request.from_role,request.to_role)):{...current,version:current.version+1};
    localStorage.setItem('draftroom-demo',JSON.stringify(next));
    return next;
  }
  const {data,error}=await supabase.rpc('respond_pick_swap',{room_id:room.id,request_id:requestId,accept});
  if(error) throw error;
  return data as Room;
}

export async function claimRole(room:Room,role:Role|null):Promise<Room>{
 if(!supabase){const next=copyDraftState(room.state),me=next.players.find(p=>p.id==='local-player')!;if(role&&next.players.some(p=>p.role===role&&p.id!==me.id))throw Error('Role already taken');me.role=role;return saveRoom(room,next);}
 const {data,error}=await supabase.rpc('claim_role',{room_id:room.id,new_role:role,expected_version:room.version});if(error)throw error;return data as Room;
}
export async function transferHost(room:Room,target:string):Promise<Room>{
 if(room.host_id!==await identity())throw Error('Only the host can transfer hosting');
 if(!supabase){const current=await readRoom(room.id);if(current.version!==room.version)throw Error('Conflict: room updated');if(!current.state.players.some(p=>p.id===target))throw Error('Choose a room member');const next={...current,suggested_swaps:[],host_id:target,version:current.version+1};localStorage.setItem('draftroom-demo',JSON.stringify(next));return next;}
 const {data,error}=await supabase.rpc('transfer_host',{room_id:room.id,target_id:target,expected_version:room.version});if(error)throw error;return data as Room;
}

export async function setLobbyMode(room:Room,mode:LobbyMode):Promise<Room>{
 if(room.host_id!==await identity())throw Error('Only the host can choose the draft mode');
 if(!supabase)return saveRoom(room,selectLobbyMode(room.state,mode));
 const {data,error}=await supabase.rpc('set_lobby_mode',{room_id:room.id,expected_version:room.version,mode});
 if(error)throw error;if(!data)throw new RoomExpiredError();return data;
}

export type SuggestionCommand = {offer:SwapOffer} | {requestId:string;accept:boolean};
export async function suggestedSwap(room:Room, command:SuggestionCommand):Promise<Room>{
  if (supabase) {
    const {data,error}='offer' in command
      ? await supabase.rpc('propose_suggested_swap',{room_id:room.id,expected_version:room.version,offer:command.offer})
      : await supabase.rpc('respond_suggested_swap',{room_id:room.id,request_id:command.requestId,accept:command.accept});
    if(error?.code==='PGRST202')throw Error('Suggested swap actions require the Room database update.');
    if(error)throw error;
    return data as Room;
  }
  const actor=await identity();
  async function write(){
    const current=await readRoom(room.id);
    if('offer' in command){
      if(current.version!==room.version)throw Error('Conflict: room updated. Please try again.');
      if(command.offer.team==='ally'){
        const reserved=[...await readSwaps(room.id),...await readPickSwaps(room.id)];
        if(command.offer.moves.some(m=>reserved.some(q=>[q.from_role,q.to_role].includes(m.current.role))))
          throw Error('A swap is already pending');
      }
    }
    const next='offer' in command?localOffer(current,actor,command.offer):localReply(current,actor,command.requestId,command.accept);
    localStorage.setItem('draftroom-demo',JSON.stringify(next));
    return next;
  }
  return navigator.locks?navigator.locks.request('draftroom-swap-'+room.id,write):write();
}
