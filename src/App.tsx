import {suggestedSwap,type SuggestionCommand} from './lib/rooms';
import { useProjection } from './projection/useProjection';
import { currentRoomKey, forgetCurrentRoom, readShortcut } from './lib/currentRoom';
import {useConfirmation} from './components/Modal';
import {historyKey} from './components/keyboard';
import { Brand, Icon } from './components/Visual';
import HomePage from './pages/HomePage';
import BoardPopover from './components/BoardPopover';
import './scouting.css';
import {mergeRoomStatistics,acceptRoomUpdate} from './data/shared';
import {copyDraftState} from './domain/stateCopy';
import AccountPanel from './components/AccountPanel';
import GuideLink from './components/GuideLink';
import InvitationButton from './components/InvitationButton';
import RoomData from './components/RoomData';
import {importScouting} from './lib/scouting';
import type {LibraryPlayer,ScoutTeam} from './domain/types';
import {savedInvitation,rememberInvitation,forgetInvitation} from './lib/invitations';
import {readAccount,signOutAccount,saveRoomPool,type Account} from './lib/accounts';
import {startDraft} from './domain/progression';
import type {LobbyMode} from './domain/progression';
import {setLobbyMode} from './lib/rooms';
import Participants from "./components/Participants";
import ScreenshotImport from './components/ScreenshotImport';
import {importRoomScreenshot} from './lib/rooms';
import type {ScreenshotAdditions} from './domain/screenshot';
import PickSwapPrompt from "./components/PickSwapPrompt";
import SwapPrompt from "./components/SwapPrompt";
import {rolePool} from "./domain/rolePools";
import { roleName } from "./domain/roles";
import { errorMessage, RoomExpiredError } from "./lib/errors";
import SetupPage from "./pages/SetupPage";
import DraftPage from "./pages/DraftPage";
import "./pages/lobby.css";
import RoomCatalogue from "./components/RoomCatalogue";
import { lazy, Suspense, useEffect, useState, useRef, type SetStateAction } from "react";
import {
  type Room,
  type Role,
  type State,
  type Team,
  type RoleSwapRequest,
  type PickSwapRequest,
} from "./domain/types";

import { record } from "./domain/state";

import {
  previewRoomStatistics,hydrateRoomStatistics,
  createRoom,
  clearDraft,
  controlDraft,
  claimRole,transferHost,
  joinRoom,
  readRoom,
  saveRoom,
  watchRoom,
  identity,
  presence,
  supabase,
  leaveRoom,
  resolveRoom,
  readSwaps,
  requestRoleSwap,
  respondRoleSwap,
  setCandidates,

  clearStatisticsCache,
  updateRoomStatistics,
  movePick,
  readPickSwaps,
  respondPickSwap,
  moveLiveRole,
} from "./lib/rooms";
export type Picker =
  | {kind:'pick';team:Team;role:Role;expected:string|null}
  | {kind:'candidates';team:Team;role:Role}
  | {kind:'ban';team:Team;slot:number}
  | {kind:'bans';team:Team;target?:{slot:number;id:string|null}};
