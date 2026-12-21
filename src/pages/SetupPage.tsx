import {Icon} from '../components/Visual';
import PlayerIdentity from '../components/PlayerIdentity';
import { ROLES, type State, type RoleSwapRequest, type Team, type Role } from '../domain/types';
import { roleName } from '../domain/roles';
import { Portrait, names } from '../components/Champions';
import { rolePool } from '../domain/rolePools';
import SideSelector from '../components/SideSelector';
import { RoleIcon, SwapIcon } from '../components/RoleIcon';
import { useState, type DragEvent } from 'react';
import DraftModeSelect from '../components/DraftModeSelect';
import { isRankedEnemy, type LobbyMode } from '../domain/progression';
import { PoolStrip } from '../components/CompactPool';

interface Props {
  chooseMode: (mode: LobbyMode) => void;
  start: () => void;
  observe: () => void;
  state: State;
  uid: string;
  host: boolean;
  hostId: string;
  busy: boolean;
  readOnly?: boolean;
  online: string[];
  swaps: RoleSwapRequest[];
  change: (fn: (s: State) => State) => Promise<void>;
  editPool: (team: Team, role: Role) => void;
  updatePool: (team: Team, role: Role, pool: string[]) => void;
  importProfiles: (team: Team, role: Role | null) => void;
  removeProfile: (team: Team, role: Role) => void;
  canImport: boolean;
  requestSwap: (target: string) => void;
  claimRole: (role: Role) => void;
  onSavePool?: (role: Role) => void;
}
const teams = ['ally', 'enemy'] as const;
const dragType = 'application/x-draftroom-role';

function LibraryIcon() {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <circle cx="8" cy="6" r="3" />
      <path d="M2 17v-2c0-5 12-5 12 0v2M16 4v6m-3-3h6" />
    </svg>
  );
}
function TeamHeading({ team, props, waiting }: { team: Team; props: Props; waiting: boolean }) {
  const { state, host, busy, canImport, importProfiles } = props;
  const ally = team === 'ally',
    blue = ally === (state.side === 'blue');
  const preserved = waiting && (state.lineupTeams?.enemy || ROLES.some(
    role => state.lineups?.enemy?.[role] || state.rolePools?.enemy?.[role]?.length
  ));
  const lockHint = preserved
    ? "Your prepared enemy profiles and pools are preserved but won't be used in Ranked."
    : "Enemy champions are entered during the draft.";
  const name = !waiting && state.lineupTeams?.[team]?.name;
  const hint = !host
    ? 'Only the host can import profiles'
    : !canImport
      ? 'Sign in before creating a room to import your library'
      : 'Load a team and its pools';
  return (
    <div className={'lobby-team ' + team} data-side={blue ? 'blue' : 'red'}>
      <div className="team-caption">
        <h3 aria-label={ally ? 'Ally team' : 'Enemy team'}><Icon name="team" />{ally ? 'Allies' : 'Enemies'}</h3>
        {waiting && (
          <svg className="ranked-lock" role="img" aria-label={lockHint} viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5">
            <title>{lockHint}</title>
            <rect x="3" y="7" width="10" height="7.5" rx="1.5" />
            <path d="M5 7V5a3 3 0 0 1 6 0v2M8 10v2" />
          </svg>
        )}
        <span>{blue ? 'Blue' : 'Red'} Side</span>
        {state.draftMode && !state.openDraft && <small>{blue ? 'First' : 'Second'} pick</small>}
      </div>
      {name && (
        <b className="imported-team-name" data-hint={name}>
          {Object.keys(state.lineups?.[team] ?? {}).length < 5 ? "From " + name : name}
        </b>
      )}
      {waiting ? (
        <span className="ranked-note">Enemy champions are entered during the draft.</span>
      ) : (
        <span className="library-access" data-hint={hint}>
          <button
            aria-description={hint}
            aria-label={`Import ${team} team`}
            disabled={busy || !host || !canImport}
            onClick={() => importProfiles(team, null)}
          >
            <Icon name="import" /> Import team
          </button>
        </span>
      )}
    </div>
  );
}

