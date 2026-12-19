import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { releasePlayer, rosterError } from '../domain/scouting';
import { type Role, type ScoutPlayer, type ScoutTeam } from '../domain/types';
import { roleName } from '../domain/roles';
import {
  readLibrary,
  saveScoutPlayer,
  saveScoutTeam,
  deleteScoutEntry,
  newScoutPlayer,
  type ScoutLibrary,
} from '../lib/scouting';
import { errorMessage } from '../lib/errors';
import { Directory } from './library/Directory';
import { TeamEditor, PlayerEditor } from './library/Editors';
import type { Entry, Section } from './library/model';
import './library/library.css';

export function ScoutingLibrary({
  onClose,
  initial = 'players',
  embedded = false,
}: {
  onClose: () => void;
  initial?: Section;
  embedded?: boolean;
}) {
  useEffect(() => {
    if (!embedded) document.title = 'My library | Draftroom';
  }, [embedded]);
  const [library, setLibrary] = useState<ScoutLibrary>(),
    [tab, setTab] = useState(initial);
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
  const leaving = useRef(false);
  const original = useRef<Entry | null>(null),
    nested = useRef<ScoutPlayer | null>(null);
  const changed = (a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b);
  const dirty = editing && changed(team ?? player, original.current);
  const childDirty = !!team && !!player && changed(player, nested.current);
  const referenced = player?.id
    ? (library?.teams.filter((t) => Object.values(t.roster).includes(player.id)) ?? [])
    : [];
  const confirmation = useRef<HTMLDialogElement>(null);
  const valid =
    entry?.name.trim() && (player || (team && library && !rosterError(team.roster, library.players)));
  useEffect(() => {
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
  function allow(unsaved = dirty || childDirty) {
    return !busy && (!unsaved || confirm('Discard unsaved library changes?'));
  }
  function clear() {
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
  async function commit(remove = false) {
    if (!entry || !library || lock.current || (!remove && !valid)) return;
    if (
      remove &&
      !referenced.length &&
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
        await deleteScoutEntry(entry, player ? 'player' : 'team', referenced);
        setLibrary(
          player
            ? {
                teams: library.teams.map((t) => releasePlayer(t, entry.id)),
                players: library.players.filter((p) => p.id !== entry.id),
              }
            : { ...library, teams: library.teams.filter((t) => t.id !== entry.id) },
        );
      } else if (player) {
        const saved = await saveScoutPlayer(player);
        setLibrary({ ...library, players: library.players.filter((p) => p.id !== saved.id).concat(saved) });
        if (team) {
          setTeam({ ...team, roster: { ...team.roster, [role]: saved.id } });
          setPlayer(undefined);
          notify(saved.name + ' saved and assigned to ' + roleName(role));
          return;
        }
      } else if (team) {
        const saved = await saveScoutTeam(team);
        setLibrary({ ...library, teams: library.teams.filter((t) => t.id !== saved.id).concat(saved) });
      }
      finish();
      notify(entry.name.trim() + (remove ? ' deleted' : ' saved'));
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const kind = player ? 'player' : 'team';
  return (
    <div
      className="lib-page"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && !e.defaultPrevented) {
          e.preventDefault();
          e.stopPropagation();
          if (editing) cancel();
          else close();
        }
      }}
    >
      <div className="lib-head">
        <span className="brand">
          ◈{' '}
          <span>
            DRAFT<span className="gold">ROOM</span>
          </span>
        </span>
        <h1>My library</h1>
        <button aria-label={embedded ? 'Back to import' : 'Close library'} disabled={busy} onClick={close}>
          ← {embedded ? 'Back to import' : 'Home'}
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
        {message && (
          <span className="lib-saved" role="status">
            {message}
          </span>
        )}
        {entry && (
          <div className="lib-actions">
            <strong>
              {entry.id ? 'Edit' : 'New'} {kind}
            </strong>
            <button disabled={busy} onClick={cancel}>
              Cancel
            </button>
            <button className="primary" disabled={busy || !valid} onClick={() => void commit()}>
              {busy ? 'Saving…' : 'Save ' + kind}
            </button>
          </div>
        )}
      </div>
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
            <Directory section={tab} library={library} edit={edit} />
          </div>
          {entry && (
            <fieldset disabled={busy} className="library-editor" key={kind}>
              {player && team && (
                <p className="lib-note">
                  Adding {roleName(role)} to {team.name || 'your team'}. Saving creates a player even if you
                  cancel the team.
                </p>
              )}
              {player ? (
                <PlayerEditor player={player} change={setPlayer} busy={busy} />
              ) : (
                team && (
                  <TeamEditor
                    {...{ team, role, busy }}
                    players={library.players}
                    change={setTeam}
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
              {entry.id && (
                <div className="lib-delete">
                  <button
                    onClick={() =>
                      referenced.length ? confirmation.current?.showModal() : void commit(true)
                    }
                  >
                    Delete {kind}
                  </button>
                  {!!referenced.length && (
                    <>
                      <span>Assigned to {referenced.map((t) => t.name).join(', ')}</span>
                      <dialog
                        className="lib-confirm"
                        ref={confirmation}
                        aria-labelledby="delete-name"
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <h2 id="delete-name">Delete {original.current?.name}?</h2>
                        <p>
                          This player is assigned to {referenced.length}{' '}
                          {referenced.length === 1 ? 'team' : 'teams'}. Those positions will become empty. The
                          teams themselves will be kept.
                        </p>
                        <ul>
                          {referenced.map((t) => (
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
                              void commit(true);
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
