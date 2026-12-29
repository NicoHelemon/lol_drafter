import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import './interaction.css';

// Keep the trigger in view. For a detailed inspection prefer the outside of
// the expansion, then the vertical gaps, then the space beside the portrait.
export function useHintPosition(anchor: HTMLElement, kind: 'command' | 'metric' | 'inspection' = 'command') {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const box = ref.current!;
    const grid = kind === 'inspection' ? anchor.closest('.pool-grid') : null;
    function position() {
      const a = anchor.getBoundingClientRect(),
        g = grid?.getBoundingClientRect();
      const w = box.offsetWidth,
        h = box.offsetHeight;
      const center = a.left + (a.width - w) / 2,
        middle = a.top + (a.height - h) / 2;
      let x = center,
        y = a.bottom + 8;
      const right = (r: DOMRect) => r.right + 16 + w <= innerWidth;
      const left = (r: DOMRect) => r.left >= w + 16;
      if (kind === 'metric' && a.top >= h + 16) y = a.top - h - 8;
      else if (g && (right(g) || left(g))) {
        x = right(g) ? g.right + 8 : g.left - w - 8;
        // Reserve space for the five rows and optional fit notes. A shorter
        // explanation should not move the matrix between adjacent tiles.
        y = Math.min(g.top, innerHeight - Math.max(h, 550) - 8);
      } else if (g && g.bottom + h + 16 <= innerHeight) y = g.bottom + 8;
      else if (g && g.top >= h + 16) y = g.top - h - 8;
      else if (y + h + 8 > innerHeight) {
        if (a.top >= h + 16) y = a.top - h - 8;
        else if (left(a) || right(a)) {
          x = left(a) && (!right(a) || a.left < innerWidth / 2) ? a.left - w - 8 : a.right + 8;
          const bar = kind === 'inspection' && !grid ? document.querySelector('.team-advantage') : null;
          y = bar ? Math.max(middle, bar.getBoundingClientRect().bottom + 8) : middle;
        } else y = a.top > innerHeight - a.bottom ? a.top - h - 8 : y;
      }
      const visible =
        a.width &&
        a.height &&
        a.bottom > 0 &&
        a.top < innerHeight &&
        a.right > 0 &&
        a.left < innerWidth &&
        (!g || (a.bottom > g.top && a.top < g.bottom));
      box.style.visibility = visible ? 'visible' : 'hidden';
      box.style.left = Math.round(Math.max(8, Math.min(x, innerWidth - w - 8))) + 'px';
      box.style.top = Math.round(Math.max(8, Math.min(y, innerHeight - h - 8))) + 'px';
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(anchor);
    observer.observe(box);
    if (grid) observer.observe(grid);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [anchor, kind]);
  return ref;
}
export function Hint({
  anchor,
  children,
  metric = false,
}: {
  anchor: HTMLElement;
  children: ReactNode;
  metric?: boolean;
}) {
  const ref = useHintPosition(anchor, metric ? 'metric' : 'command');
  return createPortal(
    <div ref={ref} role="tooltip" className={'dr-hint' + (metric ? ' analysis-tooltip' : '')}>
      {children}
    </div>,
    anchor.closest('dialog[open],[popover]:popover-open') ?? document.body,
  );
}

// Only opt-in controls get short hints. No per-button timers or native title.
export function CommandHints() {
  const [active, set] = useState<HTMLElement>();
  useEffect(() => {
    let timer = 0,
      target: HTMLElement | undefined,
      drag = false;
    const observer = new MutationObserver(() => {
      if (
        target &&
        (!target.isConnected ||
          !target.getClientRects().length ||
          (document.querySelector('dialog[open]') && !target.closest('dialog[open]')))
      )
        hide();
    });
    function hide() {
      window.clearTimeout(timer);
      target = undefined;
      observer.disconnect();
      set(undefined);
    }
    function enter(e: PointerEvent | FocusEvent) {
      const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-hint]') : null;
      if (
        !el ||
        drag ||
        (e instanceof PointerEvent && (e.pointerType !== 'mouse' || e.buttons)) ||
        el === target
      )
        return;
      hide();
      target = el;
      timer = window.setTimeout(
        () => {
          if (
            (document.querySelector('dialog[open]') && !el.closest('dialog[open]')) ||
            !el.isConnected ||
            !el.getClientRects().length ||
            el.matches('[aria-expanded=true]') ||
            (el.closest('.pool-grid') && el.matches('.pool-tile'))
          )
            return;
          if (
            !el.querySelector('.sr-only') &&
            (el.querySelector<HTMLElement>('.compact-label')?.offsetWidth ?? 2) > 1 &&
            el.dataset.hint === el.innerText.trim() &&
            el.scrollWidth <= el.clientWidth
          )
            return;
          set(el);
          observer.observe(document.body, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['hidden', 'open'],
          });
        },
        e.type === 'focusin' ? 160 : 360,
      );
    }
    function leave(e: PointerEvent | FocusEvent) {
      if (!(e.relatedTarget instanceof Node && target?.contains(e.relatedTarget))) hide();
    }
    function start() {
      drag = true;
      hide();
    }
    function end() {
      drag = false;
    }
    const ctrl = new AbortController();
    const options = { capture: true, signal: ctrl.signal };
    document.addEventListener('pointerover', enter, options);
    document.addEventListener('pointerout', leave, options);
    document.addEventListener('focusin', enter, options);
    document.addEventListener('focusout', leave, options);
    document.addEventListener('dragstart', start, options);
    document.addEventListener('drop', end, options);
    document.addEventListener('dragend', end, options);
    for (const event of ['pointerdown', 'keydown', 'scroll', 'click'])
      document.addEventListener(event, hide, options);
    window.addEventListener('blur', hide, options);
    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, []);
  return active ? <Hint anchor={active}>{active.dataset.hint}</Hint> : null;
}