function LobbyPool({ team, role, props }: { team: Team; role: Role; props: Props }) {
  const { state, readOnly, busy, editPool, updatePool } = props;
  const pool = rolePool(state, team, role);
  const label = roleName(role) + (team === 'enemy' ? ' enemy' : '');
  return (
    <>
      <PoolStrip
        items={pool.map((id) => ({ option: { id } }))}
        label={roleName(role) + ' ' + team}
        render={({ id }) => (
          <div className="pool-tile" data-hint={names[id]}>
            <Portrait id={id} />
            {!readOnly && (
              <button
                className="remove-champion"
                disabled={busy}
                aria-label={`Remove ${names[id]} from ${label} pool`}
                onClick={() =>
                  updatePool(
                    team,
                    role,
                    pool.filter((c) => c !== id),
                  )
                }
              >
                <Icon name="close" size={13}/>
              </button>
            )}
          </div>
        )}
      />
      {!readOnly && (
        <button
          className="board-add"
          aria-label={`Add champion to ${label} pool`}
          data-hint="Add champions"
          disabled={busy}
          onClick={() => editPool(team, role)}
        >
          +
        </button>
      )}
    </>
  );
}
type DragOwner = { role: Role; target: Role | 'observe' | null };
function LobbySeat({
  props,
  team,
  role,
  waiting,
  drag,
  setDrag,
}: {
  props: Props;
  team: Team;
  role: Role;
  waiting: boolean;
  drag: DragOwner | null;
  setDrag: (d: DragOwner | null) => void;
}) {
  const { state, uid, host, hostId, busy, online, canImport, swaps, onSavePool, claimRole, requestSwap } =
    props;
  const ally = team === 'ally',
    me = state.players.find((p) => p.id === uid);
  const player = ally ? state.players.find((p) => p.role === role) : undefined;
  const profile = state.lineups?.[team]?.[role];
  const mine = player?.id === uid;
  const pending = (id: string) => swaps.some((q) => [q.requester_id, q.target_id].includes(id));
  const canSwap = ally && !!me?.role && player && !mine;
  const locked = busy || pending(uid) || (!!player && pending(player.id));
  const movable = ally && !mine && !locked && !!drag && drag.role === me?.role;
  const label = roleName(role) + (ally ? '' : ' enemy');
  const join = (
    <button
      className="join-role"
      disabled={busy}
      data-hint={profile ? 'Take this role and replace the imported profile' : 'Take this role'}
      onClick={() => claimRole(role)}
    >
      Join
    </button>
  );
  const action = host && canImport && (
    <button
      className="load-profile"
      disabled={busy}
      aria-label={`Import ${roleName(role)} ${team} player`}
      data-hint={
        profile
          ? 'Replace profile'
          : player
            ? 'Import player and move this participant to observers'
            : 'Import player'
      }
      onClick={() => props.importProfiles(team, role)}
    >
      <LibraryIcon />
      {!ally && !profile && 'Import player'}
    </button>
  );
  return (
    <div
      role="group"
      aria-label={label + ' role'}
      className={`draft-cell ${team}${mine ? ' mine' : ''}${movable ? ' role-drop-target' : ''}${movable && drag.target === role ? ' role-drop-over' : ''}`}
      onDragLeave={(e) => {
        if (drag?.target === role && !e.currentTarget.contains(e.relatedTarget as Node | null))
          setDrag({ ...drag, target: null });
      }}
      onDragOver={(e) => {
        if (movable) {
          e.preventDefault();
          if (drag.target !== role) setDrag({ ...drag, target: role });
        }
      }}
      onDrop={(e) => {
        if (!movable || e.dataTransfer.getData(dragType) !== me?.role) return;
        e.preventDefault();
        setDrag(null);
        if (player) requestSwap(player.id);
        else claimRole(role);
      }}
    >
      {waiting ? (
        <div className="waiting-slots" aria-hidden="true">
          <RoleIcon role={role} />
          <i />
          <i />
          <i />
        </div>
      ) : (
        <>
          <div className="lobby-seat" data-imported={!!profile}>
            {mine && (
              <span
                className="drag-grip"
                draggable={!locked}
                data-hint="Drag your role to another row or to observers"
                onDragStart={(e) => {
                  e.dataTransfer.setData(dragType, role);
                  e.dataTransfer.effectAllowed = 'move';
                  setDrag({ role, target: null });
                }}
                onDragEnd={() => setDrag(null)}
              >
                ⠿
              </span>
            )}
            {profile || player ? (
              <PlayerIdentity
                className={profile ? 'imported-player' : 'seat-name'}
                name={profile?.name ?? player?.name}
                rank={profile ? profile.rank ?? undefined : player?.rank}
                online={player ? online.includes(player.id) : undefined}
                host={player?.id === hostId}
                isYou={mine}
                actions={
                  <>
                    {action}
                    {profile && host && (
                      <button
                        className="remove-scout"
                        disabled={busy}
                        data-hint="Remove profile and candidates from this room only"
                        aria-description="Also removes this role’s candidates from this room. The library is unchanged."
                        aria-label={`Remove ${roleName(role)} ${team} profile`}
                        onClick={() => props.removeProfile(team, role)}
                      >
                        <Icon name="close" size={13}/>
                      </button>
                    )}
                    {canSwap && (
                      <button
                        disabled={locked}
                        data-hint="Request role swap"
                        aria-label={'Swap role with ' + player.name}
                        onClick={() => requestSwap(player.id)}
                      >
                        <SwapIcon />
                      </button>
                    )}
                  </>
                }
              >
                {profile && (
                  <small className="profile-tag" data-hint="Imported profile">
                    Imported
                  </small>
                )}
                {ally && profile && join}
                {mine && onSavePool && (
                  <button
                    aria-label={`Save my ${roleName(role)} pool`}
                    disabled={busy}
                    data-hint={`Replace your personal ${roleName(role)} pool with these candidates`}
                    onClick={() => onSavePool(role)}
                  >
                    Save pool
                  </button>
                )}
              </PlayerIdentity>
            ) : (
              <div className="free-seat">
                {ally ? join : !action && <span>Free role</span>}
                {action}
              </div>
            )}
          </div>
          <LobbyPool {...{ team, role, props }} />
        </>
      )}
    </div>
  );
}

