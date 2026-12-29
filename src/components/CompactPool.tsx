import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePoolExpansion } from './BoardPopover';
import { names } from './Champions';
import { scoreForTeam, type candidates } from '../domain/candidates';
import { unavailable } from '../domain/scoring';
import type { State, Team, Role } from '../domain/types';
import { alternatives, displayOrder, type Slot } from '../projection/room';

type Option = ReturnType<typeof candidates>[number];

export function arrangePool(options: Option[], explicit: string[]) {
  const own = new Set(explicit);
  const available = options.filter((o) => !o.selected && !o.blocked);
  return [
    ...available.filter((o) => own.has(o.id)),
    ...available.filter((o) => !own.has(o.id)),
    ...options.filter((o) => o.blocked),
  ].map((option) => ({
    option,
    source: own.has(option.id) ? 'Pool' : 'Suggested',
  }));
}

// Board rows share the same geometry regardless of pool length. Only standalone
// Library previews pass a count to reclaim the counter slot when everything fits.
export function poolCapacity(width: number, size: number, gap: number, counter: number, count?: number) {
  if (count !== undefined && count * (size + gap) <= width + gap) return count;
  return Math.max(0, Math.floor((width - counter) / (size + gap)));
}

export default function CompactPool({
  options,
  slot,
  state,
  team,
  role,
  hold,
  prioritize,
  explicit,
  label,
  render,
  onClose,
}: {
  slot?: Slot;
  state: State;
  team: Team;
  role: Role;
  hold: false | 'pending' | 'inspection';
  prioritize: boolean;
  options: Option[];
  explicit: string[];
  label: string;
  render: (option: Option, close?: () => void) => ReactNode;
  onClose: () => void;
}) {
  const selected = options.find((o) => o.selected)?.id;
  const used = unavailable(state);
  const last = useRef<string[]>([]);
  const frozen = hold ? last.current : [];
  function choices(limit: number) {
    const previous = hold === 'inspection' ? frozen : frozen.filter((id) => id !== selected);
    const existing = new Map(options.map((o) => [o.id, o]));
    let ids: string[];
    if (slot) {
      ids = displayOrder(slot, alternatives(slot, explicit, selected, used, limit, prioritize));
    } else {
      // In revealed-only mode keep the previous membership on each side
      // of the overflow boundary and the historical tie-break within it.
      const fallback = arrangePool(options, explicit);
      const visible = new Set(fallback.slice(0, limit).map(({ option }) => option.id));
      const available = options.filter((o) => !o.selected && !o.blocked);
      ids = [
        ...available.filter((o) => visible.has(o.id)),
        ...available.filter((o) => !visible.has(o.id)),
        ...options.filter((o) => o.blocked),
      ].map((o) => o.id);
    }
    // Keep the inspected order through asynchronous recalculation. Refresh the
    // actual scores, availability and permissions, never a stale option object.
    if (previous.length) {
      // Keep a newly blocked portrait in place, disabled, until inspection
      // ends. Otherwise the next option could slide under a pressed pointer.
      const retainedChoices = ids;
      const retained = new Set(previous);
      ids = [...previous];
      for (const id of retainedChoices) {
        if (!retained.has(id) && (explicit.includes(id) || ids.length < limit)) ids.push(id);
      }
    }
    return ids.map((id) => ({
      option: existing.get(id) ?? {
        id,
        selected: false,
        blocked: used.has(id),
        ...scoreForTeam(id, role, team, state),
      },
      source: explicit.includes(id) ? 'Pool' : 'Suggested',
    }));
  }
  // A remote pick in this very role can retire a tile mid-gesture. Keep
  // its grid position, never a second button for the selected champion.
  return (
    <PoolStrip
      items={choices}
      order={last}
      label={label}
      onClose={onClose}
      render={(option, close) => option.selected ? null : render(option, close)}
    />
  );
}

export function PoolStrip<T extends { id: string; blocked?: boolean }>({
  items: sourceItems,
  order,
  label,
  render,
  onClose,
}: {
  items: { option: T; source?: string }[] | ((limit: number) => { option: T; source?: string }[]);
  order?: { current: string[] };
  label: string;
  render: (option: T, close?: () => void) => ReactNode;
  onClose?: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(0);
  const { open, close, trigger, grid } = usePoolExpansion();
  const items = typeof sourceItems === 'function' ? sourceItems(limit) : sourceItems;
  useLayoutEffect(() => {
    if (order) order.current = items.map((i) => i.option.id);
  });
  const hidden = Math.max(0, items.length - limit);
  const previous = useRef(open);
  useEffect(() => {
    if (previous.current && !open) onClose?.();
    previous.current = open;
  }, [open, onClose]);
  useLayoutEffect(() => {
    const node = row.current!,
      measure = node.querySelector<HTMLElement>('.pool-measure')!;
    function resize() {
      const gap = parseFloat(getComputedStyle(node).columnGap);
      const { width, height } = measure.getBoundingClientRect();
      setLimit(poolCapacity(node.getBoundingClientRect().width, width, gap, height));
    }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    observer.observe(measure);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      className="draft-options"
      ref={row}
      style={{
        gridTemplateColumns: limit ? `repeat(${limit}, var(--tile)) var(--counter)` : 'var(--counter)',
      }}
    >
      <i className="pool-measure" aria-hidden="true" />
      {items.slice(0, limit).map(({ option }) => (
        <div className="pool-option" key={option.id}>
          {render(option)}
        </div>
      ))}
      {(hidden > 0 || open) && (
        <button {...trigger} className="pool-more" aria-label={`Expand ${label} pool, ${hidden} more`}>
          {hidden > 0 ? '+' + hidden : '×'}
        </button>
      )}
      {open && (
        <div {...grid} className="board-flyout pool-grid" role="region" aria-label={label + ' pool'}>
          <strong>
            {label} {items[0]?.source ? 'alternatives' : 'pool'}
          </strong>
          {items.map(({ option, source }) => (
            <div key={option.id}>
              {render(option, () => {
                close();
                trigger.ref.current?.focus({ preventScroll: true });
              })}
              <b>{names[option.id]}</b>
              {source && (
                <small>
                  {source}
                  {option.blocked ? ' (used)' : ''}
                </small>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
