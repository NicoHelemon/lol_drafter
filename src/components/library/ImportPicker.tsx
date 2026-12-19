import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { rosterError, rosterSize } from '../../domain/scouting';
import { ROLES, type Team, type Role, type State, type ScoutPlayer } from '../../domain/types';
import { roleName } from '../../domain/roles';
import { errorMessage } from '../../lib/errors';
import { supabase } from '../../lib/client';
import { readLibrary, type ScoutLibrary } from '../../lib/scouting';
import { ScoutingLibrary } from '../ScoutingLibrary';
import { Position, Rank } from './Preview';
import { defaults, findPlayers, findTeams, indexLibrary, type Entry } from './model';
import { RoleIcon } from '../RoleIcon';
import { Portrait, names } from '../Champions';

export default function ImportPicker({
  team,
  role,
  state,
  busy = false,
  onChoose,
  onClose,
  roomError,
}: {
  team: Team;
  roomError?: string;
  role: Role | null;
  state?: State;
  busy?: boolean;
  onChoose: (entry: Entry, players: ScoutPlayer[]) => void;
  onClose: () => void;
}) {
  const [library, setLibrary] = useState<ScoutLibrary>(),
    [query, setQuery] = useState(''),
    [error, setError] = useState(''),
    [manage, setManage] = useState(false),
    [allowed, allow] = useState(!supabase || !!state),
    [retry, setRetry] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const [checking, setChecking] = useState(false);
  const pending = busy || checking;
  const analysis = !state;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (manage) return;
    let active = true;
    setLibrary(undefined);
    setError('');
    if (supabase && analysis)
      void supabase.auth.getSession().then(({ data }) => {
        if (active) allow(!!data.session && !data.session.user.is_anonymous);
      });
    readLibrary()
      .then((l) => {
        if (active) setLibrary(l);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [manage, retry, analysis]);

  const index = library && indexLibrary(library);
  const entries =
    library && index
      ? role
        ? findPlayers(library, index, { ...defaults, query }, role)
        : findTeams(library, index, query)
      : [];
  const kind = role ? 'player' : 'team';
  const title = 'Import ' + (analysis ? team + ' ' : '') + kind;
  return createPortal(
    <dialog
      className={manage ? 'lib-dialog expanded' : 'lib-dialog scouting-import'}
      ref={dialog}
      aria-label={manage ? 'My library' : title}
      onCancel={(e) => {
        e.preventDefault();
        if (!manage && !pending) onClose();
      }}
      onClick={(e) => {
        if (e.target !== dialog.current || pending || manage) return;
        const box = dialog.current!.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
          onClose();
      }}
    >
      {manage ? (
        <ScoutingLibrary embedded initial={role ? 'players' : 'teams'} onClose={() => setManage(false)} />
      ) : (
        <>
          <div className="section-heading">
            <h2>
              Import {kind}
              {role ? ' for ' + roleName(role) : ''} <small>{team === 'ally' ? 'Ally' : 'Enemy'} team</small>
            </h2>
            <button disabled={pending} aria-label="Close import" onClick={onClose}>
              ×
            </button>
          </div>
          <input
            type="text"
            autoFocus
            aria-label={analysis ? 'Search scouting library' : role ? 'Search players' : 'Search teams'}
            placeholder="Search players or teams…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {roomError && <p role="alert">{roomError}</p>}
          {error && (
            <p role="alert">
              {error} <button onClick={() => setRetry((n) => n + 1)}>Retry</button>
            </p>
          )}
          {!library && !error && <p role="status">Loading suggestions…</p>}
          {library && (
            <div className="import-results">
              {entries.map((entry) => {
                const used =
                  role && ROLES.some((r) => r !== role && state?.lineups?.[team]?.[r]?.id === entry.id);
                const reason =
                  'roster' in entry
                    ? (rosterError(entry.roster, library!.players) ??
                      (!rosterSize(entry) ? 'No players added yet' : undefined))
                    : undefined;
                return (
                  <button
                    key={entry.id}
                    className="import-result"
                    aria-label={
                      analysis
                        ? entry.name +
                          ' ' +
                          ('roster' in entry ? rosterSize(entry) + '/5 players' : roleName(entry.main_role))
                        : undefined
                    }
                    disabled={pending || !!used || !!reason}
                    onClick={async () => {
                      try {
                        if ('roster' in entry && analysis) {
                          setChecking(true);
                          const fresh = await readLibrary();
                          if (!dialog.current?.open) return;
                          if (fresh.teams.find((t) => t.id === entry.id)?.version !== entry.version)
                            throw Error('Team changed. Reopen the selector.');
                          onChoose(entry, fresh.players);
                        } else onChoose(entry, library.players);
                      } catch (e) {
                        setError(errorMessage(e));
                      } finally {
                        setChecking(false);
                      }
                    }}
                  >
                    {'main_role' in entry ? (
                      <>
                        <span>
                          <b>{entry.name}</b>
                          <span className="lib-facts">
                            <Position role={entry.main_role} />
                            <Rank rank={entry.rank} />
                          </span>
                        </span>
                        <span className="lib-sample">
                          {entry.role_pools[role!].slice(0, 4).map((id) => (
                            <span key={id} title={names[id]}>
                              <Portrait id={id} />
                            </span>
                          ))}
                          <small>
                            {used
                              ? 'Already assigned'
                              : entry.role_pools[role!].length + ' for ' + roleName(role!)}
                          </small>
                        </span>
                      </>
                    ) : (
                      <span>
                        <b>
                          {entry.name} <small>{rosterSize(entry)}/5 players</small>
                        </b>
                        {reason && <small>{reason}</small>}
                        <span className="import-roster">
                          {ROLES.map((r) => (
                            <span key={r}>
                              <RoleIcon role={r} />
                              {entry.roster[r] === null
                                ? '—'
                                : (index?.players.get(entry.roster[r])?.name ?? 'Missing player')}
                            </span>
                          ))}
                        </span>
                      </span>
                    )}
                  </button>
                );
              })}
              {!entries.length && (
                <p className="lib-note">
                  {query
                    ? 'No matching entries.'
                    : allowed
                      ? 'No ' + kind + 's yet.'
                      : 'Sign in from Home to use your library.'}
                </p>
              )}
            </div>
          )}
          <div className="lib-import-foot">
            <small>
              {analysis
                ? 'Imports replace the selected ' + (role ? 'role' : 'team') + ' in this analysis only.'
                : role
                  ? 'Replaces this role and its pool.' +
                    (team === 'ally' ? ' Replaced participants become observers.' : '')
                  : team === 'ally'
                    ? 'Vacancies clear scouting but keep seated participants and their pools. Replaced participants become observers.'
                    : 'Replaces all five roles. Vacancies clear previous profiles and pools.'}
            </small>
            {allowed && (
              <button
                disabled={pending}
                onClick={() => {
                  history.pushState({ ...history.state, libraryImport: true }, '');
                  setManage(true);
                }}
              >
                Open library
              </button>
            )}
          </div>
        </>
      )}
    </dialog>,
    document.body,
  );
}
