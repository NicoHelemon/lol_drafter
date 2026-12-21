import { useLayoutEffect, useRef, type ReactNode } from 'react';
import './context-panel.css';

// Use the browser's top layer so the panel also works inside a clipped board.
export default function ContextPanel({
  anchor,
  label,
  children,
  close,
  alignRight = false,
}: {
  anchor: HTMLButtonElement;
  label: string;
  children: ReactNode;
  close: () => void;
  alignRight?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const panel = ref.current!;
    function place() {
      const r = anchor.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = panel;
      const below = r.bottom + 6;
      panel.style.left = Math.max(8, Math.min(alignRight ? r.right - w : r.left, innerWidth - w - 8)) + 'px';
      panel.style.top = Math.max(8, below + h > innerHeight - 8 ? r.top - h - 6 : below) + 'px';
    }
    panel.showPopover();
    place();
    panel.querySelector('button')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      panel.hidePopover();
      if (document.activeElement === document.body || panel.contains(document.activeElement))
        anchor.focus({ preventScroll: true });
    };
  }, [anchor, alignRight]);
  return (
    <div
      ref={ref}
      className="context-panel"
      role="group"
      aria-label={label}
      popover="auto"
      onToggle={(e) => {
        if (!e.currentTarget.matches(':popover-open')) close();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && e.relatedTarget !== anchor && !e.currentTarget.contains(e.relatedTarget)) close();
      }}
      onClick={(e) => {
        if ((e.target as Element).closest('button')) close();
      }}
    >
      {children}
    </div>
  );
}
