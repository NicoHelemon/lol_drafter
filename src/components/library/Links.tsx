import { useEffect, useRef, useState, type ReactNode } from 'react';
import { shared } from '../../lib/shared';
import { errorMessage } from '../../lib/errors';
import { readAccount, type Account } from '../../lib/accounts';
import { ROLES, type LinkedPlayer } from '../../domain/types';
import { Position, Rank, LinkedMark } from './Preview';
import { Portrait, names } from '../Champions';
import './sharing.css';

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="share-modal"
      aria-label={title}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2>{title}</h2>
        <button aria-label="Close panel" onClick={close}>
          ×
        </button>
      </header>
      {children}
    </dialog>
  );
}
type Grant = { id: string; name: string; ref?: string; teams: string[] };
export function Consent({ grant, done }: { grant: Grant; done: () => Promise<void> }) {
  const [open, show] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState('');
  const stop = !!grant.ref;
  async function submit() {
    wait(true);
    fail('');
    try {
      await shared('consent', { space: grant.id, sharing: !stop, previous: grant.ref ?? null });
      show(false);
      await done();
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        disabled={busy}
        onClick={() => {
          fail('');
          show(true);
        }}
      >
        {stop ? 'Stop sharing my profile' : 'Share my player profile'}
      </button>
      {open && (
        <Modal
          title={stop ? 'Stop sharing?' : 'Share your player profile?'}
          close={() => {
            if (!busy) show(false);
          }}
        >
          {stop ? (
            <>
              <p>
                Members of <b>{grant.name}</b> will lose access to your linked profile. Your personal profile
                stays intact.
              </p>
              <p>
                {grant.teams.length
                  ? 'Your positions will become vacant in ' +
                    grant.teams.length +
                    ' ' +
                    (grant.teams.length === 1 ? 'team' : 'teams') +
                    ' including any being edited.'
                  : 'No team currently uses your profile.'}
              </p>
              {grant.teams.length > 0 && (
                <ul>
                  {grant.teams.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <>
              <p>
                Current and future members of <b>{grant.name}</b> can see your display name, main role, rank
                and five champion pools. They can use your profile in teams, rooms and analyses.
              </p>
              <p>Your profile stays synchronized. Only you can edit it.</p>
            </>
          )}
          <p>Existing imports remain independent.</p>
          {error && <p role="alert">{error}</p>}
          <footer>
            <button disabled={busy} onClick={() => show(false)}>
              Cancel
            </button>
            <button className={stop ? 'danger' : 'primary'} disabled={busy} onClick={submit}>
              {stop ? 'Stop sharing' : 'Share profile'}
            </button>
          </footer>
        </Modal>
      )}
    </>
  );
}
export function MyShares() {
  const [list, set] = useState<Grant[]>(),
    [open, show] = useState(false);
  async function refresh() {
    try {
      const result = await shared<Grant[]>('permissions');
      if (Array.isArray(result)) set(result);
    } catch {
      set(undefined);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  if (!list) return null;
  return (
    <>
      <button
        className="profile-links"
        onClick={() => {
          void refresh();
          show(true);
        }}
      >
        Shared with {list.length} {list.length === 1 ? 'library' : 'libraries'}
      </button>
      {open && (
        <Modal title="Profile sharing" close={() => show(false)}>
          <p>
            Saved changes update your linked profile in every listed library. Share from Members in a shared
            library.
          </p>
          {list.map((g) => (
            <div key={g.id} className="member-row">
              <b>
                {g.name}
                {list.filter((x) => x.name === g.name).length > 1 && ' (' + g.id.slice(0, 6) + ')'}
              </b>
              <Consent key={g.ref} grant={g} done={refresh} />
            </div>
          ))}
        </Modal>
      )}
    </>
  );
}
export function LinkedDetails({
  player,
  close,
  edit,
}: {
  player: LinkedPlayer;
  close: () => void;
  edit: (account: Account) => void;
}) {
  const [error, fail] = useState('');
  return (
    <Modal title="Linked profile" close={close}>
      <h3>
        <LinkedMark player={player} />
        {player.name}
      </h3>
      <div className="member-row">
        <Position role={player.main_role} />
        <Rank rank={player.rank} />
      </div>
      <p>
        {player.self
          ? 'Saved changes update your profile in all libraries you share it with.'
          : 'This profile is managed by ' + player.name + '.'}
      </p>
      {ROLES.map((role) => (
        <div key={role} className="linked-row">
          <Position role={role} />
          <div>
            {player.role_pools[role].length ? (
              player.role_pools[role].map((id) => (
                <span key={id} data-hint={names[id]}>
                  <Portrait id={id} />
                  <small>{names[id]}</small>
                </span>
              ))
            ) : (
              <small>No champions</small>
            )}
          </div>
        </div>
      ))}
      {error && <p role="alert">{error}</p>}
      {player.self && (
        <footer>
          <button
            className="primary"
            onClick={async () => {
              try {
                const a = await readAccount();
                if (!a) throw Error('Sign in again');
                edit(a);
              } catch (e) {
                fail(errorMessage(e));
              }
            }}
          >
            Edit my profile
          </button>
        </footer>
      )}
    </Modal>
  );
}
