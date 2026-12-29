import {Icon} from '../components/Visual';
import BoardPopover from '../components/BoardPopover';
import CompactPool from '../components/CompactPool';
import './compact.css';
import SuggestedPicks from '../components/SuggestedPicks';
import SuggestedSwaps from '../components/SuggestedSwaps';

import {rolePool,directPick} from '../domain/rolePools';
import {draftCandidates} from '../domain/automaticCandidates';
import {teamAdvantage} from '../domain/teamScore';
import {useProjection} from '../projection/useProjection';
import TeamAdvantage from '../components/TeamAdvantage';
import {canPick,canBan,isRankedEnemy} from '../domain/progression';
import {canSelectPick,canRequestPickMove} from '../domain/pickPermissions';
import DraftProgress from '../components/DraftProgress';
import {fitReference,exceptionalFit} from '../domain/exceptionalPicks';
import { useState, useEffect, useMemo, type DragEvent } from 'react';
import {indexPairs} from '../domain/scoring';
import { ROLES, type State, type Team, type Role } from '../domain/types';
import { roleName } from '../domain/roles';
import { RoleIcon } from '../components/RoleIcon';
import { candidates } from '../domain/candidates';
import { record } from '../domain/state';
import { names, Portrait } from '../components/Champions';

import DraftChampion from '../components/DraftChampion';
import TeamSummary from '../components/TeamSummary';
import StatisticsNote from '../components/StatisticsNote';
import type { Picker } from '../App';

// Older rooms and server-side auto-selection still use the original separator.
function historyLabel(entry:string) {
  return entry.replace(/ \u00b7 /g, ': ')
    .replace(/^(Ally team|Enemy team): (\d+) → /, (_, team, id) => `${team}: ${names[id] ?? id} → `)
    .replace(/^(?:Candidate added: (\d+)|Added (\d+) to the pool)$/, (_, oldId, id) => `Added ${names[id ?? oldId] ?? id ?? oldId} to the pool`);
}

