import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Hint } from './Hint';
import type { Coverage } from '../analysis/model';

type Props = {
  children: ReactNode;
  text: string;
  label?: string;
  onSort?: () => void;
};

// The label is also the help target. With touch, let users read first and sort
// only on a second tap. Keyboard activation and mouse clicks sort immediately.
export function MetricHelp({ children, text, label, onSort }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const touch = useRef<'open' | 'activate' | undefined>(undefined);
  const [anchor, setAnchor] = useState<HTMLElement>();
  const [pending, delayHelp] = useState<HTMLElement>();
  const [tapped, setTapped] = useState(false);
  function hide() {
    delayHelp(undefined);
    setAnchor(undefined);
    setTapped(false);
  }
  function show(element: HTMLElement, delayed = false) {
    delayHelp(delayed ? element : undefined);
    if (!delayed) setAnchor(element);
  }
  useEffect(() => {
    if (!pending) return;
    const timer = window.setTimeout(() => {
      if (pending.matches(':hover')) show(pending);
      else hide();
    }, 320);
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };
    window.addEventListener('keydown', esc);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', esc);
    };
  }, [pending]);
  const visible = !!anchor;
  useEffect(() => {
    if (!visible) return;
    const dismiss = (event: Event) => {
      if (!button.current?.contains(event.target as Node)) hide();
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };
    // Tabbing to an off-screen label can scroll the page after focus.
    // Keep its help anchored while the control remains in view.
    const reposition = () => {
      const el = button.current;
      if (el && document.activeElement === el && !tapped) {
        const rect = el.getBoundingClientRect();
        if (
          rect.bottom > 0 &&
          rect.top < window.innerHeight &&
          rect.right > 0 &&
          rect.left < window.innerWidth
        ) {
          show(el);
          return;
        }
      }
      hide();
    };
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('keydown', esc);
    window.addEventListener('scroll', reposition, true);
    window.addEventListener('resize', reposition);
    return () => {
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', esc);
      window.removeEventListener('scroll', reposition, true);
      window.removeEventListener('resize', reposition);
    };
  }, [visible, tapped]);
  return (
    <>
      <button
        ref={button}
        type="button"
        className={onSort ? 'th recommendation-sort' : 'analysis-help'}
        aria-label={label}
        aria-description={text}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse' && !e.buttons) show(e.currentTarget, true);
        }}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') hide();
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'touch') {
            touch.current = undefined;
            return;
          }
          touch.current = visible && tapped ? 'activate' : 'open';
        }}
        onPointerCancel={() => {
          touch.current = undefined;
        }}
        onFocus={(e) => {
          if (!touch.current) show(e.currentTarget);
        }}
        onBlur={hide}
        onClick={(e) => {
          const tap = e.detail > 0 ? touch.current : undefined;
          touch.current = undefined;
          if (onSort && tap !== 'open') {
            onSort();
            hide();
            return;
          }
          if (tap === 'activate') {
            hide();
            return;
          }
          e.currentTarget.focus({ preventScroll: true });
          setTapped(!!tap);
          show(e.currentTarget);
        }}
      >
        {children}
      </button>
      {anchor && (
        <Hint anchor={anchor} metric>
          {text}
          {onSort && tapped && <b>Tap again to sort.</b>}
        </Hint>
      )}
    </>
  );
}
export function CoverageWarning({ coverage }: { coverage: Coverage }) {
  const { missing, one, total } = coverage;
  if (!missing && !one) return null;
  const format = (v: number) => (v > 0 && v < 0.001 ? '<0.001' : Number(v.toFixed(3)));
  return (
    <span className="coverage-warning">
      <MetricHelp
        label="Incomplete interaction coverage"
        text={`Of ${total} pairs per scenario, ${format(missing)} are unknown and ${format(one)} have only one direction on average. Unknown interactions contribute zero. See Calculation details for the breakdown.`}
      >
        ⚠
      </MetricHelp>
    </span>
  );
}
