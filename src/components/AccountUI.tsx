import type { InputHTMLAttributes, ReactNode } from 'react';
import GuideLink from './GuideLink';

const paths = {
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
  shield: 'M12 2l8 3v6q0 7-8 11-8-4-8-11V5z M8.5 11.5l2.5 2.5 4.5-5',
  key: 'M14 13a5.5 5.5 0 1 0-3-3l-8 8v3h4v-3h3v-2z M16 7h.1',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  close: 'M6 6l12 12M6 18 18 6',
  settings:
    'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2M16 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM18 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
};
type SymbolName = keyof typeof paths;
export function Glyph({ name }: { name: SymbolName }) {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

export function AccountHeader({
  title,
  subtitle,
  icon,
  busy,
  onClose,
}: {
  title: string;
  subtitle?: string;
  icon?: SymbolName;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <div className="access-head">
      <div className="access-top">
        <span className="access-logo">
          <svg width="22" height="22" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 1 23 12 12 23 1 12Z" fill="none" stroke="currentColor" strokeWidth="2" />
            <path fill="var(--gold)" d="M12 6 18 12 12 18 6 12Z" />
          </svg>
          <span>
            DRAFT<span>ROOM</span>
          </span>
        </span>
        <GuideLink />
        <button type="button" aria-label="Close account" disabled={busy} onClick={onClose}>
          <Glyph name="close" />
        </button>
      </div>
      <h2>
        {icon && <Glyph name={icon} />}
        {title}
      </h2>
      {subtitle && <p>{subtitle}</p>}
    </div>
  );
}

export function AccountField({
  caption,
  icon,
  action,
  ...input
}: InputHTMLAttributes<HTMLInputElement> & { caption: string; icon: SymbolName; action?: ReactNode }) {
  return (
    <div className="access-field">
      <label>
        {caption}
        <span>
          <Glyph name={icon} />
          <input {...input} />
        </span>
      </label>
      {action}
    </div>
  );
}

export function AccessSwitch({
  mode,
  busy,
  select,
}: {
  mode: 'signup' | 'signin';
  busy: boolean;
  select: (mode: 'signup' | 'signin') => void;
}) {
  return (
    <div className="access-switch" role="tablist" aria-label="Account access">
      {(['signin', 'signup'] as const).map((key) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={'tab-' + key}
          aria-selected={key === mode}
          tabIndex={key === mode ? 0 : -1}
          aria-controls="access-fields"
          disabled={busy}
          onClick={() => {
            if (key !== mode) select(key);
          }}
          onKeyDown={(e) => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
            e.preventDefault();
            const next =
              e.key === 'Home'
                ? 'signin'
                : e.key === 'End'
                  ? 'signup'
                  : mode === 'signin'
                    ? 'signup'
                    : 'signin';
            if (next !== mode) select(next);
          }}
        >
          {key === 'signin' ? 'Sign in' : 'Create account'}
        </button>
      ))}
    </div>
  );
}
