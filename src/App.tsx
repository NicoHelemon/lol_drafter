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
import {startDraft,chooseBan} from './domain/progression';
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
import { Search, names, Portrait } from "./components/Champions";
import { lazy, Suspense, useEffect, useState, useRef, type SetStateAction } from "react";
import {
  type Room,
  type Role,
  type State,
  type Team,
  type RoleSwapRequest,
  type PickSwapRequest,
} from "./domain/types";
import { unavailable } from "./domain/scoring";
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
  addCandidateForRole,
  clearStatisticsCache,
  updateRoomStatistics,
  movePick,
  readPickSwaps,
  respondPickSwap,
  moveLiveRole,
} from "./lib/rooms";
export type Picker =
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
      const saved = localStorage.getItem("draftroom-current");
      const id = inviteRoom ?? saved;
      if (id) {
        try {
          setRoom(await resolveRoom(id));
        } catch (e) {
          if (e instanceof RoomExpiredError) {
            // Missing local demo data confirms expiry. Server-side RLS can
            // also hide valid rooms from non-members: joining validates those invitations.
            if(!supabase||!inviteRoom||!invite)expireRoom();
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
    localStorage.setItem("draftroom-current", room.slug);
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
  async function handOver(target:string){if(!room||busy)return;const name=room.state.players.find(p=>p.id===target)?.name;if(!name||!confirm(`Make ${name} the host? You will lose host controls.`))return;await run(async()=>{try{setRoom(await transferHost(room,target));}catch(e){setRoom(await readRoom(room.id));throw e;}});}
  async function savePersonal(role:Role){if(!room||!account||busy)return;const me=room.state.players.find(p=>p.id===uid&&p.role===role);if(!me||!confirm(`Save these ${roleName(role)} candidates as your personal ${roleName(role)} pool?`))return;await run(async()=>{const profile=await saveRoomPool(role,rolePool(room.state,'ally',role),me.name);setAccount({...account,profile});setSync('Personal pool saved');});}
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
        !window.confirm('Back to lobby? Picks, bans and shared draft history will be cleared. Players, profiles and pools will be kept.'))return;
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
      if(!room||room.state.phase!=='live'||room.host_id!==uid||busy||picker||e.defaultPrevented||e.isComposing||e.altKey||!e.ctrlKey)return;
      const target=e.target;if(target instanceof HTMLElement&&(target.isContentEditable||target.closest('input,textarea,select,[contenteditable="true"],[role="textbox"],[role="dialog"]')))return;
      const action=e.key.toLowerCase()==='z'&&!e.shiftKey?'undo':e.key.toLowerCase()==='y'&&!e.shiftKey?'redo':null;
      if(action){e.preventDefault();if(action==='undo'?room.undo_count:room.redo_count)void historyAction(action);}
    }
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  },[room,uid,busy,picker]);
  const state = room?.state,
    host = room?.host_id === uid,
    readOnly=!!room&&!room.state.players.find(p=>p.id===uid)?.role&&!host,
    used = state ? unavailable(state) : new Set<string>();
  // Preserve local search across unrelated roster and side updates.
  useEffect(()=>{
    if(state?.phase!=='setup')return;
    const ranked=state.draftMode==='ranked'&&!state.openDraft;
    if(picker&&(readOnly||ranked&&picker.team==='enemy'))setPicker(null);
    if(scoutPicker&&(!host||ranked&&scoutPicker.team==='enemy'))setScoutPicker(null);
  },[state?.phase,state?.draftMode,state?.openDraft,host,readOnly,picker,scoutPicker]);
  function expireRoom() {
    clearRoom();
    setError(new RoomExpiredError().message);
  }
  function clearRoom() {
    localStorage.removeItem("draftroom-current");
    localStorage.removeItem("draftroom-demo");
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
    if (!room || !confirm("Leave this room? Other participants will stay.")) return;
    await run(async () => {
      await leaveRoom(room);
      clearRoom();
    });
  }
  async function updateCandidates(team:Team,role:Role,pool:string[]){
    if(!room||busy)return;
    await run(async()=>{try{setRoom(await setCandidates(room,team,role,pool));}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  async function addCandidateChoice(team:Team,role:Role,id:string){
    if(!room||busy)return;
    await run(async()=>{try{setRoom(await addCandidateForRole(room,team,role,id));}catch(e){setRoom(await readRoom(room.id));throw e;}});
  }
  function choose(id:string){
    if(!picker||!state)return;
    if(picker.kind==='candidates'){
      const pool=rolePool(state,picker.team,picker.role);
      if(!pool.includes(id))void addCandidateChoice(picker.team,picker.role,id);
      return;
    }
    const p=picker;
    const slot=p.kind==='ban'?p.slot:p.target?.slot??state.bans[p.team].indexOf(null);
    if(slot<0)return;
    if(p.kind==='ban')setPicker(null);
    // Open starts at the clicked slot, then fills the remaining gaps.
    else if(p.target)setPicker({kind:'bans',team:p.team});
    void change(s=>record(chooseBan(s,p.team,slot,id),`Banned ${names[id]}`));
  }
  const pickerPool=picker&&state?picker.kind==='candidates'?rolePool(state,picker.team,picker.role):picker.kind==='bans'?state.bans[picker.team].filter((id):id is string=>!!id):[]:[];
  useEffect(()=>{
    if(!state?.openDraft||picker?.kind!=='bans'||busy)return;
    // Close if someone else has changed the slot since the catalogue opened.
    if(picker.target?state.bans[picker.team][picker.target.slot]!==picker.target.id:pickerPool.length===5)
      setPicker(null);
  },[picker,pickerPool.length,state?.openDraft,state?.bans,busy]);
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
  useEffect(()=>{
    if(!busy&&!picker&&pickerOrigin.current){
      pickerOrigin.current.focus({preventScroll:true});
      pickerOrigin.current=null;
    }
  },[picker,busy]);
  useEffect(()=>{
    if(!picker)return;
    // Choosing a champion disables the focused tile, returning focus to body.
    function escape(e:KeyboardEvent){
      if(e.key==='Escape'&&e.target===document.body)setPicker(null);
    }
    window.addEventListener('keydown',escape);
    return ()=>window.removeEventListener('keydown',escape);
  },[picker]);
  if(libraryPage){
    if(initializing)return <main role="status">Opening library…</main>;
    if(supabase&&(!account||accountOpen||account.profile?.onboarding_complete===false))return <main>
      <a href="/">← Home</a> {error&&<p role="alert">{error}</p>}
      <button onClick={()=>setAccountOpen(true)}>Sign in to open your library</button>
      {accountOpen&&<AccountPanel account={account} onChange={next=>void refreshAccount(next)} settings={settings} onClose={()=>{setSettings(false);setAccountOpen(false)}}/>}
    </main>;
    return <Suspense fallback={<main role="status">Loading library…</main>}><ScoutingLibrary key={account?.id} onClose={()=>location.assign('/')}/></Suspense>;
  }
  const live=room&&state?.phase==='live';
  const me=state?.players.find(p=>p.id===uid);
  return (
    <div className={room?(live?"app compact":"app compact lobby"):"app"}>
      <header>
        <a className="brand" href="/">
          ◈{" "}
          <span>
            DRAFT<span className="gold">ROOM</span>
          </span>
        </a>
        {room&&state?<div className="session">
          <h1 aria-label={room.name} title={room.name}>{room.name}</h1>
          {supabase&&<InvitationButton key={room.id} room={room} uid={uid} token={invite} onToken={setInvite}/>}
          <BoardPopover className="board-roster" label={state.players.length+(state.players.length===1?' participant':' participants')}>
            <Participants showRoles
            players={state!.players}
            hostId={room.host_id} uid={uid} busy={busy} onTransfer={id=>void handOver(id)} onObserve={()=>void takeRole(null)}
            online={online}
          />
          </BoardPopover>
          <span className="session-user" title={me?.name}>{me?.name}</span>
          {host&&<b className="host-badge">HOST</b>}
          {readOnly&&<span className="watching" title="Take a free role to participate">Observing</span>}
          <button title="Leave this room personally; the others can continue" disabled={busy} onClick={() => void exitRoom()}>
                Leave room
              </button>
        </div>:<span className="subtitle">LEAGUE OF LEGENDS TEAM DRAFT</span>}
        <div className="header-tools"><GuideLink/><span className="connection">
          <i className={supabase ? "dot" : "dot amber"} />
          {sync}
        </span></div>
      </header>
      {!room ? (
        <main className="welcome">
          <h1>Draftroom</h1>
          <div className="account-home">
            {account?<><span>Signed in as <b>{account.profile?.display_name||'Player'}</b></span>
              <button disabled={busy} onClick={()=>setAccountOpen(true)}>My profile</button>
              <button disabled={busy} onClick={()=>{setSettings(true);setAccountOpen(true)}}>Account settings</button>
              <button disabled={busy} className="account-exit" onClick={()=>void run(async()=>{await signOutAccount();setAccount(null);setUid(await identity());setNickname('');})}>Sign out</button>
              {needsPoolSetup&&<span className="account-setup-hint">Open My profile to finish setup or set up later.</span>}
              {(!account.loginName||!account.hasPassword)&&<span className="account-setup-hint">Finish setting up your login in Account settings.</span>}
            </>:<button title="Optional account to keep your name and champion pools across visits" disabled={busy} onClick={()=>setAccountOpen(true)}>Sign in</button>}
          </div>
          {!account&&<label className="home-display-name">Display name<input maxLength={32} value={nickname} onChange={e=>setNickname(e.target.value)} placeholder="Your name"/></label>}
          <div className="home-menu">
            <button className="card home-navigation-card" disabled={busy||!entryName.trim()||needsPoolSetup} onClick={() =>
                void run(async () => {
                  if (inviteRoom) {
                    setRoom(
                      await joinRoom(inviteRoom, invite, entryName.trim()),
                    );
                  } else {
                    const result = await createRoom(entryName.trim());
                    setRoom(result.room);
                    setInvite(result.token);
                    if (result.token)
                      history.replaceState(
                        null,
                        "",
                        `/rooms/${result.room.slug}/setup#${result.token}`,
                      );
                  }
                })
            }>{inviteRoom?'Join room':'Create room'} <span aria-hidden="true">→</span></button>
            <button className="card home-navigation-card" disabled={busy} onClick={openLibrary}>Library <span aria-hidden="true">→</span></button>
            <a className="card home-navigation-card" href="/analysis">Analyze composition <span aria-hidden="true">→</span></a>
          </div>
          {!supabase&&<p className="muted">Local demo (saved in this browser only)</p>}

        </main>
      ) : (
        <main>
          {state!.phase === "setup" ? (
            <SetupPage
              chooseMode={mode=>void chooseMode(mode)}
              start={()=>void change(s=>record(startDraft(s),"Draft started"))}
              observe={()=>void takeRole(null)}
              dataPanel={<RoomData key={room.id} room={room} host={host} busy={busy} onUpdate={()=>void refreshData()}/>}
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
                setPicker({kind:"candidates",team,role});
              }}
              updatePool={(team,role,pool)=>void updateCandidates(team,role,pool)}
              canImport={!!account||!supabase} importProfiles={(team,role)=>{
                scoutOrigin.current=document.activeElement as HTMLElement;
                setScoutPicker({team,role});
              }} removeProfile={(team,role)=>void loadScouting({team,role},null)}
            />
          ) : (
            <DraftPage onObserve={()=>void takeRole(null)}
              tools={host&&<>
                {state!.openDraft&&<ScreenshotImport key={room.id} state={state!} version={room.version} busy={busy} onImport={screenshotImport}/>}
                <button title="Clear all picks and bans, keeping roles, candidate lists and the current mode" disabled={busy} onClick={()=>void run(async()=>{
                try{setRoom(await clearDraft(room));setPicker(null);setSwaps([]);setPickSwaps([]);}catch(e){setRoom(await readRoom(room.id));throw e;}
              })}>Reset draft</button>
                <button title="Return everyone to the lobby and clear picks, bans and draft history; keep roles, profiles and pools" disabled={busy} onClick={()=>void historyAction('lobby')}>Back to lobby</button>
              </>}
              dataPanel={<RoomData key={room.id} room={room} host={host} busy={busy} onUpdate={()=>void refreshData()}/>}
              version={room.version}
              state={state!}
              uid={uid}
              host={host} hostId={room.host_id} readOnly={readOnly}
              busy={busy}
              change={change}
              setPicker={next=>{
                pickerOrigin.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
                setPicker(next);
              }}
              undoCount={room.undo_count??0} redoCount={room.redo_count??0} onHistory={action=>void historyAction(action)}
              claimRole={role=>void takeRole(role)} onSavePool={account?role=>void savePersonal(role):undefined}
              onMove={championMove}
              onRoleMove={roleMove}
              pendingRoles={new Set([...pickSwaps,...swaps.filter(q=>q.phase==='live')].flatMap(r=>[r.from_role,r.to_role]))}
            />
          )}
        </main>
      )}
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
      {!room&&accountOpen&&<AccountPanel account={account} onChange={next=>void refreshAccount(next)} settings={settings} onClose={()=>{setSettings(false);setAccountOpen(false)}}/> }
      {(room&&scoutPicker)&&<Suspense fallback={<div className="modal-backdrop"><section className="modal" role="status">Loading players & teams…</section></div>}>
        <ScoutImportPicker {...scoutPicker} roomError={error} state={room.state} busy={busy} onChoose={entry=>void loadScouting(scoutPicker,entry)} onClose={()=>setScoutPicker(null)}/>
      </Suspense>}
      {error && !scoutPicker && (
        <div className="error" role="alert">
          {error}
          <button onClick={() => setError("")} aria-label="Dismiss error">
            ×
          </button>
        </div>
      )}
      {picker && (
        <div className="modal-backdrop" onClick={() => setPicker(null)}>
          <section
            className={picker.kind==='candidates'?'modal pool-picker draft-catalogue':'modal draft-catalogue'}
            onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setPicker(null);}}}
            role="dialog" aria-modal="true" aria-label={picker.kind==='candidates'?'Edit candidates':'Choose champion'}
            onClick={e=>e.stopPropagation()}>
            <div className="section-heading">
              <h2>{picker.kind==='candidates'?`${picker.team==='enemy'?'Enemy ':''}${roleName(picker.role)} candidates`:picker.kind==='bans'?picker.target?.id?`Replace ${names[picker.target.id]} ban`:`${picker.team==='ally'?'Ally':'Enemy'} bans (${pickerPool.length}/5)`:'Choose ban'}</h2>
              <button aria-label="Close" onClick={()=>setPicker(null)}>×</button>
            </div>
            {picker.kind!=='ban'&&<div className="pool-tiles">{pickerPool.map(id=><div className="pool-tile" key={id}>
              <Portrait id={id}/><button className="remove-champion" aria-label={`Remove ${names[id]} from ${picker.kind==='bans'?'bans':'pool'}`} disabled={busy}
                onClick={()=>{
                  if(picker.kind==='candidates')return void updateCandidates(picker.team,picker.role,pickerPool.filter(c=>c!==id));
                  if(picker.target)setPicker({kind:'bans',team:picker.team});
                  void change(s=>chooseBan(s,picker.team,s.bans[picker.team].indexOf(id),null));
                }}>×</button>
            </div>)}</div>}
            <Search catalogue={state?.roleCatalogue} initialRole={picker.kind==='candidates'?picker.role:undefined}
              pinned={picker.kind==='candidates'?state?.picks[picker.team].filter(p=>p.role===picker.role).map(p=>p.championId):[]}
              selected={pickerPool}
              blocked={picker.kind==='candidates'?new Set(pickerPool):state?.draftMode==='ranked'&&!state.openDraft?new Set([...state.picks.ally,...state.picks.enemy].map(p=>p.championId).concat(state.bans[picker.team].filter((id):id is string=>!!id))):used}
              resetQueryAfterChoice={!!state?.openDraft&&picker.kind==='bans'}
              disabled={busy||picker.kind==='bans'&&!picker.target&&pickerPool.length===5}
              onChoose={choose}
            />
          </section>
        </div>
      )}
    </div>
  );
}
