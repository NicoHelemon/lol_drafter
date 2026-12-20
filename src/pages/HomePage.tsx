import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Account } from '../lib/accounts';
import ContextPanel from '../components/ContextPanel';
import { dailyArt } from './homeArt';
import './home.css';

const paths = {
  draft:
    'M3 3l4.7 1.2L18 14.5l-3.5 3.4L4.2 7.6z M13 19.5l6.5-6.5 M17 16.5l4 4 M14.5 7.2l3-3L22 3l-1.2 4.6-3 3 M10.5 19.5L4 13 M7.2 16.4L3 20.6 M6 14.6l2.7-2.7',
  analysis: 'M3 3v18h18 M7 16v-5 M12 16V6 M17 16v-3 M22 16V9',
  library: 'M3 4h4v16H3z M10 4v16 M14 5l4-1 4 15-4 1z M3 8h4 M3 16h4 M15 9l4-1',
  arrow: 'M4 12h16 M13 5l7 7-7 7',
  book: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  user: 'M5 21v-2q0-5 7-5t7 5v2 M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
  team: 'M3 20v-2q0-4 6-4t6 4v2 M5.5 7.5a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0 M16 4.5a3.5 3.5 0 0 1 0 6.2 M17 14q4 0 4 4v2',
  down: 'M6 9l6 6 6-6',
  x: 'M6 6l12 12M18 6L6 18',
  login: 'M14 3h6v18h-6 M3 12h12 M10 7l5 5-5 5',
  gear: 'M9 3l1-1h4l1 3 3 1 2 0 2 4-2 2v2l1 2-2 3h-3l-2 3h-4l-2-3H5l-2-3 1-3v-2L2 9l2-4h3z M8.5 12a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0',
};
function Icon({ name, size = 17 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

function Scenery({ wanted, joining }: { wanted: number; joining: boolean }) {
  const [art] = useState(() => dailyArt(Date.now()));
  const [loaded, setLoaded] = useState<Record<number, boolean>>({});
  const [active, setActive] = useState(0);
  // Keep the previous frame in place while a requested image is loading or unavailable.
  useEffect(() => {
    if (loaded[wanted]) setActive(wanted);
  }, [wanted, loaded]);
  return (
    <div className="home-art" aria-hidden="true">
      {art.slice(0, joining ? 1 : 3).map(({ name, src, mobile, desktop, y }, i) => (
        <img
          key={name}
          alt=""
          src={src}
          style={
            {
              '--desktop-x': desktop + '%',
              '--narrow-x': desktop - 3 + '%',
              '--mobile-x': mobile + '%',
              '--mobile-y': y + '%',
            } as CSSProperties
          }
          fetchPriority={i === 0 ? 'high' : 'low'}
          decoding="async"
          className={loaded[i] && i === active ? 'visible' : ''}
          onLoad={() => setLoaded((prev) => ({ ...prev, [i]: true }))}
        />
      ))}
    </div>
  );
}

type Props = {
  account: Account | null;
  local: boolean;
  busy: boolean;
  joining: boolean;
  name: string;
  setName: (value: string) => void;
  enter: () => void;
  library: () => void;
  signOut: () => void;
  profile: (settings?: boolean) => void;
  error: string;
  dismiss: () => void;
};
function Header({ account, busy, profile, signOut, joining }: Props) {
  const [anchor, show] = useState<HTMLButtonElement>();
  return (
    <header className="home-header">
      <div className="home-logo">
        <svg width="29" height="29" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 1L23 12L12 23L1 12Z M12 6L18 12L12 18L6 12Z"
            fill="none"
            stroke="#f2ce87"
            strokeWidth="1.6"
          />
          <path d="M12 7L17 12L12 17Z" fill="#f2ce87" />
        </svg>
        <span>
          DRAFT<em>ROOM</em>
        </span>
      </div>
      <nav>
        <a
          href="/guide"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="User guide (opens in a new tab)"
          title="Open the visual user guide in a new tab"
        >
          <Icon name="book" />
          <span>User guide</span>
        </a>
        {(account || !joining) && <i />}
        {account ? (
          <>
            <button
              disabled={busy}
              className="home-id"
              aria-label="Account menu"
              aria-expanded={!!anchor}
              onClick={(e) => show(anchor ? undefined : e.currentTarget)}
            >
              <Icon name="user" />
              <span>{account.profile?.display_name || 'Player'}</span>
              <Icon name="down" size={15} />
            </button>
            {anchor && (
              <ContextPanel anchor={anchor} alignRight label="Account" close={() => show(undefined)}>
                <button onClick={() => profile()}>
                  <Icon name="user" />
                  My profile
                </button>
                <button onClick={() => profile(true)}>
                  <Icon name="gear" />
                  Account settings
                </button>
                <button onClick={signOut}>
                  <Icon name="login" />
                  Sign out
                </button>
              </ContextPanel>
            )}
          </>
        ) : (
          !joining && (
            <button disabled={busy} className="home-id" onClick={() => profile()}>
              <Icon name="user" />
              Sign in
            </button>
          )
        )}
      </nav>
    </header>
  );
}

function Entry({
  joining,
  account,
  busy,
  name,
  setName,
  enter,
  profile,
  error,
  dismiss,
  close,
}: Props & { close?: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    el.querySelector('input')?.focus();
    return () => el.close();
  }, []);
  const form = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy && name.trim()) enter();
      }}
    >
      <h1 id="entry-title">
        <Icon name={joining ? 'team' : 'draft'} size={24} />
        {joining ? 'Join room' : 'Create room'}
      </h1>
      <p>
        {joining
          ? account
            ? 'Join as ' + name + '.'
            : 'Choose a name to join the room as a guest.'
          : 'Start solo or invite friends with a link. No account required.'}
      </p>
      {!account && (
        <>
          <label htmlFor="entry-name">Display name</label>
          <input
            id="entry-name"
            autoComplete="nickname"
            required
            maxLength={32}
            value={name}
            disabled={busy}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
          />
        </>
      )}
      {error && (
        <p role="alert">
          {error}
          <button type="button" onClick={dismiss} aria-label="Dismiss error">
            <Icon name="x" />
          </button>
        </p>
      )}
      <button
        className="home-submit"
        disabled={!name.trim() || busy || account?.profile?.onboarding_complete === false}
      >
        {busy ? (joining ? 'Joining…' : 'Creating…') : joining ? 'Join room' : 'Create room'}{' '}
        <Icon name="arrow" />
      </button>
      {!account && (
        <button
          className="home-link"
          type="button"
          disabled={busy}
          onClick={() => {
            close?.();
            profile();
          }}
        >
          Sign in
        </button>
      )}
      {joining && (
        <a className="home-link" href="/">
          Back to home
        </a>
      )}
    </form>
  );
  return joining ? (
    <div className="home-entry">{form}</div>
  ) : (
    <dialog
      className="home-entry"
      ref={dialog}
      aria-labelledby="entry-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close?.();
      }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (!busy && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom))
          close?.();
      }}
    >
      <button className="home-close" aria-label="Close" disabled={busy} onClick={close}>
        <Icon name="x" />
      </button>
      {form}
    </dialog>
  );
}

