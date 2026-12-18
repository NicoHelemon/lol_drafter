import {createContext, useContext, useId, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import type {Swap} from '../domain/suggestedSwaps';
import type {Team} from '../domain/types';
import {roleName} from '../domain/roles';
import {names} from './Champions';

// Visual threshold only. Ranking, header gains and the full list use all visible gains.
export const MIN_HIGHLIGHTED_SWAP_GAIN = 0.020;

export const SwapContext = createContext<{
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
      ? <SwapIndicator row={best} team={team} id={id} /> : null
  };
}

function SwapIndicator({row,team,id}:{row:Swap;team:Team;id:string}) {
  const {highlight,reveal,preview} = useContext(SwapContext)!;
  const [active,setActive] = useState<Swap | null>(null);
  const visible = active === row && preview === row;
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const tipId = useId();
  const gain = (team === 'ally' ? 'Ally' : 'Enemy') + ' gain +' + row.gain.toFixed(3);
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
      aria-label={'View suggested swap for '+names[id]+', '+gain} aria-controls="suggested-swaps"
      aria-describedby={visible?tipId:undefined}
      onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onMouseDown={e=>e.preventDefault()} onKeyDown={e=>{if(e.key==='Escape')hide();}}
      onClick={()=>{hide();reveal(team,row);}}>
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 6h14l-3.5-3.5M17 14H3l3.5 3.5"/>
      </svg>
    </button>
    {visible && createPortal(<div className="swap-tip" id={tipId} ref={tip} role="tooltip">
      <strong>{gain}</strong>
      {row.moves.map(({proposed})=><div key={proposed.role}>{names[proposed.championId]} → {roleName(proposed.role)}</div>)}
    </div>,document.body)}
  </>;
}
