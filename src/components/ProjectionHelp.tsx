import { useId, useRef, useState } from 'react';
import { useBoardPopover } from './BoardPopover';
import { scoreLabel } from './roomScore';
import { Icon } from './Visual';
import type { View } from '../projection/useProjection';

export default function ProjectionHelp({ view, count }: { view: View; count: number }) {
  const button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null),
    id = useId();
  const [mode, show] = useState<'off' | 'over' | 'pin'>('off');
  const open = mode !== 'off';
  useBoardPopover(open, () => show('off'), button, panel, 'advantage');
  const p = view.projection;
  function part(name: string, value: number) {
    const length = Math.min(1, Math.abs(value)) * 50;
    return (
      <div className="projection-part">
        <span>{name}</span>
        <i>
          <i style={{ left: (value > 0 ? 50 - length : 50) + '%', width: length + '%' }} />
        </i>
        <b>{scoreLabel(value).replace('-', '−')}</b>
      </div>
    );
  }
  return (
    <div
      className="projection-help"
      onPointerLeave={() => {
        if (mode === 'over') show('off');
      }}
    >
      <button
        ref={button}
        aria-controls={id}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        aria-label="About draft advantage"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse' && mode === 'off') show('over');
        }}
        onFocus={(e) => {
          if (e.currentTarget.matches(':focus-visible') && mode === 'off') show('over');
        }}
        onBlur={() => show('off')}
        onClick={() => show(mode === 'pin' ? 'off' : 'pin')}
      >
        <Icon name="info" size={12} />
      </button>
      <div hidden={!open} ref={panel} id={id} className="board-flyout" role="tooltip">
        <div className="projection-title">
          <strong>Draft advantage</strong>
          {p && <b>{scoreLabel(p.mean).replace('-', '−')}</b>}
        </div>
        {p ? (
          <>
            <p>
              Expected final advantage for allies across legal drafts. Picks are fixed. Open roles use equal
              pool weights or Solo Queue pick rates. Bans and duplicates are excluded.
            </p>
            {part('Known interactions', p.known)}
            {part('Expected remainder', p.mean - p.known)}
            <div className="projection-count">
              {count}/10 picks, {(count * (count - 1)) / 2}/45 pairs revealed
            </div>
          </>
        ) : (
          <p>{view.reason ? view.reason + ' Revealed picks only.' : 'Calculating the final advantage…'}</p>
        )}
        <p>Positive favors allies. Negative favors enemies.</p>
      </div>
    </div>
  );
}
