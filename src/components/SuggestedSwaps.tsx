import type { View } from '../projection/useProjection';
import {useBoardPopover} from './BoardPopover';
import {detailsLabel, suggestedMove, type CanMove} from '../domain/swapActions';
import {SwapContext} from './SwapIndicator';
import { useContext, useLayoutEffect, useRef, type ReactNode, useEffect, useMemo, useState } from 'react';
import { evaluateSwaps, slot, swapIndex, swapPlan, type Swap } from '../domain/suggestedSwaps';
import { roleName } from '../domain/roles';
import type { Pair, State, Team, Role } from '../domain/types';
import { names, Portrait } from './Champions';
import { RoleIcon } from './RoleIcon';
import { swapAdvantage } from './roomScore';
import './suggestedSwaps.css';

const teams = ['ally', 'enemy'] as const;
type Load = { key: string; fragments: Pair[][] | null };

function useSwaps(state: State, base: Map<string, Pair>, view: View, version: number) {
  const { dataset, statisticsLoading, shrinkage, roleCatalogue } = state;
  // Load 4A shards only when the bar explicitly falls back. A pending
  // projection must expose neither the old arrows nor fallback actions.
  const revealed = !!view.reason;
  const [ally,enemy] = useMemo(() => teams.map(t =>
    revealed ? swapPlan(state,t) : { keys: [], assignments: [] }), [state,revealed]);
  const keys = [...ally.keys,...enemy.keys];
  const identity = revealed ? JSON.stringify([dataset.snapshotId, state.picks.ally.map(slot), state.picks.enemy.map(slot), keys]) : "projected:" + version;
  const ready = !statisticsLoading && !!shrinkage && (!!roleCatalogue || !dataset.snapshotId);
  const request = ready && dataset.snapshotId && keys.length ? identity : '';
  const [loaded, setLoaded] = useState<Load>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!request) return;
    let active = true;
    // A synthetic board has no snapshot and must never initialize an authenticated client.
    import('../lib/rooms').then(({loadSwapFragments}) => loadSwapFragments(dataset,keys)).then(fragments => {
      if (active) setLoaded({key:request, fragments});
    }).catch(() => {
      if (active) setLoaded({key:request, fragments:null});
    });
    return () => { active = false; };
    // The immutable snapshot and the exact set of requested seats define the read.
  }, [request, retry]);

  const fragments = request && loaded?.key === request ? loaded.fragments : undefined;
  const results = useMemo(() => {
    if (!revealed) return view.projection?.swaps;
    if (!ready || !keys.length || (request && !fragments)) return;
    const index = swapIndex(state,base,fragments ?? []);
    return { ally:evaluateSwaps(state,'ally',ally,index), enemy:evaluateSwaps(state,'enemy',enemy,index) };
    // Eligibility is completely described by the possible edges in identity.
  }, [identity, ready, base, shrinkage, fragments, revealed, view.projection]);
  function status(team: Team) {
    if (state.picks[team].length < 2) return 'Select at least two champions on this team.';
    if (revealed) {
      if (statisticsLoading) return 'Loading scores…';
      if (!ready) return 'Swap statistics unavailable.';
      if (!(team === 'ally' ? ally : enemy).keys.length) return 'No eligible swaps.';
      if (fragments === null) return 'Could not load swap statistics.';
    }
    const result = results?.[team];
    if (!result) return 'Checking swaps…';
    if (!result.evaluated && !result.skipped) return 'No eligible swaps.';
    if (!result.evaluated) return 'Not enough interaction data to compare swaps.';
    return result.all.length ? '' : 'No improvement found.';
  }
  return { results, identity, status, failed:fragments === null,
    retry:() => { setLoaded(undefined); setRetry(n=>n+1); } };
}

function Recommendation({row}:{row:Swap}) {
  const advantage = swapAdvantage(row);
  const {highlight} = useContext(SwapContext)!;
  return <li className="swap-row" tabIndex={-1} data-swap-key={row.key}
    onMouseEnter={()=>highlight(row)} onMouseLeave={()=>highlight(null)}>
    <div className="swap-moves">{row.moves.map(({current,proposed}) =>
      <div key={current.role}>
        <span><RoleIcon role={current.role}/>{roleName(current.role)}</span>
        <span><Portrait id={current.championId}/>{names[current.championId]}</span>
        <span aria-label="becomes">→</span>
        <span><Portrait id={proposed.championId}/>{names[proposed.championId]}</span>
      </div>)}</div>
    <div className="swap-impact">
      <span className="swap-comparison">
        <b>Draft advantage</b> {advantage.before} → {advantage.after} <strong>({advantage.delta})</strong>
      </span>
      <span className="swap-change">{advantage.short}</span>
    </div>
  </li>;
}

