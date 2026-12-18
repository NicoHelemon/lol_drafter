import {SwapContext} from './SwapIndicator';
import { useContext, useLayoutEffect, useRef, type ReactNode, useEffect, useMemo, useState } from 'react';
import { evaluateSwaps, slot, swapIndex, swapPlan, type Swap } from '../domain/suggestedSwaps';
import { roleName } from '../domain/roles';
import type { Pair, State, Team } from '../domain/types';
import { loadSwapFragments } from '../lib/rooms';
import { names, Portrait } from './Champions';
import { RoleIcon } from './RoleIcon';
import './suggestedSwaps.css';

const teams = ['ally', 'enemy'] as const;
const signed = (v: number) => Number(v.toFixed(3)) === 0 ? '0.000' : (v > 0 ? '+' : '') + v.toFixed(3);
type Load = { key: string; fragments: Pair[][] | null };

function useSwaps(state: State, base: Map<string, Pair>) {
  const { dataset, statisticsLoading, shrinkage, roleCatalogue } = state;
  const [ally,enemy] = useMemo(() => teams.map(t => swapPlan(state,t)), [state]);
  const keys = [...ally.keys,...enemy.keys];
  const identity = JSON.stringify([dataset.snapshotId, state.picks.ally.map(slot), state.picks.enemy.map(slot), keys]);
  const ready = !statisticsLoading && !!shrinkage && (!!roleCatalogue || !dataset.snapshotId);
  const request = ready && dataset.snapshotId && keys.length ? identity : '';
  const [loaded, setLoaded] = useState<Load>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!request) return;
    let active = true;
    loadSwapFragments(dataset,keys).then(fragments => {
      if (active) setLoaded({key:request, fragments});
    }).catch(() => {
      if (active) setLoaded({key:request, fragments:null});
    });
    return () => { active = false; };
    // The immutable snapshot and the exact set of requested seats define the read.
  }, [request, retry]);

  const fragments = request && loaded?.key === request ? loaded.fragments : undefined;
  const results = useMemo(() => {
    if (!ready || !keys.length || (request && !fragments)) return;
    const index = swapIndex(state,base,fragments ?? []);
    return { ally:evaluateSwaps(state,'ally',ally,index), enemy:evaluateSwaps(state,'enemy',enemy,index) };
    // Eligibility is completely described by the possible edges in identity.
  }, [identity, ready, base, shrinkage, fragments]);
  function status(team: Team) {
    if (state.picks[team].length < 2) return 'Select at least two champions on this team.';
    if (statisticsLoading) return 'Loading scores…';
    if (!ready) return 'Swap statistics unavailable.';
    if (!(team === 'ally' ? ally : enemy).keys.length) return 'No eligible swaps.';
    if (fragments === null) return 'Could not load swap statistics.';
    const result = results?.[team];
    if (!result) return 'Checking swaps…';
    if (!result.evaluated) return 'Not enough interaction data to compare swaps.';
    return result.all.length ? '' : 'No improvement found.';
  }
  return { results, identity, status, failed:fragments === null,
    retry:() => { setLoaded(undefined); setRetry(n=>n+1); } };
}

function Recommendation({row,team}:{row:Swap;team:Team}) {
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
      <strong>{team === 'ally' ? 'Gain' : 'Enemy gain'} {signed(row.gain)}</strong>
      <span>Draft index {signed(row.before)} → {signed(row.after)}</span>
    </div>
  </li>;
}

export default function SuggestedSwaps({state,base,children}:{state:State;base:Map<string,Pair>;children:ReactNode}) {
  const panel = useRef<HTMLDetailsElement>(null);
  const [preview,highlight] = useState<Swap|null>(null);
  const [target,setTarget] = useState<Swap|null>(null);
  const [team,setTeam] = useState<Team>('ally');
  const [expanded,setExpanded] = useState('');
  const {results,identity,status,failed,retry} = useSwaps(state,base);
  const current = results?.[team];
  const full = expanded === identity;
  const rows = full ? current?.all : current?.frontier;
  function reveal(side: Team, row: Swap) {
    setTeam(side);
    setExpanded('');
    setTarget(row);
  }
  useLayoutEffect(()=>{
    if (!target || !panel.current || !current?.frontier.includes(target)) return;
    const details = panel.current;
    details.open = true;
    const item = details.querySelector<HTMLElement>('[data-swap-key="'+target.key+'"]');
    item?.focus({preventScroll:true});
    item?.scrollIntoView({block:'center'});
    setTarget(null);
  },[target,current]);

  const best = {ally:results?.ally.all[0],enemy:results?.enemy.all[0]};
  const summary = teams.map(t => {
    const top = best[t];
    return top && <span key={t} className={t}>{t==='ally'?'Ally':'Enemy'} {signed(top.gain)}</span>;
  });
  return <SwapContext.Provider value={{best,preview:preview && teams.some(t=>results?.[t].all.includes(preview)) ? preview : null,highlight,reveal}}>
  <details id="suggested-swaps" ref={panel} onToggle={e=>{if(!e.currentTarget.open)highlight(null);}} className={`swap-panel side-${state.side}`}>
    <summary>Suggested swaps <span className="swap-preview">
      {failed ? 'Unavailable' : summary.some(Boolean) ? summary :
        teams.some(t=>status(t).endsWith('…')) ? 'Checking…' : null}
    </span></summary>
    <div className="swap-content">
      <div className="swap-options" role="group" aria-label="Swap perspective">
        {teams.map(t=><button key={t} className={t} aria-pressed={team===t}
          onClick={()=>{setTeam(t);setExpanded('');}}>{t==='ally'?'Allied swaps':'Enemy swaps'}</button>)}
        {!!rows?.some(row=>row.provisional) && <small>Provisional</small>}
      </div>
      {status(team) && <p role="status">{status(team)} {failed && <button className="small-button" onClick={retry}>Retry</button>}</p>}
      {!!rows?.length && current && <>
        <ol>{rows.map(row=><Recommendation key={row.key} row={row} team={team}/>)}</ol>
        <div className="swap-footer">
          {current.all.length > current.frontier.length &&
            <button className="small-button" onClick={()=>setExpanded(full?'':identity)}>{full?'Show less':'Show all'}</button>}
          <small>{full?'All improvements, highest gain first.':'Only swaps that beat every simpler option are shown.'}
            {team==='enemy' && ' A lower draft index favors the enemy.'}</small>
        </div>
      </>}
      {!!current?.skipped && current.evaluated>0 && <small>Some swaps lack interaction data and were excluded.</small>}
    </div>
  </details>
  {children}
  </SwapContext.Provider>;
}