export default function HomePage(props: Props) {
  const { account, busy, joining, local, enter, library, error, dismiss, name, profile } = props;
  const [creating, setCreating] = useState(false);
  const [wanted, setWanted] = useState(0);
  const timer = useRef<number>(undefined);
  function cancel() {
    window.clearTimeout(timer.current);
  }
  useEffect(() => cancel, []);
  function preview(i: number) {
    return {
      onPointerEnter: (e: React.PointerEvent) => {
        cancel();
        if (e.pointerType === 'mouse') timer.current = window.setTimeout(() => setWanted(i), 120);
      },
      onPointerLeave: cancel,
      onFocus: (e: React.FocusEvent) => {
        if (e.currentTarget.matches(':focus-visible')) {
          cancel();
          setWanted(i);
        }
      },
    };
  }
  function create() {
    if (account) {
      if (name.trim() && account.profile?.onboarding_complete !== false) enter();
      else profile();
    } else {
      dismiss();
      setCreating(true);
    }
  }
  return (
    <div className="home-page">
      <Scenery wanted={wanted} joining={joining} />
      <Header {...props} />
      <main className="home-body">
        <div className="home-actions">
          {account?.profile?.onboarding_complete === false ? (
            <button className="home-hint" onClick={() => profile()}>
              Open My profile to finish setup or set up later.
            </button>
          ) : (
            account &&
            (!account.loginName || !account.hasPassword) && (
              <button className="home-hint" onClick={() => profile(true)}>
                Finish setting up your login in Account settings.
              </button>
            )
          )}
          {joining ? (
            <Entry {...props} />
          ) : (
            <>
              <button
                className="home-card"
                disabled={busy}
                aria-label="Create room"
                aria-describedby="draft-desc"
                onClick={create}
                {...preview(0)}
              >
                <span className="home-copy">
                  <span className="home-title">
                    <Icon name="draft" />
                    Live draft
                  </span>
                  <span className="home-desc" id="draft-desc">
                    Enter picks and bans in real time. Get recommendations based on your team’s champion pools.
                  </span>
                </span>
                <span className="home-cta">
                  Create room <Icon name="arrow" />
                </span>
              </button>
              <a
                className="home-card"
                href="/analysis"
                aria-label="Open analysis"
                aria-describedby="analysis-desc"
                {...preview(1)}
              >
                <span className="home-copy">
                  <span className="home-title">
                    <Icon name="analysis" />
                    Draft analysis
                  </span>
                  <span className="home-desc" id="analysis-desc">
                    Explore thousands of possible compositions. Compare your options, identify threats and find
                    impactful bans.
                  </span>
                </span>
                <span className="home-cta">
                  Open analysis <Icon name="arrow" />
                </span>
              </a>
              <div className="home-shelf">
                <button
                  className="home-card home-library"
                  disabled={busy}
                  aria-label="Library"
                  aria-describedby="library-desc"
                  onClick={library}
                  {...preview(2)}
                >
                  <Icon name="library" size={23} />
                  <span className="home-copy">
                    <span className="home-title">Library</span>
                    <span className="home-desc" id="library-desc">
                      Players, teams and champion pools
                    </span>
                  </span>
                  <span className="home-cta">
                    <Icon name="arrow" />
                  </span>
                </button>
              </div>
              {creating && !account && (
                <Entry
                  {...props}
                  close={() => {
                    setCreating(false);
                    dismiss();
                  }}
                />
              )}
              {error && !creating && (
                <div role="alert">
                  {error}
                  <button aria-label="Dismiss error" onClick={dismiss}>
                    <Icon name="x" />
                  </button>
                </div>
              )}
            </>
          )}
          {local && <small>Local demo (saved in this browser only)</small>}
        </div>
      </main>
    </div>
  );
}
