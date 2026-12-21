import { useConfirmation } from '../Modal';
import { Icon } from '../Visual';
import { Modal, Consent } from './Links';
import { useEffect, useRef, useState } from 'react';
import { shared, snapshot, inviteCode, type Snapshot, type Space } from '../../lib/shared';
import { errorMessage } from '../../lib/errors';
import type { ScoutPlayer } from '../../domain/types';
import type { Spaces } from './useSpaces';
import './sharing.css';

type Panel = 'choose' | 'create' | 'members' | 'invite' | 'delete' | 'copy' | 'rename';
function spaceName(s: Space, list: Space[]) {
  return (
    s.name +
    (list.filter((x) => x.name === s.name).length > 1 ? ' (' + s.id.slice(0, 6) + ')' : '') +
    ' — ' +
    (s.owner ? 'Owner' : 'Member')
  );
}
export function Source({
  scope,
  disabled,
  onChange,
}: {
  scope: Spaces;
  disabled: boolean;
  onChange: () => void;
}) {
  return scope.ready ? (
    <select
      aria-label="Source library"
      disabled={disabled}
      value={scope.space}
      onFocus={() => void scope.refresh(scope.space)}
      onChange={(e) => {
        scope.select(e.target.value);
        onChange();
      }}
    >
      <option value="">My library — Private</option>
      {scope.spaces.map((s) => (
        <option key={s.id} value={s.id}>
          {spaceName(s, scope.spaces)}
        </option>
      ))}
    </select>
  ) : null;
}
export function Sharing({
  scope,
  view,
  sync,
  allow,
  blocked,
  copy,
  notify,
}: {
  scope: Spaces;
  view?: Snapshot;
  sync: () => Promise<void>;
  allow: () => Promise<boolean>;
  blocked: boolean;
  copy?: ScoutPlayer;
  notify: (msg: string) => void;
}) {
  const scouting = view?.players.filter((p) => p.kind !== 'linked').length ?? 0;
  const mine = view?.links?.find((p) => p.self);
  const [panel, open] = useState<Panel>(),
    [name, setName] = useState(''),
    [dest, target] = useState(''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [copied, mark] = useState(false);
  const { space, spaces } = scope;
  const [ask, confirmation] = useConfirmation(
    JSON.stringify([space, view?.revision, view?.owner, panel, blocked, copy?.version, dest]),
  );
  const [code, clear] = useState(() => inviteCode());
  const [invitation, describe] = useState<{ name: string; joined: boolean; id: string }>();
  useEffect(() => {
    if (!code) return;
    let live = true;
    shared<{ name: string; joined: boolean; id: string }>('invitation', { code, accept_link: false })
      .then((i) => {
        if (live) describe(i);
      })
      .catch((e) => {
        if (live) fail(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [code]);
  function dismiss() {
    history.replaceState(history.state, '', location.pathname);
    clear('');
    fail('');
  }
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    fail('');
    try {
      await fn();
    } catch (e) {
      fail(errorMessage(e));
    } finally {
      wait(false);
    }
  }
  function show(next?: Panel) {
    if (busy) return;
    open(next);
    setName(next === 'rename' ? (view?.name ?? '') : '');
    fail('');
    mark(false);
    target(space ? '' : (spaces[0]?.id ?? ''));
  }
  async function manage(action: string, person?: string) {
    if (space && view && action !== 'create' && (await snapshot(space)).revision !== view.revision) {
      await sync();
      throw Error('This library changed. Review the latest details before trying again.');
    }
    const id = await shared<string | null>('manage', {
      space: space || null,
      action,
      label: name,
      person: person ?? null,
      counts: view ? [scouting, view.teams.length] : null,
    });
    if (action === 'create' || !id) {
      open(undefined);
      await scope.refresh(id ?? '');
      return;
    }
    if (action === 'transfer' || action === 'rename') open(undefined);
    await sync();
    await scope.refresh(space);
  }
  if (code)
    return (
      <Modal title="Library invitation" close={dismiss}>
        {invitation && (
          <>
            <h3>
              {invitation.joined ? 'Already a member of ' : 'You’ve been invited to '}
              {invitation.name}
            </h3>
            <p>
              Members can view, edit and delete shared players and teams. Your personal profile stays private.
            </p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button disabled={busy} onClick={dismiss}>
            Cancel
          </button>
          {invitation && (
            <button
              disabled={busy}
              className="primary"
              onClick={() =>
                void run(async () => {
                  const info = await shared<{ id: string }>('invitation', { code, accept_link: true });
                  dismiss();
                  await scope.refresh(info.id);
                })
              }
            >
              {invitation.joined ? 'Open library' : 'Join library'}
            </button>
          )}
        </footer>
      </Modal>
    );
  if (!scope.ready) return <span className="local-library">My library</span>;
  const titles = {
    choose: 'Switch library',
    create: 'Create library',
    members: 'Members',
    invite: 'Invite members',
    delete: 'Delete library',
    copy: 'Copy to library',
    rename: 'Rename library',
  };
  const link = view?.code ? location.origin + '/library#join=' + view.code : '';
  const change = async (id: string) => {
    if (id !== space && !(await allow())) return;
    show();
    scope.select(id);
  };
  return (
    <div className="sharing">
      {confirmation}
      <button
        className="space-name"
        disabled={blocked}
        onClick={() => {
          show('choose');
          void scope.refresh(space);
        }}
      >
        <b>{space ? (view?.name ?? 'Loading…') : 'My library'}</b>
        <small>{space ? (view?.owner ? 'Owner' : 'Member') : 'Private'}</small> <Icon name="down" size={13} />
      </button>
      {view && (
        <button disabled={blocked} onClick={() => show('members')}>
          <Icon name="users" /> {view.members.length} member{view.members.length !== 1 ? 's' : ''}
        </button>
      )}
      {view?.owner && (
        <button disabled={blocked} onClick={() => show('invite')}>
          <Icon name="copy" /> Invite members
        </button>
      )}
      {copy && !!spaces.length && (
        <button disabled={blocked} onClick={() => show('copy')}>
          Copy to library…
        </button>
      )}
      {panel && (
        <Modal title={titles[panel]} close={() => show()}>
          <fieldset disabled={busy}>
            {panel === 'choose' && (
              <>
                <button className="space-row" aria-pressed={!space} onClick={() => change('')}>
                  My library — Private
                </button>
                {spaces.map((s) => (
                  <button
                    key={s.id}
                    className="space-row"
                    aria-pressed={space === s.id}
                    onClick={() => change(s.id)}
                  >
                    {spaceName(s, spaces)}
                  </button>
                ))}
                <footer>
                  <button className="primary" onClick={() => show('create')}>
                    Create library
                  </button>
                </footer>
              </>
            )}
            {(panel === 'create' || panel === 'rename') && (
              <>
                {panel === 'create' && <p>Prepare players and teams together in a new shared library.</p>}
                <label>
                  Library name
                  <input autoFocus maxLength={32} value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <footer>
                  <button onClick={() => show()}>Cancel</button>
                  <button
                    className="primary"
                    disabled={!name.trim()}
                    onClick={async () => {
                      if (panel === 'rename' || (await allow())) void run(() => manage(panel));
                    }}
                  >
                    {titles[panel]}
                  </button>
                </footer>
              </>
            )}
            {panel === 'invite' && view?.owner && (
              <>
                <p>
                  Anyone with this invitation can join <b>{view.name}</b> and edit or delete its scouting
                  records and teams. Links last seven days.
                </p>
                {link && (
                  <>
                    <input
                      aria-label="Invitation link"
                      readOnly
                      value={link}
                      onFocus={(e) => e.target.select()}
                    />
                    <small>Expires {new Date(view.expires!).toLocaleString()}</small>
                    <button
                      className="primary"
                      onClick={() =>
                        void run(async () => {
                          try {
                            await navigator.clipboard.writeText(link);
                            mark(true);
                          } catch {
                            throw Error('Select the invitation link above and copy it manually.');
                          }
                        })
                      }
                    >
                      {copied ? 'Copied' : 'Copy link'}
                    </button>
                  </>
                )}
                <footer>
                  {link && <button onClick={() => void run(() => manage('revoke'))}>Revoke link</button>}
                  <button
                    onClick={async () => {
                      if (
                        !link ||
                        (await ask({
                          title: 'Replace invitation link?',
                          message: 'Anyone using the previous link will need the new one.',
                          action: 'Replace link',
                        }))
                      )
                        void run(async () => {
                          mark(false);
                          await manage('invite');
                        });
                    }}
                  >
                    {link ? 'Replace link' : 'Generate link'}
                  </button>
                </footer>
              </>
            )}
            {panel === 'members' && view && (
              <>
                <h3>{view.name}</h3>
                {view.links && (
                  <Consent
                    key={mine?.id ?? scope.space}
                    grant={{
                      id: scope.space,
                      name: view.name,
                      ref: mine?.id,
                      teams: view.teams
                        .filter((t) => mine && Object.values(t.roster).includes(mine.id))
                        .map((t) => t.name),
                    }}
                    done={sync}
                  />
                )}
                {view.members.map((m) => (
                  <div className="member-row" key={m.id}>
                    <span>
                      {m.name}
                      {m.self ? ' (you)' : ''}
                      <small>{m.owner ? 'Owner' : 'Member'}</small>
                    </span>
                    {view.owner && !m.self && (
                      <>
                        <button
                          onClick={async () => {
                            if (
                              await ask({
                                title: 'Transfer ownership to ' + m.name + '?',
                                message: 'You will become a member and the current invitation will expire.',
                                action: 'Transfer ownership',
                                danger: true,
                              })
                            )
                              void run(() => manage('transfer', m.id));
                          }}
                        >
                          Transfer
                        </button>
                        <button
                          onClick={async () => {
                            if (
                              await ask({
                                title: 'Remove ' + m.name + '?',
                                message:
                                  'They will lose access. Their linked profile will leave all teams. Scouting records stay and the invitation expires.',
                                action: 'Remove member',
                                danger: true,
                              })
                            )
                              void run(() => manage('remove', m.id));
                          }}
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                ))}
                <footer>
                  {view.owner ? (
                    <>
                      <button onClick={() => show('rename')}>Rename library</button>
                      <button className="danger" onClick={() => show('delete')}>
                        Delete library
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={async () => {
                        if (
                          (await ask({
                            title: 'Leave ' + view.name + '?',
                            message: 'Your linked profile will be removed from teams. Scouting records stay.',
                            action: 'Leave library',
                            danger: true,
                          })) &&
                          (await allow())
                        )
                          void run(() => manage('leave'));
                      }}
                    >
                      Leave library
                    </button>
                  )}
                </footer>
              </>
            )}
            {panel === 'delete' && view?.owner && (
              <>
                <p>
                  All members will lose access and profile sharing ends. Permanently delete {scouting}{' '}
                  {scouting === 1 ? 'player' : 'players'} and {view.teams.length}{' '}
                  {view.teams.length === 1 ? 'team' : 'teams'} in this library only. Existing imports will
                  stay.
                </p>
                <label>
                  Type <b>{view.name}</b> to confirm
                  <input autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <footer>
                  <button onClick={() => show()}>Cancel</button>
                  <button
                    disabled={name !== view.name}
                    className="danger"
                    onClick={async () => {
                      if (await allow()) void run(() => manage('delete'));
                    }}
                  >
                    Delete library
                  </button>
                </footer>
              </>
            )}
            {panel === 'copy' && copy && (
              <>
                <p>
                  Copy the saved profile of <b>{copy.name}</b> and all five pools. Future changes will be
                  independent.
                </p>
                <select
                  aria-label="Destination library"
                  value={dest}
                  onChange={(e) => target(e.target.value)}
                >
                  {space && <option value="">My library — Private</option>}
                  {spaces
                    .filter((s) => s.id !== space)
                    .map((s) => (
                      <option value={s.id} key={s.id}>
                        {spaceName(s, spaces)}
                      </option>
                    ))}
                </select>
                <footer>
                  <button onClick={() => show()}>Cancel</button>
                  <button
                    className="primary"
                    onClick={() =>
                      void run(async () => {
                        const args = {
                          source_id: space || null,
                          destination: dest || null,
                          entry_id: copy.id,
                          expected: copy.version,
                        };
                        try {
                          await shared('copy', args);
                        } catch (e) {
                          if (errorMessage(e) !== 'Duplicate name') throw e;
                          if (
                            !(await ask({
                              title: 'Create a separate copy?',
                              message: 'A player with this name already exists in the destination library.',
                              action: 'Create copy',
                            }))
                          )
                            return;
                          await shared('copy', { ...args, allow_duplicate: true });
                        }
                        open(undefined);
                        notify('Player copied');
                      })
                    }
                  >
                    Copy player
                  </button>
                </footer>
              </>
            )}
          </fieldset>
          {error && <p role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  );
}