interface Props {
  onObserve:()=>void;tools:React.ReactNode;screenshot:React.ReactNode;
  version: number;
  persistPreferences?: boolean;
  state: State; uid: string; host:boolean; hostId:string; busy: boolean;readOnly?:boolean;
  change: (fn: (s: State) => State) => Promise<void>;
  setPicker: (p: Picker) => void;
  onMove: (team: Team, from: Role, to: Role) => Promise<void>;
  onRoleMove:(to:Role)=>Promise<void>;
  onSavePool?:(role:Role)=>void;claimRole:(role:Role)=>void;pendingRoles?: Set<Role>;undoCount:number;redoCount:number;onHistory:(action:'undo'|'redo')=>void;
}
type DragPick = { team: Team; role: Role; championId: string };
export default function DraftPage({ onObserve,tools,screenshot,persistPreferences=true,version,state, uid, host, hostId, busy,readOnly=false,claimRole,onSavePool, change, setPicker, onMove,onRoleMove,undoCount,redoCount,onHistory, pendingRoles = new Set() }: Props) {
  const associatedPlayers = new Map(state.players.map(player => [player.role, player]));
  const pairIndex=useMemo(()=>indexPairs(state.dataset.pairs),[state.dataset.pairs]);
  const [prioritizeFit,setPrioritizeFit]=useState(()=>{try{return !persistPreferences||localStorage.getItem('draftroom-show-best-fits')!=='false';}catch{return true;}});
  const view=useProjection(state);
  const cells=useMemo(()=>new Map(ROLES.flatMap(role=>(['ally','enemy'] as Team[]).map(team=>{
    const slot=view.projection?.slots[ROLES.indexOf(role)+(team==='ally'?0:5)];
    const generated=slot?{pool:rolePool(state,team,role),bestFits:[]}:draftCandidates(state,team,role,prioritizeFit,pairIndex);
    return [`${team}:${role}`,{...generated,slot,options:candidates(generated.pool,role,team,state,names,pairIndex),reference:slot?undefined:fitReference(role,team,state,pairIndex)}] as const;
  }))),[state,prioritizeFit,pairIndex,view.projection]);
  const evaluation=useMemo(()=>teamAdvantage(state,pairIndex),[state,pairIndex]);
  const [activeTooltip,setActiveTooltip] = useState<string|null>(null);
  const [dragged, setDragged] = useState<DragPick | null>(null), [over, setOver] = useState<string | null>(null);
  const [roleDrag,setRoleDrag]=useState<Role|null>(null),[roleOver,setRoleOver]=useState<Role|null>(null);
  const myRole=state.players.find(p=>p.id===uid)?.role;
  useEffect(()=>{if(roleDrag&&roleDrag!==myRole){setRoleDrag(null);setRoleOver(null);}},[myRole,roleDrag]);
  useEffect(() => {
    if (dragged && !state.picks[dragged.team].some(p => p.role === dragged.role && p.championId === dragged.championId)) {
      setDragged(null); setOver(null);
    }
  }, [state.picks, dragged]);
  useEffect(() => {
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setActiveTooltip(null); setDragged(null); setOver(null);setRoleDrag(null);setRoleOver(null); }
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, []);
  const blockedRole = (team: Team, role: Role) => readOnly||team === 'ally' && pendingRoles.has(role);
  const canMove = (team:Team,from:Role,to:Role) => !busy && from !== to
    && !blockedRole(team,from) && !blockedRole(team,to)
    && canRequestPickMove(state,uid,host,team,from,to);
  const canDrop = (team: Team, role: Role) => !!dragged && dragged.team === team && canMove(team,dragged.role,role)
    && state.picks[team].some(p => p.role === dragged.role && p.championId === dragged.championId);
  function finish(team: Team, role: Role) {
    if (!canDrop(team, role) || !dragged) return;
    const from = dragged.role; setDragged(null); setOver(null); void onMove(team, from, role);
  }
  function start(e: DragEvent, team: Team, role: Role, championId: string) {
    if (busy || blockedRole(team, role)||!canSelectPick(state,uid,host,team,role)) { e.preventDefault(); return; }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-draftroom-pick', JSON.stringify({team, role, championId}));
    setDragged({team, role, championId});
    setRoleDrag(null);setRoleOver(null);
  }
  const roleTarget=(role:Role)=>!!roleDrag&&roleDrag===myRole&&role!==roleDrag&&!busy&&!pendingRoles.has(role)&&!pendingRoles.has(roleDrag);
  function finishRole(role:Role){if(roleTarget(role)){setRoleDrag(null);setRoleOver(null);void onRoleMove(role);}}
  return <section aria-label="Draft" data-evaluation={view.projection?'expected':view.reason?'revealed':'pending'} className={`draft-page side-${state.side}`} onKeyDown={e => {
    if (e.key === 'Escape') { setDragged(null); setOver(null); }
  }}>
    <section className="card board integrated-board">
      <div className="turn-bar"><h2 className="sr-only">Draft board</h2>
      <DraftProgress state={state} host={host} busy={busy} change={change} undoCount={undoCount} redoCount={redoCount} onHistory={onHistory}>
      <BoardPopover className="room-history" title="History" label={<><Icon name="history"/><span className="sr-only">History</span></>}><section className="history"><strong>History ({state.history.length})</strong>{state.history.map((h,i) => <p key={i}>{historyLabel(h)}</p>)}</section></BoardPopover>
      </DraftProgress>
      {screenshot}
      <BoardPopover className="room-preferences" title="Draft settings" label={<><Icon name="sliders"/><span className="sr-only">Draft settings</span></>}>
       <label data-hint="Balance team advantage and popularity when filling spare spots. Turn off for frequency alone. All candidates are sorted together by Individual score."><input type="checkbox" checked={prioritizeFit} onChange={e=>{const enabled=e.target.checked;setPrioritizeFit(enabled);setActiveTooltip(null);try{if(persistPreferences)localStorage.setItem('draftroom-show-best-fits',String(enabled));}catch{/* Keep the preference in memory if storage is unavailable. */}}}/> Prioritize fit</label>
      </BoardPopover>
      {tools}
      </div>
      <div className="draft-bans" role="region" aria-label="Bans">
        {(['ally','enemy'] as Team[]).map(team => <section className={`team-bans ${team}${state.draftMode&&!state.openDraft&&state.bans[team].some((_,i)=>canBan(state,team,i))?' current-bans':''}`}  aria-label={team === 'ally' ? 'Ally bans' : 'Enemy bans'} key={team}>
          <TeamSummary team={team} state={state} result={evaluation[team]}/><b>Bans</b><div className="bans">
            {state.bans[team].map((id, slot) => <div key={slot}>
              <button data-hint={id?names[id]:undefined} aria-label={`Ban ${slot + 1} ${team}`} disabled={busy||readOnly||!canBan(state,team,slot)} onClick={() => setPicker(state.openDraft?{kind:'bans',team,target:{slot,id}}:state.draftMode==='ranked'?{kind:'bans',team}:{kind:'ban',team,slot})}>
                {id ? <Portrait id={id} /> : <span>+</span>}
              </button>
              {id&&state.openDraft && <button className="remove-ban" aria-label={`Remove ban ${names[id]}`} disabled={busy||readOnly||!canBan(state,team,slot)} onClick={() => void change(s => {
                s.bans[team][slot] = null; return record(s,`Unbanned ${names[id]}`);
              })}><Icon name="close" size={13}/></button>}
            </div>)}
          </div>
        </section>)}
        <div className="draft-evaluation"><TeamAdvantage view={view} result={evaluation} side={state.side}/></div>
      </div>
      <p className={roleDrag||dragged?'draft-move-hint':'sr-only'} id="pick-move-help" role="status">{readOnly?'Hover champions to inspect scores.':roleDrag ? 'Choose a role. You keep your champion; another player must accept an exchange.' : dragged
        ? `Move ${names[dragged.championId]}: choose another ${dragged.team === 'ally' ? 'allied' : 'opponent'} role. Escape to cancel.`
        : 'Drag your role panel to change roles with your champion. Drag portraits to move champions only. Hover candidates to preview draft advantage.'}</p>
      {roleDrag&&<button className="observe-drop" onDragOver={e=>{if(e.dataTransfer.types.includes('application/x-draftroom-role'))e.preventDefault();}}
       onDrop={e=>{if(!busy&&e.dataTransfer.getData('application/x-draftroom-role')===myRole){e.preventDefault();setRoleDrag(null);onObserve();}}}>Drop here to join observers</button>}
      <SuggestedSwaps state={state} base={pairIndex} version={version} canMove={canMove} onMove={onMove}>
      <div className="sr-only">Allied champion pools. Enemy champion pools.</div>
      <div className="compact-rows">
      {ROLES.map(role => <div className="board-row" key={role}>
          <button className={`role-label draft-role-handle${roleTarget(role)?' role-drop-target':''}${roleOver===role?' role-drop-over':''}`} aria-label={myRole===role?`Move your ${roleName(role)} role`:`Move to ${roleName(role)} role`}
            data-hint={!myRole&&!associatedPlayers.has(role)?'Take this role and load your candidates':myRole===role?'Drag to change role with your champion':'Drop your role here'}
            disabled={busy||pendingRoles.has(role)||!!myRole&&myRole!==role&&!roleTarget(role)||!myRole&&associatedPlayers.has(role)}
            draggable={myRole===role&&!busy&&!pendingRoles.has(role)} aria-pressed={roleDrag===role}
            onClick={()=>{if(!myRole&&!associatedPlayers.has(role))claimRole(role);}}
            onDragStart={e=>{if(myRole!==role){e.preventDefault();return;}e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('application/x-draftroom-role',role);setRoleDrag(role);setRoleOver(null);setDragged(null);setOver(null);setActiveTooltip(null);}}
            onDragEnd={()=>{setRoleDrag(null);setRoleOver(null);}}
            onDragOver={e=>{if(roleTarget(role)){e.preventDefault();e.dataTransfer.dropEffect='move';setRoleOver(role);}}}
            onDragLeave={e=>{if(!(e.relatedTarget instanceof Node)||!e.currentTarget.contains(e.relatedTarget))setRoleOver(null);}}
            onDrop={e=>{e.preventDefault();if(e.dataTransfer.types.includes('application/x-draftroom-role'))finishRole(role);}}><RoleIcon role={role}/><span>{roleName(role)}</span>
          </button>
        {(['ally','enemy'] as Team[]).map(team => {
          const player = team === 'ally' ? associatedPlayers.get(role) : undefined;
          const imported=isRankedEnemy(state,team)?undefined:state.lineups?.[team]?.[role];
          const pick = state.picks[team].find(p => p.role === role);
          const explicit=rolePool(state,team,role),{bestFits,options,reference,slot}=cells.get(`${team}:${role}`)!;
          const editable=!readOnly&&canSelectPick(state,uid,host,team,role)&&canPick(state,team,pick?.championId);
          const pending = blockedRole(team,role), available = canDrop(team,role), roleAvailable=team==='ally'&&roleTarget(role), key = `${team}:${role}`;
          const openPick=()=>{setActiveTooltip(null);setPicker({kind:'pick',team,role,expected:pick?.championId??null});};
          const selected=options.find(o=>o.selected);
          const name=imported?.name??player?.name??'Free role';
          const render=(option:typeof options[number],close?:()=>void)=>{
            const tooltipKey=key+':'+option.id+(close?':expanded':'');
            return <DraftChampion key={option.id} id={option.id} role={role} team={team} state={state} result={option} pairIndex={pairIndex}
                view={view} slot={slot} version={version} fit={slot?slot.values[option.id]?.fit:view.reason?exceptionalFit(option,reference,option.blocked):undefined} selected={option.selected} blocked={option.blocked} busy={busy || pending} pickDisabled={!editable} bestFit={bestFits.includes(option.id)} prioritize={prioritizeFit} automatic={!option.selected&&!explicit.includes(option.id)} toggle={true}
                dragDisabled={!canSelectPick(state,uid,host,team,role)}
                active={activeTooltip===tooltipKey}
                onActivate={()=>setActiveTooltip(tooltipKey)}
                onDeactivate={()=>setActiveTooltip(old=>old===tooltipKey ? null : old)}
                onPick={option.selected?openPick:() => {close?.();setActiveTooltip(null);void change(s=>directPick(s,team,role,option.id,uid,host,pending,pick?.championId??null));}}
                onDragStart={e => start(e,team,role,option.id)} onDragEnd={() => {setDragged(null);setOver(null);}} dragging={!!dragged||!!roleDrag} />;
          };
          return <section key={team} className={`draft-cell ${team}${player?.id === uid ? ' mine' : ''}${available ? ' drop-available' : ''}${over === key ? ' drop-over' : ''}${pending ? ' transfer-pending' : ''}${state.draftMode&&!state.openDraft&&editable?' current-pick':''}${roleAvailable?' role-drop-target':''}${roleAvailable&&roleOver===role?' role-drop-over':''}`}
            aria-label={`${roleName(role)} ${team} picks`} data-drop-team={team} data-drop-role={role}
            aria-describedby={available||roleAvailable ? 'pick-move-help' : undefined} tabIndex={available||roleAvailable ? 0 : undefined}
            onDragOver={e => { if(roleAvailable){e.preventDefault();e.dataTransfer.dropEffect='move';setRoleOver(role);}else if (available) { e.preventDefault(); e.dataTransfer.dropEffect='move'; setOver(key); } }}
            onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) {setOver(null);if(roleAvailable)setRoleOver(null);} }}
            onDrop={e => { e.preventDefault(); if(roleAvailable&&e.dataTransfer.types.includes('application/x-draftroom-role'))finishRole(role);else if (e.dataTransfer.types.includes('application/x-draftroom-pick')) finish(team,role); }}
>
            <div className="primary-pick">
              {selected?render(selected):<button className="empty-pick" disabled={!editable||busy||pending}
                aria-label={`Choose ${roleName(role)} ${team} pick`} onClick={openPick}>
                <RoleIcon role={role}/>{editable&&!pending&&<Icon name="plus" size={13}/>}</button>}
              {pick&&(state.openDraft||!state.draftMode)&&<button className="remove-pick" aria-label={`Remove ${names[pick.championId]} ${team}`} disabled={busy||pending||!editable} onClick={()=>void change(s=>{s.picks[team]=s.picks[team].filter(p=>p.championId!==pick.championId);return record(s,`Removed ${names[pick.championId]}`);})}><Icon name="close" size={13}/></button>}

            </div>
            <div className="board-seat">
              <div className="seat-player">
                <span className="identity-name" data-hint={[name,imported?.rank ?? player?.rank,player?.id===hostId?'Host':''].filter(Boolean).join(' / ')}>{name}</span>
                {player?.id===uid&&<b>You</b>}
                {player?.id===uid&&onSavePool&&<button className="save-personal" disabled={busy} data-hint={`Save these candidates to your personal ${roleName(role)} pool`} onClick={()=>onSavePool(role)} aria-label="Save pool"><Icon name="save" size={14}/></button>}

              </div>
              <strong className="identity-pick" data-hint={pick?names[pick.championId]:undefined}>{pick?names[pick.championId]:editable?'Pick now':'Waiting'}</strong>
              {pending&&!readOnly&&<span className="pick-pending-label">Swap pending</span>}
            </div>
            <CompactPool slot={slot} state={state} team={team} role={role} prioritize={prioritizeFit}
              hold={activeTooltip?.startsWith(key+':') ? 'inspection' : 'pending' in view && 'pending'} options={options} explicit={explicit} render={render} label={roleName(role)+' '+team} onClose={()=>setActiveTooltip(null)}/>
            <button className="add-champion board-add"
                aria-label={`Add ${roleName(role)}${team==='enemy'?' enemy':''} candidates`}
                disabled={busy || pending} onClick={() => setPicker({kind:'candidates',team,role})}>+</button>
          </section>;
        })}
      </div>)}
      </div>
      </SuggestedSwaps>
      <div className="candidate-settings">
       <SuggestedPicks prioritize={prioritizeFit} projected={!!view.projection}/>
       {'pending' in view ? <small role="status">Updating projections…</small> :
        view.reason ? <small role="status" className="projection-status">{view.reason} Revealed picks only.</small> : null}
       {(state.statisticsLoading||state.suggestionsLoading)&&<small role="status">{state.statisticsLoading?'Updating scores…':'Updating suggestions…'}</small>}
       <BoardPopover label={<><Icon name="info" size={14}/> Score details</>}>{view.projection&&<p>Individual score measures statistical compatibility with the other nine roles. Revealed and Estimated each contribute their sum divided by nine. Only documented pairs count toward coverage. Positive scores favor the champion’s team. These scores are neither win probabilities nor a tier list. Swaps use revealed picks only.</p>}<StatisticsNote state={state}/></BoardPopover>
      </div>
    </section>
  </section>;
}