export default function SetupPage(props: Props) {
  const { state, host, busy, uid, hostId, online, chooseMode, start, change, observe } = props;
  const [drag, setDrag] = useState<DragOwner | null>(null);
  const me = state.players.find((p) => p.id === uid);
  const ranked = isRankedEnemy(state, 'enemy');
  const observers = state.players.filter((p) => !p.role);
  const canDrop = !!drag && me?.role === drag.role && !busy;
  function drop(e: DragEvent) {
    if (!canDrop || e.dataTransfer.getData(dragType) !== me?.role) return;
    e.preventDefault();
    setDrag(null);
    observe();
  }
  return (
    <section aria-label="Room preparation" className={`lobby-board integrated-board side-${state.side}`}>
      <div className="lobby-controls">
        <DraftModeSelect state={state} disabled={busy || !host} onChange={chooseMode} />
        <SideSelector
          side={state.side}
          disabled={busy || !host}
          onChange={(side) => void change((s) => ({ ...s, side }))}
        />
        {host ? (
          <button
            className="primary start-button"
            data-hint="Start the draft for everyone using the mode selected in the lobby"
            disabled={busy}
            onClick={start}
          >
            Start draft <Icon name="right" />
          </button>
        ) : (
          <span className="wait-host">Waiting for the host to start</span>
        )}
      </div>
      <div className="team-headings">
        <b className="axis-heading">Role</b>
        {teams.map((team) => (
          <TeamHeading key={team} {...{ team, props }} waiting={ranked && team === 'enemy'} />
        ))}
      </div>
      <div className="compact-rows">
        {ROLES.map((role) => (
          <div key={role} className="board-row">
            <div className="lobby-role">
              <RoleIcon role={role} />
              {roleName(role)}
            </div>
            {teams.map((team) => (
              <LobbySeat
                key={team}
                {...{ team, role, props, drag, setDrag }}
                waiting={ranked && team === 'enemy'}
              />
            ))}
          </div>
        ))}
      </div>
      <footer className="lobby-footer">
        <section
          aria-label="Lobby observers"
          className={
            'lobby-observers' +
            (canDrop ? ' role-drop-target' : '') +
            (drag?.target === 'observe' ? ' role-drop-over' : '')
          }
          onDragLeave={(e) => {
            if (drag?.target === 'observe' && !e.currentTarget.contains(e.relatedTarget as Node | null))
              setDrag({ ...drag, target: null });
          }}
          onDragOver={(e) => {
            if (canDrop) {
              e.preventDefault();
              if (drag.target !== 'observe') setDrag({ ...drag, target: 'observe' });
            }
          }}
          onDrop={drop}
        >
          <strong>Observers ({observers.length})</strong>
          {me?.role && (
            <button disabled={busy} onClick={observe}>
              Become observer
            </button>
          )}
          <div className="observer-chips">
            {observers.map((p) => (
              <span key={p.id} className="participant-chip">
                <i className={online.includes(p.id) ? 'dot' : 'dot off'} />
                <span data-hint={p.name}>{p.name}</span>
                {p.id === hostId && <b className="host-badge">HOST</b>}
                {p.id === uid && <small>You</small>}
              </span>
            ))}
          </div>
        </section>
      </footer>
    </section>
  );
}
