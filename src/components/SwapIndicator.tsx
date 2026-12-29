import {createContext, useContext, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {Swap} from '../domain/suggestedSwaps';
import type {Team} from '../domain/types';
import {roleName} from '../domain/roles';
import {names} from './Champions';
import {swapAdvantage} from './roomScore';

import {MIN_HIGHLIGHTED_SWAP_GAIN} from '../domain/swapActions';

export const SwapContext = createContext<{
  version: number;
  projected: boolean;
  action: (team:Team,row:Swap) => {consent:boolean; run:()=>void} | null;
  best: Record<Team, Swap | undefined>;
  preview: Swap | null;
  highlight: (row: Swap | null) => void;
  reveal: (team: Team, row: Swap) => void;
} | null>(null);

export function usePortraitSwap(team: Team, id: string, selected: boolean) {
  const context = useContext(SwapContext);
  const involved = (row?: Swap | null) => selected && row?.moves.some(m => m.current.championId === id);
  const best = context?.best[team];
  return {
    highlighted: involved(context?.preview),
    indicator: context && best && best.gain >= MIN_HIGHLIGHTED_SWAP_GAIN && involved(best)
      ? <SwapIndicator key={context.version+':'+context.projected+':'+best.key+':'+best.gain} row={best} team={team} id={id} /> : null
  };
}

function SwapIndicator({row,team,id}:{row:Swap;team:Team;id:string}) {
  const {highlight,reveal,preview,action,projected} = useContext(SwapContext)!;
  const simple = row.moves.length === 2;
  const move = simple ? action(team,row) : null;
  const title = simple ? 'Swap '+row.moves.map(m=>names[m.current.championId]).join(' and ') : '';
  const verb = move?.consent ? 'Propose swap' : 'Swap champions';
  const hint = !simple ? 'View swaps' : !move ? 'View only' : move.consent ? 'Click to propose swap' : 'Click to swap';
  const touch = useRef(false);
  const [review,setReview] = useState<Swap|null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const reviewing = review === row;
  useLayoutEffect(()=>{
    if (reviewing) dialog.current?.showModal();
  },[reviewing]);
  const [active,setActive] = useState<Swap | null>(null);
  const visible = !reviewing && active === row && preview === row;
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const tipId = useId();
  const change = swapAdvantage(row).short + (projected ? '' : ' (revealed picks only)');
  const description = (team === 'ally' ? 'Allied swaps' : 'Enemy swaps') + ', ' + change;
  function show() { setActive(row); highlight(row); }
  function hide() { setActive(null); if (preview === row) highlight(null); }

  useLayoutEffect(() => {
    if (!visible) return;
    function position() {
      const box = button.current!.getBoundingClientRect(), panel = tip.current!;
      panel.style.left = Math.max(8,Math.min(innerWidth-panel.offsetWidth-8,box.left-6))+'px';
      panel.style.top = (box.top > panel.offsetHeight+16 ? box.top-panel.offsetHeight-8 :
        Math.min(innerHeight-panel.offsetHeight-8,box.bottom+8))+'px';
    }
    position();
    window.addEventListener('resize',position);
    window.addEventListener('scroll',position,true);
    return () => {
      window.removeEventListener('resize',position);
      window.removeEventListener('scroll',position,true);
    };
  },[visible]);

  return <>
    <button type="button" className="swap-indicator" ref={button}
      aria-label={simple ? title+', '+description+', '+hint : 'View suggested swap for '+names[id]+', '+description}
      aria-controls={simple?undefined:'suggested-swaps'}
      aria-describedby={visible?tipId:undefined}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onMouseDown={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==='Escape')hide();}}
      onPointerDown={e=>{touch.current=e.pointerType!=='mouse';}}
      onClick={e=>{
        hide();
        if (!simple) return reveal(team,row);
        if (!move || (e.detail>0 && (touch.current || matchMedia('(pointer: coarse)').matches))) {
          setReview(row);
          return;
        }
        move.run();
      }}>
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h14l-3.5-3.5M17 14H3l3.5 3.5"/>
      </svg>
    </button>
    {visible && createPortal(<div className="swap-tip" id={tipId} ref={tip} role="tooltip">
      {simple && <b>{title}</b>}
      <strong>{change}</strong>
      {row.moves.map(({proposed})=><div key={proposed.role}>{names[proposed.championId]} → {roleName(proposed.role)}</div>)}
      <small>{hint}</small>
    </div>,document.body)}
    {reviewing && createPortal(<dialog className="swap-confirm" ref={dialog} aria-label={title}
      onClose={()=>setReview(null)}>
      <strong>{title}</strong>
      <p>{change}</p>
      {row.moves.map(({proposed})=><div key={proposed.role}>{names[proposed.championId]} → {roleName(proposed.role)}</div>)}
      <p>{!move ? 'View only' : move.consent ? 'Both players must agree. Roles stay the same.' :
        'Champions will swap immediately. Roles stay the same.'}</p>
      <footer>
        <button onClick={()=>dialog.current?.close()}>{move?'Cancel':'Close'}</button>
        {move && <button className="primary" onClick={()=>{dialog.current?.close();setReview(null);move.run();}}>{verb}</button>}
      </footer>
    </dialog>,document.body)}
  </>;
}
