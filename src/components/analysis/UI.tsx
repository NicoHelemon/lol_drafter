import { useLayoutEffect, useState, useRef, type ReactNode } from 'react';
import type { Role } from '../../domain/types';
import { byId } from '../../data/provider';
import { Icon, roles } from '../Visual';
export { Icon };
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
