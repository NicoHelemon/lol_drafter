import type {View} from '../projection/useProjection'
import type {Slot} from '../projection/room'
import { usePortraitSwap } from './SwapIndicator';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import type { CandidateScore } from '../domain/candidates';
import { scoreLabel, scoreTone } from './roomScore';
import type { Role, Team, State, Pair } from '../domain/types';
import { roleName } from '../domain/roles';
import { names, Portrait } from './Champions';
import ContributionTooltip from './ContributionTooltip';
import type { ExceptionalFit } from '../domain/exceptionalPicks';
let lastInspection = 0;
export default function DraftChampion({
  id, view, slot, version,
  role,
  team,
  state,
  result,
  pairIndex,
  selected,
  blocked,
  busy,
  fit,
  pickDisabled = false,
  dragDisabled = false,
  prioritize,
  automatic = false,
  bestFit = false,
  onPick,
  pickLabel,
  toggle = true,
  onDragStart,
  onDragEnd,
  dragging = false,
  active,
  onActivate,
  onDeactivate,
}: {
  id: string;view:View;slot?:Slot;version:number;
  role: Role;
  team: Team;
  state: State;
  result: CandidateScore;
  pairIndex?: Map<string, Pair>;
  selected: boolean;
  blocked: boolean;
  busy: boolean;
  onPick: () => void;
  fit?: ExceptionalFit;
  active: boolean;
  onActivate: () => void;
  onDeactivate: () => void;
  pickDisabled?: boolean;
  dragDisabled?: boolean;
  prioritize: boolean;
  automatic?: boolean;
  bestFit?: boolean;
  pickLabel?: string;
  toggle?: boolean;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
  dragging?: boolean;
}) {
  const estimate=slot?.values[id]
  const reason = !automatic ? undefined : prioritize ? estimate?.reason : slot ? 'By popularity' : undefined;
  const value=view.reason?result.value:estimate?.individual??null
  const pressed=useRef<number|null>(null)
  const label = value===null&&!view.reason?'—':scoreLabel(value),
    tooltipId = useId(),
    anchor = useRef<HTMLDivElement>(null);
  const dragged = useRef(false);
  const swap = usePortraitSwap(team, id, selected);
  const [ready, show] = useState(false);
  useEffect(() => {
    if (!active || dragging) {
      show(false);
      return;
    }
    const timer = setTimeout(
      () => {
        if (!document.querySelector('dialog[open]')) show(true);
      },
      performance.now() - lastInspection < 240 ? 45 : 140,
    );
    const dismiss = () => {
      show(false);
      onDeactivate();
    };
    function outside(e: Event) {
      if (!anchor.current?.contains(e.target as Node)) dismiss();
    }
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside, true);
    window.addEventListener('blur', dismiss);
    return () => {
      clearTimeout(timer);

      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside, true);
      window.removeEventListener('blur', dismiss);
    };
  }, [active, dragging]);
  const open = !dragging && active && ready;
  useEffect(() => {
    if (open)
      return () => {
        lastInspection = performance.now();
      };
  }, [open]);
  const inspectOnly = blocked || pickDisabled;
  return (
    <div
      ref={anchor}
      tabIndex={inspectOnly ? 0 : undefined}
      aria-label={inspectOnly ? names[id] : undefined}
      aria-describedby={inspectOnly && open ? tooltipId : undefined}
      className={`draft-champion-tile${selected ? ' tile-selected' : ''}${blocked ? ' tile-unavailable' : ''}${fit ? ` fit-${fit.kind}` : ''}`}
      data-swap-highlight={swap.highlighted || undefined}
      data-fit={fit?.kind}
      data-best-fit={bestFit || undefined}
      data-champion={id}
      data-suggestion-reason={reason}
      draggable={selected && !busy && !dragDisabled}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse' && !(e.target as Element).closest('.swap-indicator')) onActivate();
        pressed.current=version;
        dragged.current = false;
      }}
      onDragStart={(e) => {
        dragged.current = true;
        onDeactivate();
        onDragStart(e);
      }}
      onDragEnd={onDragEnd}
      onPointerOver={(e) => {
        if (e.pointerType === 'mouse' && !e.buttons && !dragging) {
          if ((e.target as Element).closest('.swap-indicator, .swap-confirm')) onDeactivate();
          else onActivate();
        }
      }}
      onPointerUp={(e) => {
        if (inspectOnly && e.pointerType === 'touch') onActivate();
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') onDeactivate();
      }}
      onFocusCapture={(e) =>
        e.target.closest('.swap-indicator, .swap-confirm') ? onDeactivate() : onActivate()
      }
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) onDeactivate();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDeactivate();
        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) pressed.current=version;
      }}
    >
      <button
        className="champion-choice"
        aria-label={pickLabel ?? `Pick ${names[id]} ${roleName(role)} ${team}`}
        aria-pressed={toggle ? selected : undefined}
        aria-describedby={open ? tooltipId : undefined}
        disabled={busy || blocked || pickDisabled}
        aria-description={[
          selected && !pickDisabled ? 'Replace ' + names[id] : '',
          view.projection ? 'Individual score ' + (value===null?'unavailable':label) : '',
          view.projection && !selected ? (automatic ? reason ? 'Suggested pick, '+reason : 'Suggested pick' : 'Pool') : '',
        ].filter(Boolean).join('. ') || undefined}
        aria-haspopup={selected && !pickDisabled ? 'dialog' : undefined}
        onClick={(e) => {
          const stale=pressed.current!==null&&pressed.current!==version
          pressed.current=null
          if (!stale&&(!dragged.current || e.detail === 0)) onPick();
        }}
      >
        <Portrait id={id} />
        {selected && (
          <span className="picked-mark" aria-hidden="true">
            ✓
          </span>
        )}
      </button>
      {swap.indicator}
      <span className={`tile-score ${scoreTone(value)}`}>
        {label}
        {result.complete < result.total && (
          <span className="partial-score" aria-label="Partial coverage">
            •
          </span>
        )}
      </span>
      {open && anchor.current && (
        <ContributionTooltip
          id={tooltipId}
          champion={id} view={view} slot={slot} blocked={blocked}
          role={role}
          team={team}
          state={state}
          result={result}
          pairIndex={pairIndex}
          fit={fit}
          automatic={automatic} reason={reason}
          anchor={anchor.current}
        />
      )}
    </div>
  );
}
