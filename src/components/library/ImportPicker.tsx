import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { rosterError, rosterSize } from '../../domain/scouting';
import { ROLES, type Team, type Role, type State, type LibraryPlayer } from '../../domain/types';
import { roleName } from '../../domain/roles';
import { errorMessage } from '../../lib/errors';
import { supabase } from '../../lib/client';
import { readLibrary, type ScoutLibrary } from '../../lib/scouting';
import { Source } from './Sharing';
import { useSpaces, useSnapshot, type Spaces } from './useSpaces';
import { snapshot } from '../../lib/shared';
import { ScopedLibrary } from '../ScoutingLibrary';
import { LinkedMark, Position, Rank } from './Preview';
import { defaults, findPlayers, findTeams, indexLibrary, type Entry } from './model';
import { RoleIcon } from '../RoleIcon';
import { Portrait, names } from '../Champions';

type Props = {
  team: Team;
  roomError?: string;
  role: Role | null;
  state?: State;
  busy?: boolean;
  onChoose: (entry: Entry, players: LibraryPlayer[]) => void;
  onClose: () => void;
};
export default function ImportPicker(props: Props) {
  const scope = useSpaces();
  const [manage, setManage] = useState(false),
    [query, setQuery] = useState('');
  if (scope.opening) return <div role="status">Opening library…</div>;
  return (
    <Picker key={scope.space + scope.user} {...props} {...{ scope, manage, setManage, query, setQuery }} />
  );
}
function Picker({
  team,
  role,
  state,
  busy = false,
  onChoose,
  onClose,
  roomError,
  scope,
  manage,
  setManage,
  query,
  setQuery,
}: Props & {
  scope: Spaces;
  manage: boolean;
  setManage: (v: boolean) => void;
  query: string;
  setQuery: (v: string) => void;
}) {
  const { space } = scope;
  const { view, warning, sync } = useSnapshot(scope, manage);
  const [local, setLibrary] = useState<ScoutLibrary>();
  const library = space ? view : local;
  const [error, setError] = useState(''),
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
    if (space)
      return () => {
        active = false;
      };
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
        <ScopedLibrary
          scope={scope}
          embedded
          initial={role ? 'players' : 'teams'}
          onClose={() => setManage(false)}
        />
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
          <Source scope={scope} disabled={pending} onChange={() => setQuery('')} />
          {(warning || scope.notice) && <p role="status">{warning || scope.notice}</p>}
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
              {error}{' '}
              <button
                onClick={() => {
                  if (space) void sync();
                  setRetry((n) => n + 1);
                }}
              >
                Retry
              </button>
            </p>
          )}
          {!library && !error && <p role="status">Loading suggestions…</p>}
          {library && (
            <div className="import-results">
              {entries.map((entry) => {
                const used =
                  role &&
                  ROLES.some(
                    (r) =>
                      r !== role && state?.lineups?.[team]?.[r]?.id === entry.id.replace(/^profile:/, ''),
                  );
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
                          ('roster' in entry
                            ? rosterSize(entry) + '/5 players'
                            : (entry.main_role ? roleName(entry.main_role) : 'No preference') +
                              (entry.kind === 'linked' ? ' linked' : ''))
                        : undefined
                    }
                    disabled={pending || !!used || !!reason}
                    onClick={async () => {
                      try {
                        if (analysis && (space || 'roster' in entry)) {
                          setChecking(true);
                          const fresh = space ? await snapshot(space) : await readLibrary();
                          if (!dialog.current?.open) return;
                          if (
                            ('roster' in entry ? fresh.teams : fresh.players).find((t) => t.id === entry.id)
                              ?.version !== entry.version
                          )
                            throw Error(
                              'roster' in entry
                                ? 'Team changed. Reopen the selector.'
                                : 'Player changed. Reopen the selector.',
                            );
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
                          <b>
                            <LinkedMark player={entry} />
                            {entry.name}
                          </b>
                          <span className="lib-facts">
                            <Position role={entry.main_role} />
                            <Rank rank={entry.rank} />
                          </span>
                        </span>
                        <span className="lib-sample">
                          {entry.role_pools[role!].slice(0, 4).map((id) => (
                            <span key={id} data-hint={names[id]}>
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
                              {entry.roster[r] && <LinkedMark player={index?.players.get(entry.roster[r])} />}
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
