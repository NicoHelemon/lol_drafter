import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

// Fixed positioning keeps the row geometry unchanged. Re-anchor on resize,
// scrolling and asynchronous changes to the contents.
export function useBoardPopover(
  open: boolean,
  close: () => void,
  button: RefObject<HTMLButtonElement | null>,
  panel: RefObject<HTMLDivElement | null>,
  align: 'ban' | 'trigger' | 'center' | 'viewport-end' | 'advantage' | 'swaps' = 'trigger',
  opener?: RefObject<HTMLButtonElement | null>,
) {
  const dismiss = useRef(close);
  dismiss.current = close;
  useLayoutEffect(() => {
    const trigger = button.current,
      box = panel.current;
    if (!open || !trigger || !box) return;
    const origin = align === 'ban' ? trigger.parentElement! : trigger;
    function position() {
      if (!trigger || !box) return;
      const anchor = align === 'advantage' ? trigger.closest('.team-advantage') ?? trigger : origin;
      const rect = anchor.getBoundingClientRect(),
        below = innerHeight - rect.bottom - 14,
        above = rect.top - 14;
      const up = (align === "swaps" && above > 110) || below < box.scrollHeight && above > below;
      box.style.maxHeight =
        Math.max(100, Math.min(innerHeight * (align === 'center' ? 0.49 : 0.76), up ? above : below)) + 'px';
      const right =
        align === 'viewport-end'
          ? innerWidth - 8
          : Math.min(
              align === 'center' || align === 'advantage' ? rect.left + (rect.width + box.offsetWidth) / 2 : rect.right,
              innerWidth - 8,
            );
      box.style.left = Math.max(8, align === 'ban' ? Math.min(rect.left,innerWidth - box.offsetWidth - 8) : right - box.offsetWidth) + 'px';
      box.style.top =
        Math.max(
          8,
          Math.min(
            up ? rect.top - box.offsetHeight - 6 : rect.bottom + 6,
            innerHeight - box.offsetHeight - 8,
          ),
        ) + 'px';
    }
    function outside(e: Event) {
      if (e.target instanceof Element && e.target.closest('.dr-confirm')) return;
      if (e.target instanceof Node && !box?.contains(e.target) && !origin.contains(e.target))
        dismiss.current();
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const parent = trigger?.closest('dialog[open]');
      if (!document.querySelector('dialog[open]') || (parent && parent.contains(e.target as Node))) {
        e.preventDefault();
        e.stopPropagation();
        dismiss.current();
        const originButton=opener?.current;
        (originButton?.isConnected ? originButton : trigger)?.focus({ preventScroll: true });
      }
    }
    function drag() {
      if (box?.hasAttribute('data-mode')) dismiss.current();
    }
    document.addEventListener('dragstart', drag);
    position();
    const observer = new ResizeObserver(position);
    observer.observe(box);
    observer.observe(origin);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('dragstart', drag);
      observer.disconnect();
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open, button, panel, align, opener]);
}

export default function BoardPopover({
  label,
  children,
  title,
  className = '',
  show = false,
  forced = false,
}: {
  label: ReactNode;
  title?: string;
  children: ReactNode;
  className?: string;
  show?: boolean | string;
  forced?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const open = expanded || forced;
  useLayoutEffect(() => {
    if (show) setExpanded(true);
  }, [show]);
  useBoardPopover(open, () => setExpanded(false), button, panel);
  return (
    <div className={'board-pop ' + className}>
      <button
        ref={button}
        data-hint={title}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setExpanded(!expanded)}
      >
        {label}
      </button>
      <div className="board-flyout" ref={panel} hidden={!open} id={id}>
        {children}
      </div>
    </div>
  );
}

// Use the top layer only in clipped panels. All three boards share the same
// hover bridge, pinning and dismissal rules.
export function usePoolExpansion(topLayer = false) {
  const button = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'closed' | 'hover' | 'pinned'>('closed');
  const timer = useRef<number>(0),
    keyboard = useRef(false);
  const open = mode !== 'closed';
  const cancel = () => window.clearTimeout(timer.current);
  const close = () => {
    cancel();
    setMode('closed');
  };
  useLayoutEffect(() => cancel, []);
  useLayoutEffect(() => {
    if (!open || !topLayer) return;
    const el = panel.current!;
    el.showPopover();
    return () => {
      if (el.matches(':popover-open')) el.hidePopover();
    };
  }, [open, topLayer]);
  useBoardPopover(open, close, button, panel, topLayer ? 'center' : 'trigger');
  useLayoutEffect(() => {
    if (mode === 'pinned' && keyboard.current) {
      keyboard.current = false;
      panel.current
        ?.querySelector<HTMLElement>('button:enabled,[tabindex="0"]')
        ?.focus({ preventScroll: true });
    }
  }, [mode]);
  function enter(e: React.PointerEvent) {
    cancel();
    if (open || e.pointerType !== 'mouse' || e.buttons) return;
    function reveal() {
      const trigger = button.current;
      if (!trigger?.matches(':hover') || document.querySelector('[data-dragging],.dragging')) return;
      if (document.querySelector('[data-mode="hover"]')) {
        timer.current = window.setTimeout(reveal, 90);
        return;
      }
      if (
        document.querySelector(
          '[data-mode="pinned"],.board-flyout:not([hidden]),.swap-content:not([hidden]),[popover]:popover-open',
        )
      )
        return;
      setMode('hover');
    }
    timer.current = window.setTimeout(reveal, 150);
  }
  function leave() {
    cancel();
    if (mode === 'hover') timer.current = window.setTimeout(close, 230);
  }
  function pin() {
    cancel();
    setMode('pinned');
  }
  return {
    open,
    close,
    trigger: {
      ref: button,
      'aria-expanded': open,
      onPointerEnter: enter,
      onPointerLeave: leave,
      onClick: (e: React.MouseEvent) => {
        keyboard.current = e.detail === 0;
        if (mode === 'pinned') close();
        else pin();
      },
    },
    grid: {
      ref: panel,
      'data-mode': mode,
      onPointerEnter: cancel,
      onPointerLeave: leave,
      onFocusCapture: pin,
    },
  };
}
