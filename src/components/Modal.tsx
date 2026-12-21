import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Visual';

export function Modal({
  children,
  label,
  style,
  close,
  outside = false,
  alert = false,
}: {
  children: ReactNode;
  label: string;
  style: string;
  close: () => void;
  outside?: boolean;
  alert?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const d = ref.current!,
      origin = document.activeElement;
    d.showModal();
    d.querySelector<HTMLElement>('[data-initial]')?.focus({ preventScroll: true });
    return () => {
      d.close();
      if (document.activeElement === document.body && origin instanceof HTMLElement && origin.isConnected)
        origin.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      role={alert ? 'alertdialog' : 'dialog'}
      aria-modal="true"
      aria-label={label}
      aria-describedby={alert ? id : undefined}
      className={'dr-modal ' + style}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key !== 'Tab') return;
        const buttons = e.currentTarget.querySelectorAll<HTMLElement>('button:enabled,input:enabled');
        const first = buttons[0],
          last = buttons[buttons.length - 1];
        if (document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault();
          (e.shiftKey ? last : first)?.focus();
        }
      }}
      onCancel={(e) => {
        e.preventDefault();
        e.stopPropagation();
        close();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (!outside || e.target !== ref.current) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
          close();
      }}
    >
      {alert ? <div id={id}>{children}</div> : children}
    </dialog>,
    document.body,
  );
}

type Question = { title: string; message: ReactNode; action: string; danger?: boolean };
// One decision per owner. An intervening version/permission change invalidates
// the decision even when the original state is subsequently restored.
export function useConfirmation(revision: string) {
  const alive = useRef(false);
  const [question, set] = useState<Question>();
  const pending = useRef<{ revision: string; resolve: (yes: boolean) => void } | null>(null);
  const [stale, invalidate] = useState(false);
  function answer(yes: boolean) {
    const current = pending.current;
    if (!current) return;
    pending.current = null;
    set(undefined);
    current.resolve(yes && !stale && revision === current.revision);
  }
  useLayoutEffect(() => {
    if (pending.current && pending.current.revision !== revision) invalidate(true);
  }, [revision]);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      pending.current?.resolve(false);
      pending.current = null;
    };
  }, []);
  useLayoutEffect(() => {
    if (!question) return;
    const back = () => answer(false);
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [question]);
  function ask(q: Question) {
    if (!alive.current || pending.current) return Promise.resolve(false);
    return new Promise<boolean>((resolve) => {
      pending.current = { revision, resolve };
      invalidate(false);
      set(q);
    });
  }
  const modal = question && (
    <Modal alert label={question.title} style="lib-confirm dr-confirm" close={() => answer(false)}>
      <header>
        <h2>{question.title}</h2>
        <button aria-label="Close confirmation" onClick={() => answer(false)}>
          <Icon name="close" />
        </button>
      </header>
      {stale ? (
        <p role="alert">
          This changed while you were reviewing it. Close and check the latest details before trying again.
        </p>
      ) : (
        <div className="dr-message">{question.message}</div>
      )}
      <footer>
        <button data-initial onClick={() => answer(false)}>
          Cancel
        </button>
        {!stale && (
          <button className={question.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>
            {question.action}
          </button>
        )}
      </footer>
    </Modal>
  );
  return [ask, modal] as const;
}