export default function SuggestedSwaps({state,base,view,children,version,canMove,onMove}:{
  state:State; view:View; base:Map<string,Pair>; children:ReactNode; version:number; canMove:CanMove;
  onMove:(team:Team,from:Role,to:Role)=>Promise<void>;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const [opened,setOpened] = useState<string>();
  const [preview,highlight] = useState<Swap|null>(null);
  const [target,setTarget] = useState<Swap|null>(null);
  const [team,setTeam] = useState<Team>('ally');
  const [expanded,setExpanded] = useState('');
  const {results,identity,status,failed,retry} = useSwaps(state,base,view,version);
  const label = results && detailsLabel(results.ally.all,results.enemy.all);
  const open = !!label && opened === identity;
  const trigger=useRef<HTMLButtonElement>(null);
  useBoardPopover(open,()=>{
    // Focusing a portrait arrow dismisses the panel and starts its own preview.
    if (!document.activeElement?.matches('.swap-indicator')) highlight(null);
    setOpened(undefined);
  },trigger,panel,'viewport-end');
  const current = results?.[team];
  const full = expanded === identity;
  const rows = full ? current?.all : current?.frontier;
  function reveal(side: Team, row: Swap) {
    setOpened(identity);
    setTeam(side);
    setExpanded('');
    setTarget(row);
  }
  useLayoutEffect(()=>{
    if (!target || !panel.current || !current?.frontier.includes(target)) return;
    const details = panel.current;

    const item = details.querySelector<HTMLElement>('[data-swap-key="'+target.key+'"]');
    item?.focus({preventScroll:true});
    item?.scrollIntoView({block:'center'});
    setTarget(null);
  },[target,current]);

  const best = {ally:results?.ally.all[0],enemy:results?.enemy.all[0]};
  function action(side:Team, row:Swap) {
    if (row !== best[side]) return null;
    const move = suggestedMove(state,side,row,canMove);
    if (!move) return null;
    return {consent:move.consent, run:()=>void onMove(side,move.from,move.to)};
  }
  function toggle() {
    highlight(null);
    if (open) { setOpened(undefined); return; }
    setExpanded('');
    setTeam(results && (results.ally.all.length>1 || results.ally.all.some(r=>r.moves.length>2)) ? 'ally' : 'enemy');
    setOpened(identity);
  }
  return <SwapContext.Provider value={{best,version,projected:!!view.projection,action,preview:preview && teams.some(t=>results?.[t].all.includes(preview)) ? preview : null,highlight,reveal}}>
  {failed && <div className="swap-retry" role="status">Could not load swap statistics. <button className="small-button" onClick={retry}>Retry</button></div>}
  {label && <div className={`swap-panel side-${state.side}`}>
    <button type="button" ref={trigger} className="swap-toggle small-button" aria-expanded={open}
      aria-controls="suggested-swaps" onClick={toggle}>{label}</button>
    <div className="swap-content" id="suggested-swaps" ref={panel} hidden={!open}>
      <div className="swap-options" role="group" aria-label="Swap perspective">
        {teams.map(t=><button key={t} className={t} aria-pressed={team===t}
          onClick={()=>{setTeam(t);setExpanded('');}}>{t==='ally'?'Allied swaps':'Enemy swaps'}</button>)}
        {!!rows?.some(row=>row.provisional) && <small>Provisional</small>}
      </div>
      {status(team) && <p role="status">{status(team)}</p>}
      {!!rows?.length && current && <>
        <ol>{rows.map(row=><Recommendation key={row.key} row={row}/>)}</ol>
        <div className="swap-footer">
          {current.all.length > current.frontier.length &&
            <button className="small-button" onClick={()=>setExpanded(full?'':identity)}>{full?'Show less':'Show all'}</button>}
          <small>
            {view.projection ? 'Projected draft advantage.' : 'Revealed picks only.'} {full
              ? team === 'ally' ? 'Largest increase first.' : 'Largest decrease first.'
              : 'Fewest moves first. Each swap improves on every simpler option for this team.'}
            {team === 'enemy' && ' A lower draft advantage favors the enemy.'}
          </small>
        </div>
      </>}
      {!!current?.skipped && current.evaluated>0 && <small>Some swaps lack interaction data and were excluded.</small>}
    </div>
  </div>}
  {children}
  </SwapContext.Provider>;
}
