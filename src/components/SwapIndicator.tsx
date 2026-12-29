import { createContext, useContext, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { Swap } from '../domain/suggestedSwaps';
import type { Team } from '../domain/types';
import { names } from './Champions';
import { swapAdvantage } from './roomScore';
import { SwapGlyph, SwapSummary } from './SwapSummary';
import { MIN_HIGHLIGHTED_SWAP_GAIN } from '../domain/swapActions';

export const swapLabels = { ally: 'Allied swaps', enemy: 'Enemy swaps' };
export const SwapContext = createContext<{
  identity: string;
  projected: boolean;
  side: string;
  controls: ReactNode;
  action: (team: Team, row: Swap) => 'Swap' | 'Propose' | 'Pending' | 'Spectating';
  activate: (team: Team, row: Swap, touch: boolean, source?: HTMLButtonElement) => void;
  best: Record<Team, Swap | undefined>;
  preview: Swap | null;
  highlight: (row: Swap | null) => void;
} | null>(null);

export function SwapControls() {
  return useContext(SwapContext)?.controls;
}

export function usePortraitSwap(team: Team, id: string, selected: boolean) {
  const context = useContext(SwapContext);
  const involved = (row?: Swap | null) => selected && row?.moves.some((m) => m.current.championId === id);
  const best = context?.best[team];
  return {
    highlighted: involved(context?.preview),
    indicator:
      context && best && best.gain >= MIN_HIGHLIGHTED_SWAP_GAIN && involved(best) ? (
        <SwapIndicator key={context.identity + best.key + best.gain} row={best} team={team} />
      ) : null,
  };
}

function SwapIndicator({ row, team }: { row: Swap; team: Team }) {
  const { highlight, preview, action, activate, projected, side } = useContext(SwapContext)!;
  const mode = action(team, row);
  const passive = mode === 'Spectating';
  const hint = mode === 'Swap' ? 'Click to swap' : mode === 'Propose' ? 'Click to propose swap' : mode;
  const title =
    'Swap ' + row.moves.map((m) => names[m.current.championId]).join(row.moves.length === 2 ? ' and ' : ', ');
  const touch = useRef(false);
  const [active, setActive] = useState(false);
  const visible = active && preview === row;
  const button = useRef<HTMLButtonElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const tipId = useId();
  function show() {
    setActive(true);
    highlight(row);
  }
  function hide() {
    setActive(false);
    if (preview === row) highlight(null);
  }

  useLayoutEffect(() => {
    if (!visible) return;
    function position() {
      const box = button.current!.getBoundingClientRect(),
        panel = tip.current!;
      const left = Math.max(8, Math.min(innerWidth - panel.offsetWidth - 8, box.left - 10));
      const above = box.bottom + panel.offsetHeight + 16 > innerHeight && box.top > panel.offsetHeight + 16;
      panel.style.left = left + 'px';
      panel.style.setProperty('--nib', box.left + box.width / 2 - left + 'px');
      panel.dataset.above = String(above);
      panel.style.top =
        (above
          ? box.top - panel.offsetHeight - 9
          : Math.max(5, Math.min(innerHeight - panel.offsetHeight - 8, box.bottom + 9))) + 'px';
    }
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [visible]);

  return (
    <>
      <button
        type="button"
        className="swap-indicator"
        ref={button}
        data-passive={passive || undefined}
        disabled={mode === 'Pending'}
        aria-label={[title, swapLabels[team], swapAdvantage(row).short, hint].join(', ')}
        aria-describedby={visible ? tipId : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onMouseDown={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') hide();
        }}
        onPointerDown={(e) => {
          touch.current = e.pointerType !== 'mouse';
        }}
        onClick={(e) => {
          hide();
          activate(team, row, e.detail > 0 && touch.current, e.currentTarget);
        }}
      >
        <SwapGlyph />
      </button>
      {visible &&
        createPortal(
          <div className={'swap-tip side-' + side} id={tipId} ref={tip} role="tooltip">
            <div className="swap-heading">
              <b className={'swap-' + team}>{swapLabels[team]}</b>
              <span className="swap-hint">
                <SwapGlyph kind={passive ? 'eye' : 'mouse'} />
                {hint}
              </span>
            </div>
            <SwapSummary row={row} />
            {!projected && <small>Revealed picks only</small>}
          </div>,
          document.body,
        )}
    </>
  );
}
