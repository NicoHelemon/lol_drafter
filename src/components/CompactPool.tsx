import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { usePoolExpansion } from './BoardPopover';
import { names } from './Champions';
import type { candidates } from '../domain/candidates';

type Option = ReturnType<typeof candidates>[number];

export function arrangePool(options: Option[], explicit: string[], bestFits: string[]) {
  const own = new Set(explicit);
  const available = options.filter((o) => !o.selected && !o.blocked);
  return [
    ...available.filter((o) => own.has(o.id)),
    ...available.filter((o) => !own.has(o.id)),
    ...options.filter((o) => o.blocked),
  ].map((option) => ({
    option,
    source: own.has(option.id) ? 'Pool' : bestFits.includes(option.id) ? 'Best fit' : 'Popular',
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
  explicit,
  bestFits,
  label,
  render,
  onClose,
}: {
  options: Option[];
  explicit: string[];
  bestFits: string[];
  label: string;
  render: (option: Option, close?: () => void) => ReactNode;
  onClose: () => void;
}) {
  return <PoolStrip items={arrangePool(options, explicit, bestFits)} {...{ label, render, onClose }} />;
}

export function PoolStrip<T extends { id: string; blocked?: boolean }>({
  items,
  label,
  render,
  onClose,
}: {
  items: { option: T; source?: string }[];
  label: string;
  render: (option: T, close?: () => void) => ReactNode;
  onClose?: () => void;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [limit, setLimit] = useState(0);
  const { open, close, trigger, grid } = usePoolExpansion();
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
      style={{ gridTemplateColumns: limit ? `repeat(${limit}, var(--tile)) var(--counter)` : 'var(--counter)' }}
    >
      <i className="pool-measure" aria-hidden="true" />
      {items.slice(0, limit).map(({ option, source }, i) => (
        <div
          className="pool-option"
          key={option.id}
          data-divider={(i > 0 && source !== 'Pool' && items[i - 1].source === 'Pool') || undefined}
        >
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
