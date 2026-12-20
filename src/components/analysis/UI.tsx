import { useLayoutEffect, useState, useRef, type ReactNode } from 'react';
import Top from './roles/top.svg';
import Jungle from './roles/jungle.svg';
import Mid from './roles/middle.svg';
import ADC from './roles/bottom.svg';
import Support from './roles/utility.svg';
import type { Role } from '../../domain/types';
import { byId } from '../../data/provider';
const roles: Record<Role, string> = { Top, Jungle, Mid, ADC, Support };
const paths = {
  right: 'm9 5 7 7-7 7',
  facts: 'M4 3h16v18H4zM8 8h8M8 12h8M8 16h5',
  undo: 'M9 4 4 9l5 5 M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 4l5 5-5 5 M20 9H10a6 6 0 0 0 0 12h3',
  reset: 'M3 11a9 9 0 1 1 2.7 7M3 4v7h7',
  analyze: 'M3 3v18h18M7 16v-4m5 4V5m5 11V9',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  best: 'm12 2 2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2Z M20 2v4m-2-2h4',
  ban: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM5.6 5.6l12.8 12.8',

  link: 'M4 3v18M4 5c6-5 10 4 16-1v11c-6 5-10-4-16 1',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  down: 'm5 9 7 7 7-7',
  back: 'M20 12H4m7 7-7-7 7-7',
  check: 'm4 12 5 5L20 6',
  import: 'M12 3v12l-5-5m5 5 5-5M4 15v5h16v-5',
  user: 'M20 21v-2a6 6 0 0 0-6-6h-4a6 6 0 0 0-6 6v2M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  menu: 'M5 12h.1M12 12h.1M19 12h.1',
  team: 'M12 2 3 5v6q0 6 9 11 9-5 9-11V5ZM12 3v18',
  sliders: 'M4 7h6m4 0h6M4 17h10m4 0h2M10 4v6h4V4ZM14 14v6h4v-6Z',

  chart: 'M2 18h20M3 15 7 9l4 3 6-8 4 6',
};
export function Icon({ name, size = 16 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      className="ic"
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'menu' ? 3.4 : 1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Face({ id }: { id: string }) {
  return (
    <span className="pic face">
      <img alt="" src={byId[id]?.portrait} />
    </span>
  );
}
export function RolePic({ role }: { role: Role }) {
  return <img className="pic role" alt="" src={roles[role]} />;
}
export function Dialog({
  title,
  label,
  close,
  children,
  style = '',
  dismiss = 'Close',
}: {
  title: ReactNode;
  label: string;
  close: () => void;
  children: ReactNode;
  style?: string;
  dismiss?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    d.showModal();
    d.querySelector<HTMLInputElement>('input')?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className={style}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          const r = ref.current.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
        }
      }}
    >
      <div className="modalhead">
        <h2>{title}</h2>
        <button className="ib" aria-label={dismiss} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function ReportDialog({
  label,
  children,
  kind = 'calculation',
}: {
  label: string;
  children: ReactNode;
  kind?: 'calculation' | 'worst';
}) {
  const [open, setOpen] = useState(false);
  const icon = kind === 'worst' ? 'chart' : 'facts';
  return (
    <>
      <button className="plain report-link" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Icon name={icon} />
        {label}
        <Icon name="right" size={12} />
      </button>
      {open && (
        <Dialog
          label={label}
          title={
            <>
              <Icon name={icon} size={19} />
              {label}
            </>
          }
          close={() => setOpen(false)}
          style={'report ' + kind}
        >
          <div className="report-content">{children}</div>
        </Dialog>
      )}
    </>
  );
}