const ScoutingLibrary=lazy(()=>import('./components/ScoutingLibrary').then(m=>({default:m.ScoutingLibrary})));
const ScoutImportPicker=lazy(()=>import('./components/library/ImportPicker'));
const libraryPage=/^\/library\/?$/.test(location.pathname);
export default function App() {
  const [libraryRequested,setLibraryRequested]=useState(false),[scoutPicker,setScoutPicker]=useState<{team:Team;role:Role|null}|null>(null);
  const [settings,setSettings]=useState(false);
  const [account,setAccount]=useState<Account|null>(null),[accountOpen,setAccountOpen]=useState(false);
  const [room, setRoomState] = useState<Room | null>(null),
    [uid, setUid] = useState(""),
    [nickname, setNickname] = useState(""),
    [error, setError] = useState(""),
    [sync, setSync] = useState("Not connected"),
    [busy, setBusy] = useState(false),
    [picker, setPicker] = useState<Picker | null>(null),
    [swaps, setSwaps] = useState<RoleSwapRequest[]>([]),
    [pickSwaps, setPickSwaps] = useState<PickSwapRequest[]>([]),
    [online, setOnline] = useState<string[]>([]);
  function setRoom(action:SetStateAction<Room|null>){
    setRoomState(current=>{const next=acceptRoomUpdate(current,typeof action==='function'?action(current):action);return next===current?current:next?previewRoomStatistics(next):null;});
  }
  useEffect(()=>{
    if(!room?.state.dataset.snapshotId)return;
    let active=true,retry:ReturnType<typeof setTimeout>|undefined;
    const apply=(loaded:Room)=>{if(active)setRoomState(current=>mergeRoomStatistics(current,loaded));};
    const load=()=>{void hydrateRoomStatistics(room,apply).then(apply).catch(()=>{if(active)retry=setTimeout(load,5000);});};
    load();return()=>{active=false;clearTimeout(retry);};
  },[room?.id,room?.version,room?.state.dataset.snapshotId]);
  const authView=useRef({room,uid,accountOpen});authView.current={room,uid,accountOpen};
  const clearLatest=useRef(()=>{});clearLatest.current=clearRoom;
  useEffect(()=>{
    if(!supabase)return;
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      if(event==='INITIAL_SESSION'||event==='TOKEN_REFRESHED')return;
      const current=authView.current,next=session?.user.id??'';
      if(current.room&&next!==current.uid){clearLatest.current();setAccount(null);setUid(next);setError('Your sign-in changed. Reopen the room from its invitation.');return;}
      if(!current.room){setUid(next);if(!session||session.user.is_anonymous)setAccount(null);else if(!current.accountOpen)setTimeout(()=>{void readAccount().then(value=>{setAccount(value);if(value?.profile?.display_name)setNickname(value.profile.display_name);}).catch(e=>setError(errorMessage(e)));},0);}
    });return()=>subscription.unsubscribe();
  },[]);
  const [invite, setInvite] = useState(() => location.pathname.startsWith('/rooms/')?location.hash.slice(1):'');
  const [inviteRoom, setInviteRoom] = useState(
    () => location.pathname.match(/^\/rooms\/([^/]+)/)?.[1] ?? null,
  );
  const bootstrapStarted=useRef(false),autoJoinAttempt=useRef<string|null>(null);
  const [initializing,setInitializing]=useState(true);
  useEffect(() => {
    if(bootstrapStarted.current)return;
    bootstrapStarted.current=true;
    void run(async () => {
      setUid(await identity());
      const signed=await readAccount();setAccount(signed);if(signed?.profile?.display_name)setNickname(signed.profile.display_name);if(signed?.profile?.onboarding_complete===false)setAccountOpen(true);
      if(libraryPage){if(!signed&&supabase)setAccountOpen(true);return;}
      // Only an explicit room URL opens a board. Home offers a return link.
      if (inviteRoom) {
        try {
          setRoom(await resolveRoom(inviteRoom));
        } catch (e) {
          if (e instanceof RoomExpiredError) {
            // Missing local demo data confirms expiry. Server-side RLS can
            // also hide valid rooms from non-members: joining validates those invitations.
            if(!supabase||!invite)expireRoom();
          } else throw e;
        }
      }
    }).finally(()=>setInitializing(false));
  }, []);
  useEffect(()=>{
    if(!account){autoJoinAttempt.current=null;return;}
    const name=account.profile?.display_name.trim();
    if(initializing||busy||room||accountOpen||account.id!==uid||!inviteRoom||!invite||!name||account.profile?.onboarding_complete===false)return;
    const attempt=JSON.stringify([account.id,inviteRoom,invite]);
    if(autoJoinAttempt.current===attempt)return;
    autoJoinAttempt.current=attempt;
    // One attempt per invitation, including under StrictMode. Recoverable
    // failures keep manual retry; expired rooms use the existing expiry flow.
    void run(async()=>setRoom(await joinRoom(inviteRoom,invite,name)));
  },[initializing,busy,uid,room?.id,account?.id,account?.profile?.display_name,account?.profile?.onboarding_complete,accountOpen,inviteRoom,invite]);
  useEffect(() => {
    if (!room) return;
    localStorage.setItem(currentRoomKey, room.slug);
    const stop = watchRoom(
      room.id,
      (r) =>
        setRoom((old) =>
          old && r.id === old.id && r.version > old.version ? r : old,
        ),
      setSync,
      expireRoom,
    );
    const update = () => presence(room.id).then(setOnline);
    void update();
    const t = setInterval(update, 15000);
    return () => {
      stop();
      clearInterval(t);
    };
  }, [room?.id]);
  useEffect(()=>{
    if(!room||!uid)return;
    const token=invite||savedInvitation(uid,room.slug);
    if(token){rememberInvitation(uid,room.slug,token);if(!invite)setInvite(token);}
  },[room?.id,uid,invite]);
  useEffect(() => {
    setPicker(null);
    setScoutPicker(null);
  }, [room?.id,room?.state.phase,room?.state.draftStep,
    room?.state.phase==='live'&&room.state.players.map(p=>`${p.id}:${p.role}`).join('|')]);
  useEffect(() => {
    if (!room) return;
    const path = `/rooms/${room.slug}/${room.state.phase === "setup" ? "setup" : "draft"}${invite ? "#" + invite : ""}`;
    history.replaceState(null, "", path);
    document.title = `${room.name} | ${room.state.phase === "setup" ? "Lobby" : "Draft"}`;
  }, [room?.id, room?.state.phase, invite]);
  useEffect(() => {
    if (!room) {setSwaps([]);return;}
    let active = true;
    const refresh = () =>
      readSwaps(room.id)
        .then((data) => {
          if (active) setSwaps(current=>JSON.stringify(current)===JSON.stringify(data)?current:data);
        })
        .catch(() => {
          if (active) setSwaps(current=>current.length?[]:current);
        });
    void refresh();
    return () => {
      active = false;
    };
  }, [room?.id, room?.version, room?.state.phase]);
  useEffect(() => {
    if (!room) return;
    const timers = swaps
      .filter((r) => r.requester_id === uid || r.target_id === uid)
      .map((request) =>
        setTimeout(
          () => {
            setSwaps((current) => current.filter((r) => r.id !== request.id));
            void respondRoleSwap(room, request.id, false)
              .then((next) =>
                setRoom((current) =>
                  current &&
                  current.id === next.id &&
                  next.version >= current.version
                    ? next
                    : current,
                ),
              )
              .catch(() => {});
          },
          Math.max(0, Date.parse(request.expires_at) - Date.now()),
        ),
      );
    return () => timers.forEach(clearTimeout);
  }, [swaps, uid, room?.id]);
  useEffect(() => {
    if (!room || room.state.phase !== 'live') {setPickSwaps([]);return;}
    let active=true;
    const refresh=()=>readPickSwaps(room.id).then(requests=>{if(active)setPickSwaps(current=>JSON.stringify(current)===JSON.stringify(requests)?current:requests);}).catch(()=>{if(active)setPickSwaps(current=>current.length?[]:current);});
    void refresh();
    return()=>{active=false;};
  },[room?.id,room?.version,room?.state.phase]);
  useEffect(()=>{
    const pending=[...swaps,...pickSwaps];if(!pending.length)return;
    const expires=Math.min(...pending.map(p=>Date.parse(p.expires_at)));
    const timer=setTimeout(()=>{
      const alive=(p:{expires_at:string})=>Date.parse(p.expires_at)>Date.now();
      setSwaps(current=>current.some(p=>!alive(p))?current.filter(alive):current);
      setPickSwaps(current=>current.some(p=>!alive(p))?current.filter(alive):current);
    },Math.max(0,expires-Date.now())+5);
    return()=>clearTimeout(timer);
  },[swaps,pickSwaps]);
  async function championMove(team:Team, from:Role, to:Role) {
    if (!room || busy) return;
    await run(async()=>{
      try {setRoom(await movePick(room,team,from,to));}
      catch(e){setRoom(await readRoom(room.id));throw e;}
    });
  }
  async function roleMove(to:Role){
    if(!room||busy)return;
    await run(async()=>{try{setRoom(await moveLiveRole(room,to));}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  async function championSwapReply(requestId:string,accept:boolean) {
    if(!room || busy) return;
    await run(async()=>{
      try {setRoom(await respondPickSwap(room,requestId,accept));}
      catch(e){setRoom(await readRoom(room.id));throw e;}
    });
  }
  async function swapAction(targetOrRequest: string, accept?: boolean) {
    if (!room) return;
    await run(async () => {
      try {
        setRoom(
          accept === undefined
            ? await requestRoleSwap(room, targetOrRequest)
            : await respondRoleSwap(room, targetOrRequest, accept),
        );
      } catch (e) {
        setRoom(await readRoom(room.id));
        throw e;
      }
    });
  }
  async function run(fn: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      if (e instanceof RoomExpiredError) expireRoom();
      else setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function change(fn: (s: State) => State) {
    if (!room || busy) return;
    await run(async () => {
      try {
        setRoom(await saveRoom(room, fn(copyDraftState(room.state))));
      } catch (e) {
        setRoom(await readRoom(room.id));
        throw e;
      }
    });
  }
  async function screenshotImport(additions:ScreenshotAdditions,version:number){
    if(!room||busy)return;
    if(room.version!==version)throw Error('The room changed. Try importing again.');
    setBusy(true);
    try{setRoom(await importRoomScreenshot(room,additions));setPicker(null);setSwaps([]);setPickSwaps([]);}
    catch(e){setRoom(await readRoom(room.id));throw Error(errorMessage(e));}
    finally{setBusy(false);}
  }
  async function refreshAccount(next:Account){setAccount(next);setUid(next.id);if(next.profile?.display_name)setNickname(next.profile.display_name);}
  async function takeRole(role:Role|null){if(!room||busy)return;await run(async()=>{try{setRoom(await claimRole(room,role));}catch(e){setRoom(await readRoom(room.id));throw e;}});}
  const [ask,confirmation]=useConfirmation(JSON.stringify([room?.id,room?.version,room?.host_id,uid,account?.profile?.version,busy]));
  const [askReplace,replaceConfirmation]=useConfirmation(uid);
  const [savedNotice,notice]=useState('');
  useEffect(()=>{
    if(!savedNotice)return;
    const timer=setTimeout(()=>notice(''),2800);
    return ()=>clearTimeout(timer);
  },[savedNotice]);
  async function handOver(target:string){
    if(!room||busy||room.host_id!==uid)return;
    const name=room.state.players.find(p=>p.id===target)?.name;
    if(!name||!await ask({title:'Transfer host to '+name+'?',message:'You will stay in the room and lose host controls.',action:'Transfer host'}))return;
    await run(async()=>{try{setRoom(await transferHost(room,target));}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  async function savePersonal(role:Role){
    if(!room||!account||busy)return;
    const me=room.state.players.find(p=>p.id===uid&&p.role===role);
    if(!me||!await ask({title:'Replace your '+roleName(role)+' pool?',message:'These candidates will replace your saved pool for this role. Your other roles will stay unchanged.',action:'Replace pool'}))return;
    await run(async()=>{
      const current=await readRoom(room.id);
      if(room.version!==current.version){setRoom(current);throw Error('The room changed. Review your pool and try again.');}
      const profile=await saveRoomPool(role,rolePool(room.state,'ally',role),me.name,account.profile?.version??0);
      setAccount({...account,profile});notice('Personal pool saved');
    });
  }
  function openLibrary(){if(!supabase||account&&account.profile?.onboarding_complete!==false)location.assign("/library");else{setLibraryRequested(true);setAccountOpen(true);}}
  useEffect(()=>{if(!libraryRequested||accountOpen)return;if(account&&account.profile?.onboarding_complete!==false)location.assign("/library");setLibraryRequested(false);},[libraryRequested,accountOpen,account?.id,account?.profile?.onboarding_complete]);
  async function loadScouting(target:{team:Team;role:Role|null},entry:LibraryPlayer|ScoutTeam|null){
    if(!room||busy)return;
    await run(async()=>{try{setRoom(await importScouting(room,target.team,target.role,entry));setScoutPicker(null);}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  async function chooseMode(mode:LobbyMode){if(!room||busy)return;await run(async()=>{try{setRoom(await setLobbyMode(room,mode));}catch(e){setRoom(await readRoom(room.id));throw e;}});}
  async function historyAction(action:'undo'|'redo'|'lobby'){
    if(!room||busy)return;
    if(action==='lobby'){
      const {picks,bans,draftStep}=room.state;
      const hasChoices=picks.ally.length||picks.enemy.length||bans.ally.some(Boolean)||bans.enemy.some(Boolean);
      if((hasChoices||draftStep||room.undo_count||room.redo_count)&&
        !await ask({title:'Back to lobby?',message:'Picks, bans and shared draft history will be cleared for everyone. Players, profiles and pools will be kept.',action:'Back to lobby',danger:true}))return;
    }
    await run(async()=>{try{setRoom(await controlDraft(room,action));setPicker(null);setSwaps([]);setPickSwaps([]);}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  async function refreshData(){
    if(!room||busy||room.host_id!==uid)return;
    await run(async()=>{
      try{
        const next=await updateRoomStatistics(room);
        setRoom(current=>current&&current.id===next.id&&next.version>=current.version?next:current);
        setPicker(null);
      }
      catch(e){setRoom(await readRoom(room.id));throw e;}
    });
  }
  useEffect(()=>{
    function shortcut(e:KeyboardEvent){
      if(!room||room.state.phase!=='live'||room.host_id!==uid||busy||picker)return;
      const action=historyKey(e);
      if(action){e.preventDefault();if(action==='undo'?room.undo_count:room.redo_count)void historyAction(action);}
    }
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  },[room,uid,busy,picker]);
  const state = room?.state,
    host = room?.host_id === uid,
    readOnly=!!room&&!room.state.players.find(p=>p.id===uid)?.role&&!host;
  const projection=useProjection(state?.phase==='live'?state:undefined);
  // Preserve local search across unrelated roster and side updates.
  useEffect(()=>{
    if(picker&&(readOnly||state?.phase!=='live'&&picker.kind!=='candidates'))setPicker(null);
    if(state?.phase!=='setup')return;
    const ranked=state.draftMode==='ranked'&&!state.openDraft;
    if(picker&&ranked&&picker.team==='enemy')setPicker(null);
    if(scoutPicker&&(!host||ranked&&scoutPicker.team==='enemy'))setScoutPicker(null);
  },[state?.phase,state?.draftMode,state?.openDraft,host,readOnly,picker,scoutPicker]);
  function expireRoom() {
    clearRoom();
    setError(new RoomExpiredError().message);
  }
  function clearRoom() {
    const slug = room?.slug ?? inviteRoom;
    if (slug) forgetCurrentRoom(slug);
    if (room) {
      forgetInvitation(uid,room.slug);
      localStorage.removeItem(`draftroom-swaps-${room.id}`);
      localStorage.removeItem(`draftroom-pick-swaps-${room.id}`);
    }
    setRoom(null);
    setPicker(null);
    setInvite("");
    setInviteRoom(null);
    setSwaps([]);
    setPickSwaps([]);
    setOnline([]);
    clearStatisticsCache();
    document.title = "Draftroom";
    setSync("Not connected");
    history.replaceState(null, "", "/");

  }
  async function exitRoom() {
    if (!room || busy || !await ask({title:'Leave room?',message:'You will leave this room. Other participants can continue drafting.',action:'Leave room'})) return;
    await run(async () => {
      await leaveRoom(room);
      clearRoom();
    });
  }
  async function updateCandidates(team:Team,role:Role,pool:string[]){
    if(!room||busy)return;
    await run(async()=>{try{setRoom(await setCandidates(room,team,role,pool));}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  const [,refreshExpiry]=useState(0);
  const offers=(room?.suggested_swaps??[]).filter(q=>Date.parse(q.expires_at)>Date.now());
  const expires=Math.min(...offers.map(q=>Date.parse(q.expires_at)));
  useEffect(()=>{
    if(!Number.isFinite(expires))return;
    const timer=setTimeout(()=>refreshExpiry(n=>n+1),Math.max(0,expires-Date.now())+5);
    return ()=>clearTimeout(timer);
  },[expires]);
  const request=offers.find(q=>q.required.includes(uid))??offers.find(q=>q.author===uid);
  async function sendSuggestion(command:SuggestionCommand){
    if(!room||busy)return;
    await run(async()=>{try{setRoom(await suggestedSwap(room,command))}
      catch(e){setRoom(await readRoom(room.id));throw e}});
  }
  const pendingRoles=new Set([...pickSwaps,...swaps.filter(q=>q.phase==='live')].flatMap(r=>[r.from_role,r.to_role]));
  for(const q of offers)for(const m of q.moves)pendingRoles.add(m.current.role);
  const pickerSaving=useRef(false);
  async function commitPicker(write:()=>Promise<Room>){
    if(busy||!room||pickerSaving.current)return false;
    pickerSaving.current=true;
    let saved=false;
    try {
      await run(async()=>{
        try{setRoom(await write());saved=true;}
        catch(e){setRoom(await readRoom(room.id));throw e;}
      });
      return saved;
    } finally { pickerSaving.current=false; }
  }
  const entryName=account?account.profile?.display_name??'':nickname;
  const needsPoolSetup=account?.profile?.onboarding_complete===false;
  const scoutOrigin=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    if(!busy&&!scoutPicker&&scoutOrigin.current){
      scoutOrigin.current.focus({preventScroll:true});
      scoutOrigin.current=null;
    }
  },[scoutPicker,busy]);
  const pickerOrigin=useRef<HTMLElement|null>(null);
  const pickSlot=useRef<HTMLElement|null>(null);
  useEffect(()=>{
    if(!busy&&!picker&&pickerOrigin.current){
      // The empty slot button is replaced when a pick succeeds.
      const origin=pickerOrigin.current.isConnected?pickerOrigin.current:pickSlot.current?.querySelector<HTMLElement>('.champion-choice');
      origin?.focus({preventScroll:true});
      pickSlot.current=null;
      pickerOrigin.current=null;
    }
  },[picker,busy]);
  const accountPanel = accountOpen && (
    <AccountPanel
      library={libraryPage || libraryRequested}
      account={account}
      onChange={next => void refreshAccount(next)}
      settings={settings}
      onClose={() => { setSettings(false); setAccountOpen(false); }}
    />
  );
  if(libraryPage){
    if(initializing)return <main role="status">Opening library…</main>;
    if(supabase&&(!account||accountOpen||account.profile?.onboarding_complete===false))return <main>
      <a href="/">← Home</a> {error&&<p role="alert">{error}</p>}
      <button onClick={()=>setAccountOpen(true)}>Sign in to open your library</button>
      {accountPanel}
    </main>;
    return <Suspense fallback={<main role="status">Loading library…</main>}><ScoutingLibrary key={account?.id} onClose={()=>location.assign('/')}/></Suspense>;
  }
  if (!room) {
    function enter() {
      const name = entryName.trim();
      if (busy || !name || needsPoolSetup) return;
      void run(async () => {
        if (inviteRoom) {
          setRoom(await joinRoom(inviteRoom, invite, name));
          return;
        }
        const slug = localStorage.getItem(currentRoomKey);
        const previous = slug ? await readShortcut(slug) : null;
        if (previous && !await askReplace({
          title: 'Leave ' + previous.name + '?',
          message: 'Creating a new room will leave the current one. If you are the last participant, the room and its draft will be deleted.',
          action: 'Leave and create room',
          danger: true,
        })) return;
        if (localStorage.getItem(currentRoomKey) !== slug) throw Error('Your active room changed. Please try again.');

        // Keep the old room if creation fails. Local demo creation replaces its one stored board.
        const result = await createRoom(name);
        if (previous && supabase) {
          try {
            await leaveRoom(previous);
            forgetInvitation(uid, previous.slug);
          } catch {
            setError('New room created. Could not confirm departure from ' + previous.name + '.');
          }
        }
        setRoom(result.room);
        setInvite(result.token);
        if (result.token) history.replaceState(null, "", "/rooms/" + result.room.slug + "/setup#" + result.token);
      });
    }
    return (
      <>
        <HomePage
          account={account}
          local={!supabase}
          busy={busy || initializing}
          joining={!!inviteRoom}
          name={entryName}
          setName={setNickname}
          enter={enter}
          library={openLibrary}
          error={error}
          dismiss={() => setError('')}
          profile={(settings = false) => { setSettings(settings); setAccountOpen(true); }}
          signOut={() => void run(async () => {
            await signOutAccount();
            setAccount(null);
            setUid(await identity());
            setNickname('');
          })}
        />
        {accountPanel}
        {replaceConfirmation}
      </>
    );
  }
  const live = state?.phase === 'live';
  const me=state?.players.find(p=>p.id===uid);
  return (
    <div className={live?"app compact":"app compact lobby"}>
      <header>
        <a className="brand" aria-label="Draftroom" href="/"><Brand /></a>
        {state&&<div className="session">
          <h1 aria-label={room.name} data-hint={room.name}>{room.name}</h1>
          <RoomData key={room.id} room={room} host={host} busy={busy} onUpdate={()=>void refreshData()}/>
          {supabase&&<InvitationButton key={room.id} room={room} uid={uid} token={invite} onToken={setInvite}/>}
          <BoardPopover className="board-roster" title="Participants" label={<><Icon name="users"/>{state.players.length}<span className="compact-label">{state.players.length===1?' participant':' participants'}</span></>}>
            <Participants showRoles
            players={state!.players}
            hostId={room.host_id} uid={uid} busy={busy} onTransfer={id=>void handOver(id)} onObserve={()=>void takeRole(null)}
            online={online}
          />
          </BoardPopover>
          <span className="connection" data-hint={sync}>
            <i className={supabase ? "dot" : "dot amber"} />
            <span className={sync==='Connected'?'sr-only':''}>{sync}</span>
          </span>
          <span className="session-user" data-hint={me?.name}>{me?.name}</span>
          {host&&<b className="host-badge">HOST</b>}
          {readOnly&&<span className="watching" data-hint="Take a free role to participate">Observing</span>}
          <GuideLink article={live?'pick':'room'}/>
          <button className="leave-room" data-hint="Leave this room while others continue drafting" disabled={busy} onClick={() => void exitRoom()}>
                <Icon name="leave"/> <span className="compact-label">Leave room</span>
              </button>
        </div>}
      </header>
        <main>
          {state!.phase === "setup" ? (
            <SetupPage
              chooseMode={mode=>void chooseMode(mode)}
              start={()=>void change(s=>record(startDraft(s),"Draft started"))}
              observe={()=>void takeRole(null)}
              state={state!}
              uid={uid}
              host={host} readOnly={readOnly}
              hostId={room.host_id}
              busy={busy}
              online={online}
              swaps={swaps}
              requestSwap={(id) => void swapAction(id)}
              change={change} claimRole={role=>void takeRole(role)} onSavePool={account?role=>void savePersonal(role):undefined}
              editPool={(team,role) => {
                pickerOrigin.current=document.activeElement as HTMLElement;
                setError('');
                setPicker({kind:"candidates",team,role});
              }}
              updatePool={(team,role,pool)=>void updateCandidates(team,role,pool)}
              canImport={!!account||!supabase} importProfiles={(team,role)=>{
                scoutOrigin.current=document.activeElement as HTMLElement;
                setScoutPicker({team,role});
              }} removeProfile={(team,role)=>void loadScouting({team,role},null)}
            />
          ) : (
            <DraftPage view={projection} onObserve={()=>void takeRole(null)}
              screenshot={host&&
                state!.openDraft&&<ScreenshotImport key={room.id} state={state!} version={room.version} busy={busy} onImport={screenshotImport}/>}
              tools={host&&<>
                <button data-hint="Clear all picks and bans, keeping roles, candidate lists and the current mode" disabled={busy} onClick={()=>void run(async()=>{
                try{setRoom(await clearDraft(room));setPicker(null);setSwaps([]);setPickSwaps([]);}catch(e){setRoom(await readRoom(room.id));throw e;}
              })}><Icon name="reset"/>Reset draft</button>
                <button data-hint="Return everyone to the lobby and clear picks, bans and draft history. Keep roles, profiles and pools" disabled={busy} onClick={()=>void historyAction('lobby')}><Icon name="back"/>Back to lobby</button>
              </>}
              version={room.version}
              state={state!}
              uid={uid}
              host={host} hostId={room.host_id} readOnly={readOnly}
              busy={busy}
              change={change}
              setPicker={next=>{
                pickerOrigin.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
                pickSlot.current=pickerOrigin.current?.closest<HTMLElement>('.primary-pick')??null;
                setError('');
                setPicker(next);
              }}
              undoCount={room.undo_count??0} redoCount={room.redo_count??0} onHistory={action=>void historyAction(action)}
              claimRole={role=>void takeRole(role)} onSavePool={account?role=>void savePersonal(role):undefined}
              swapRequest={request&&{request,respond:accept=>void sendSuggestion({requestId:request.id,accept})}}
              onOffer={offer=>void sendSuggestion({offer})}
              onMove={championMove}
              onRoleMove={roleMove}
              pendingRoles={pendingRoles}
            />
          )}
        </main>
      {state &&
        swaps
          .filter((r) => (r.phase??'setup')===state.phase&&(r.target_id === uid || r.requester_id === uid))
          .slice(0, 1)
          .map((request) => (
            <SwapPrompt
              key={request.id}
              request={request}
              name={
                state.players.find(
                  (p) =>
                    p.id ===
                    (request.requester_id === uid
                      ? request.target_id
                      : request.requester_id),
                )?.name ?? "Player"
              }
              outgoing={request.requester_id === uid}
              busy={busy}
              onRespond={(accept) => void swapAction(request.id, accept)}
            />
          ))}
      {state?.phase === 'live' && pickSwaps.filter(r=>[r.requester_id,r.from_player_id,r.to_player_id].includes(uid)).slice(0,1).map(request=>(
        <PickSwapPrompt key={request.id} request={request} state={state} uid={uid} busy={busy} onRespond={accept=>void championSwapReply(request.id,accept)}/>
      ))}
      {(room&&scoutPicker)&&<Suspense fallback={<div className="modal-backdrop"><section className="modal" role="status">Loading players & teams…</section></div>}>
        <ScoutImportPicker {...scoutPicker} roomError={error} state={room.state} busy={busy} onChoose={entry=>void loadScouting(scoutPicker,entry)} onClose={()=>setScoutPicker(null)}/>
      </Suspense>}
      {confirmation}
      {room&&savedNotice&&<div className="dr-notice" role="status">{savedNotice}</div>}
      {error && !scoutPicker && !picker && (
        <div className="error dr-error" role="alert">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {picker&&room&&<RoomCatalogue view={projection} saveRoom={saveRoom} setCandidates={setCandidates} picker={picker} room={room} uid={uid} busy={busy} error={error}
        pendingRoles={pendingRoles} setPicker={next=>setPicker(prev=>prev?next:null)} commit={commitPicker}/>}
    </div>
  );
}
