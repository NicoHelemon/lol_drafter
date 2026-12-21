import GuideLink from './GuideLink';
import { Brand, Icon } from './Visual';
import type { Account } from '../lib/accounts';
import { LinkedDetails } from './library/Links';
import { Sharing } from './library/Sharing';
import { useSpaces, useSnapshot, useLease, type Spaces } from './library/useSpaces';
import { saveShared, category } from '../lib/shared';
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { releasePlayer, rosterError } from '../domain/scouting';
import { type Role, type ScoutPlayer, type ScoutTeam } from '../domain/types';
import { roleName } from '../domain/roles';
import {
  readLibrary,
  saveScoutPlayer,
  saveScoutTeam,
  deleteScoutEntry,
  newScoutPlayer, newScoutTeam,
  type ScoutLibrary,
} from '../lib/scouting';
import { errorMessage } from '../lib/errors';
import { Directory } from './library/Directory';
import { TeamEditor, PlayerEditor } from './library/Editors';
import type { Entry, Section } from './library/model';
import './library/library.css';

const PersonalProfile = lazy(() => import('./PersonalProfile'));
type Props = { onClose: () => void; initial?: Section; embedded?: boolean };
export function ScoutingLibrary(props: Props) {
  const scope = useSpaces();
  if (scope.opening) return <main role="status">Opening library…</main>;
  return <ScopedLibrary {...props} scope={scope} />;
}
export function ScopedLibrary(props: Props & { scope: Spaces }) {
  const [tab, setTab] = useState(props.initial ?? 'players');
  return <LibraryBody key={props.scope.user + props.scope.space} {...props} tab={tab} setTab={setTab} />;
}
function LibraryBody({
  onClose,
  embedded = false,
  scope,
  tab,
  setTab,
}: Props & { scope: Spaces; tab: Section; setTab: (t: Section) => void }) {
  const { space } = scope;
  const { view, sync, warning } = useSnapshot(scope);
  useEffect(() => {
    if (!embedded) document.title = 'My library | Draftroom';
  }, [embedded]);
  const [local, setLibrary] = useState<ScoutLibrary>();
  const [personal, editPersonal] = useState<Account>();
  const [linkedId, inspect] = useState('');
  const linked = view?.links?.find((p) => p.id === linkedId);
  const library = space ? view : local;
  const [player, setPlayer] = useState<ScoutPlayer>(),
    [team, setTeam] = useState<ScoutTeam>(),
    [role, setRole] = useState<Role>('Top');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, notify] = useState('');
  const [reload, setReload] = useState(0);
  const scroll = useRef<HTMLDivElement>(null),
    origin = useRef<HTMLElement | null>(null),
    offset = useRef(0),
    lock = useRef(false);
  const entry = player ?? team,
    editing = !!entry;
  const root = team ?? player;
  const lease = useLease(space, root);
  const readOnly = !!(space && root?.id && !lease.ticket);
  const revoked = error.startsWith('A linked player is no longer available.');
  const latest = root && view?.[team ? 'teams' : 'players'].find((v) => v.id === root.id);
  const editor = root && view?.leases.find((l) => l.kind === category(root) && l.id === root.id);
  const memberName = (id: string) => view?.members.find((m) => m.id === id)?.name ?? 'Former member';
  const meta = latest as { updated_at?: string; updated_by?: string } | undefined;
  const leaving = useRef(false);
  const original = useRef<Entry | null>(null),
    nested = useRef<ScoutPlayer | null>(null);
  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const dirty = editing && changed(team ?? player, original.current);
  const childDirty = !!team && !!player && changed(player, nested.current);
  const referenced = player?.id
    ? (library?.teams.filter((t) => Object.values(t.roster).includes(player.id)) ?? [])
    : [];

  const [confirming, review] = useState<ScoutTeam[]>();
  const confirmation = useRef<HTMLDialogElement>(null);
  const valid =
    entry?.name.trim() && (player || (team && library && !rosterError(team.roster, library.players)));
  useEffect(() => {
    if (space) {
      if (reload) void sync();
      return;
    }
    let live = true;
    readLibrary()
      .then((l) => {
        if (live) setLibrary(l);
      })
      .catch((e) => {
        if (live) setError(errorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [reload]);
  useEffect(() => {
    if (!dirty && !childDirty && !busy) return;
    function warn(e: BeforeUnloadEvent) {
      if (leaving.current) return;
      e.preventDefault();
      e.returnValue = '';
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, childDirty, busy]);
  useEffect(() => {
    if (!view || !root?.id || lease.ticket || lease.problem || dirty || childDirty) return;
    if (latest && latest.version !== root.version) {
      original.current = latest;
      if ('roster' in latest) setTeam(latest);
      else if (latest.kind !== 'linked') setPlayer(latest);
    }
  }, [view, lease.ticket]);
  useEffect(() => {
    if (!view?.links) return;
    if (linkedId && !linked) {
      inspect('');
      notify('This linked profile is no longer available.');
    }
    if (!team) return;
    const roster = { ...team.roster };
    let missing = false;
    for (const role of Object.keys(roster) as Role[]) {
      const id = roster[role];
      if (id?.startsWith('profile:') && !view.links.some((p) => p.id === id)) {
        roster[role] = null;
        missing = true;
      }
    }
    if (missing) {
      setTeam({ ...team, roster });
      const changed = team.id && latest?.version !== team.version;
      if (changed) lease.lose();
      setError(
        'A linked player is no longer available. ' +
          (changed ? 'The team changed. Reopen it before saving.' : 'Review the vacant positions.'),
      );
    }
  }, [view]);
  function allow(unsaved = dirty || childDirty) {
    return !busy && (!unsaved || confirm('Discard unsaved library changes?'));
  }
  function clear() {
    review(undefined);
    setPlayer(undefined);
    setTeam(undefined);
    setError('');
    notify('');
  }
  function finish() {
    clear();
    if (history.state?.libraryEditor) history.back();
  }
  function cancel() {
    if (team && player) {
      if (allow(childDirty)) {
        setPlayer(undefined);
        setError('');
      }
      return;
    }
    if (allow()) finish();
  }
  function close() {
    if (!allow()) return;
    if (embedded && history.state?.libraryImport) history.go(editing ? -2 : -1);
    leaving.current = true;
    onClose();
  }
  function switchTab(next: Section) {
    if (!allow()) return;
    if (editing) finish();
    if (tab !== next) {
      offset.current = 0;
      scroll.current?.scrollTo(0, 0);
    }
    setTab(next);
    notify('');
  }
  const edit = useCallback((item: Entry) => {
    if (!('roster' in item) && item.kind === 'linked') {
      inspect(item.id);
      return;
    }
    origin.current = document.activeElement as HTMLElement;
    offset.current = scroll.current?.scrollTop ?? 0;
    original.current = item;
    history.pushState({ ...history.state, libraryEditor: true }, '');
    setError('');
    notify('');
    if ('roster' in item) {
      setTeam(item);
      setRole('Top');
    } else setPlayer(item);
  }, []);
  useLayoutEffect(() => {
    if (!editing && origin.current) {
      scroll.current?.scrollTo(0, offset.current);
      origin.current.focus({ preventScroll: true });
      origin.current = null;
    }
  }, [editing]);
  useEffect(() => {
    function back() {
      if (linkedId || personal) return;
      if (confirmation.current?.open) {
        confirmation.current.close();
        history.pushState({ ...history.state, libraryEditor: true }, '');
        return;
      }
      if (!editing) {
        if (embedded && !history.state?.libraryImport) onClose();
        return;
      }
      if (team && player) {
        history.pushState({ ...history.state, libraryEditor: true }, '');
        cancel();
        return;
      }
      if (!allow()) {
        history.pushState({ ...history.state, libraryEditor: true }, '');
        return;
      }
      clear();
    }
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  });
  async function commit(remove = false, confirmed?: ScoutTeam[]) {
    if (readOnly || !entry || !library || lock.current || (!remove && !valid)) return;
    if (
      remove &&
      !confirmed &&
      !confirm(
        player
          ? 'Delete ' + player.name + '?'
          : 'Delete ' + entry.name + '? The players will stay in your library.',
      )
    )
      return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (remove) {
        if (space) await saveShared(space, entry, lease.ticket, true, confirmed ?? [], !!view?.links);
        else await deleteScoutEntry(entry, player ? 'player' : 'team', confirmed ?? []);
        if (!space)
          setLibrary(
            player
              ? {
                  teams: library.teams.map((t) => releasePlayer(t, entry.id)),
                  players: library.players.filter((p) => p.id !== entry.id),
                }
              : { ...library, teams: library.teams.filter((t) => t.id !== entry.id) },
          );
      } else if (player) {
        const saved = space ? await saveShared(space, player, lease.ticket) : await saveScoutPlayer(player);
        if (!space)
          setLibrary({ ...library, players: library.players.filter((p) => p.id !== saved.id).concat(saved) });
        if (team) {
          setTeam({ ...team, roster: { ...team.roster, [role]: saved.id } });
          setPlayer(undefined);
          notify(saved.name + ' saved and assigned to ' + roleName(role));
          return;
        }
      } else if (team) {
        const saved = space
          ? await saveShared(space, team, lease.ticket, false, [], !!view?.links)
          : await saveScoutTeam(team);
        if (!space)
          setLibrary({ ...library, teams: library.teams.filter((t) => t.id !== saved.id).concat(saved) });
      }
      finish();
      notify(entry.name.trim() + (remove ? ' deleted' : ' saved'));
    } catch (e) {
      if (space && /Editing unavailable|Conflict/.test(errorMessage(e))) lease.lose();
      setError(errorMessage(e));
    } finally {
      if (space) void sync();
      lock.current = false;
      setBusy(false);
    }
  }
  const kind = player ? 'player' : 'team';
  return (
    <div
      className="lib-page"
      onKeyDown={(e) => {
        if (!personal && e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault();
          e.stopPropagation();
          if (editing) cancel();
          else close();
        }
      }}
    >
      {linked && <LinkedDetails player={linked} close={() => inspect('')} edit={editPersonal} />}
      {personal && (
        <Suspense fallback="Loading…">
          <PersonalProfile
            account={personal}
            onChange={editPersonal}
            onClose={() => {
              editPersonal(undefined);
              void sync();
            }}
          />
        </Suspense>
      )}
      <div className="lib-head">
        <span className="brand"><Brand /></span>
        <h1>Library</h1>
        <Sharing
          {...{ scope, view, sync, notify }}
          blocked={busy || lease.waiting}
          copy={player?.id ? (original.current as ScoutPlayer) : undefined}
          allow={() => {
            if (!allow()) return false;
            if (editing) finish();
            return true;
          }}
        />
        <GuideLink />
        <button aria-label={embedded ? 'Back to import' : 'Close library'} disabled={busy} onClick={close}>
          <Icon name="back" /> {embedded ? 'Back to import' : 'Home'}
        </button>
      </div>
      <div className="lib-nav">
        <nav role="tablist" aria-label="Library navigation">
          {(['players', 'teams'] as const).map((key) => (
            <button
              key={key}
              role="tab"
              aria-selected={tab === key}
              disabled={busy}
              onClick={() => switchTab(key)}
            >
              {key === 'players' ? 'Players' : 'Teams'} <small>{library?.[key].length}</small>
            </button>
          ))}
        </nav>
        {!entry && !!library?.[tab].length && (
          <button className="lib-actions primary" disabled={busy} onClick={() => edit(tab === 'players' ? newScoutPlayer() : newScoutTeam())}>
            <Icon name="plus" /> New {tab === 'players' ? 'player' : 'team'}
          </button>
        )}
        {message && (
          <span className="lib-saved" role="status">
            {message}
          </span>
        )}
        {entry && (
          <div className="lib-actions">
            <strong>
              {readOnly ? 'View' : entry.id ? 'Edit' : 'New'} {kind}
            </strong>
            <button disabled={busy} onClick={cancel}>
              Cancel
            </button>
            {readOnly ? (
              <button
                className="primary"
                disabled={!!editor || !latest || lease.waiting || root?.version !== latest.version}
                onClick={() => void lease.acquire()}
              >
                {lease.problem ? 'Resume editing' : 'Edit'}
              </button>
            ) : (
              <button className="primary" disabled={busy || !valid} onClick={() => void commit()}>
                {busy ? 'Saving…' : 'Save ' + kind}
              </button>
            )}
          </div>
        )}
      </div>
      {(warning || scope.notice) && (
        <div className="lib-alert" role="status">
          {warning || scope.notice}
        </div>
      )}
      {view && root?.id && (
        <div className="shared-meta">
          {lease.problem && !revoked && <span>{lease.problem}</span>}
          {readOnly && editor && (
            <b>
              {memberName(editor.by)} is editing this {category(root)}.
            </b>
          )}
          {readOnly && !latest && <b>This record was deleted.</b>}
          {readOnly && !revoked && latest && latest.version !== root.version && (
            <b>
              A newer version is available. Copy any draft changes before closing and reopening this record.
            </b>
          )}
          {meta?.updated_at && (
            <span title={new Date(meta.updated_at).toLocaleString()}>
              Last updated{' '}
              {new Date(meta.updated_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}{' '}
              by {meta.updated_by ? memberName(meta.updated_by) : 'Former member'}
            </span>
          )}
        </div>
      )}
      {error && (
        <div role="alert" className="lib-alert">
          {error}{' '}
          <button
            disabled={busy}
            onClick={() => {
              if (allow()) {
                finish();
                setLibrary(undefined);
                setReload((n) => n + 1);
              }
            }}
          >
            Reload
          </button>
        </div>
      )}
      {!library && !error && (
        <p className="lib-note" role="status">
          Loading library…
        </p>
      )}
      {library && (
        <>
          <div className="lib-scroll" hidden={editing} ref={scroll}>
            <Directory
              editors={Object.fromEntries((view?.leases ?? []).map((l) => [l.id, memberName(l.by)]))}
              section={tab}
              library={library}
              edit={edit}
            />
          </div>
          {entry && (
            <fieldset disabled={busy} className="library-editor" key={kind} data-readonly={readOnly}>
              {player && team && (
                <p className="lib-note">
                  Adding {roleName(role)} to {team.name || 'your team'}. Saving creates a player even if you
                  cancel the team.
                </p>
              )}
              {player ? (
                <PlayerEditor
                  player={player}
                  change={readOnly ? () => {} : setPlayer}
                  busy={busy || readOnly}
                />
              ) : (
                team && (
                  <TeamEditor
                    {...{ team, role }}
                    busy={busy || readOnly}
                    players={library.players}
                    change={readOnly ? () => {} : setTeam}
                    select={setRole}
                    create={(name) => {
                      const draft = { ...newScoutPlayer(role), name };
                      nested.current = draft;
                      setPlayer(draft);
                      notify('');
                      setError('');
                    }}
                  />
                )
              )}
              {entry.id && !readOnly && (
                <div className="lib-delete">
                  <button
                    onClick={() =>
                      referenced.length
                        ? (review(referenced), confirmation.current?.showModal())
                        : void commit(true)
                    }
                  >
                    Delete {kind}
                  </button>
                  {(!!referenced.length || confirming) && (
                    <>
                      <span>Assigned to {referenced.map((t) => t.name).join(', ')}</span>
                      <dialog
                        className="lib-confirm"
                        ref={confirmation}
                        onClose={() => review(undefined)}
                        aria-labelledby="delete-name"
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <h2 id="delete-name">Delete {original.current?.name}?</h2>
                        <p>
                          This player is assigned to {(confirming ?? referenced).length}{' '}
                          {(confirming ?? referenced).length === 1 ? 'team' : 'teams'}. Those positions will
                          become empty. The teams themselves will be kept.
                        </p>
                        <ul>
                          {(confirming ?? referenced).map((t) => (
                            <li key={t.id}>{t.name}</li>
                          ))}
                        </ul>
                        <footer>
                          <button autoFocus onClick={() => confirmation.current?.close()}>
                            Cancel
                          </button>
                          <button
                            className="danger"
                            onClick={() => {
                              confirmation.current?.close();
                              void commit(true, confirming);
                            }}
                          >
                            Delete player
                          </button>
                        </footer>
                      </dialog>
                    </>
                  )}
                </div>
              )}
            </fieldset>
          )}
        </>
      )}
    </div>
  );
}
