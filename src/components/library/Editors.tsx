import { useState, useEffect, useRef } from 'react';
import {
  ROLES,
  type Role,
  type RoleCatalogue,
  type LibraryPlayer,
  type ScoutPlayer,
  type ScoutTeam,
} from '../../domain/types';
import { RANKS } from '../../domain/scouting';
import { roleName } from '../../domain/roles';
import { LinkedMark, Position, Slot, Rank } from './Preview';
import { Portrait, names } from '../Champions';
import { accountRoleCatalogue } from '../../lib/accounts';
import { supabase } from '../../lib/client';
import { initialState } from '../../data/provider';
import ChampionCatalogue from '../ChampionCatalogue';
import PlayerSearch from '../PlayerSearch';

function useMobilePanel() {
  const panel = useRef<HTMLDivElement>(null);
  function jump() {
    if (matchMedia('(max-width:759px)').matches)
      requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'start' }));
  }
  return { panel, jump };
}
export function PlayerEditor({
  player,
  change,
  busy,
}: {
  player: ScoutPlayer;
  change: (p: ScoutPlayer) => void;
  busy: boolean;
}) {
  return (
    <GameProfileEditor
      player={player}
      busy={busy}
      change={(next) => {
        if (next.main_role) change({ ...player, ...next, main_role: next.main_role });
      }}
    />
  );
}

// Share only editable game fields. Account credentials, ownership and saves stay outside.
export type GameFields = Pick<ScoutPlayer, 'name' | 'role_pools' | 'rank'> & { main_role: Role | null };
export function GameProfileEditor({
  player,
  change,
  busy,
  personal = false,
}: {
  player: GameFields;
  change: (next: GameFields) => void;
  busy: boolean;
  personal?: boolean;
}) {
  const { panel, jump } = useMobilePanel();
  const [role, select] = useState<Role>(player.main_role ?? 'Top');
  const [catalogue, set] = useState<RoleCatalogue>();
  useEffect(() => {
    let active = true;
    if (!supabase) set(initialState('demo', 'Demo').roleCatalogue);
    else
      void accountRoleCatalogue()
        .then((c) => {
          if (active) set(c);
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const pool = player.role_pools[role];
  function update(r: Role, ids: string[]) {
    change({ ...player, role_pools: { ...player.role_pools, [r]: ids } });
  }
  return (
    <div className="lib-split">
      <div className="lib-profile">
        <div className="lib-fields">
          <label>
            {personal ? 'Display name' : 'Player name'}
            <input
              disabled={busy}
              autoFocus
              autoComplete={personal ? 'nickname' : 'off'}
              placeholder="Summoner name"
              maxLength={32}
              value={player.name}
              onChange={(e) => change({ ...player, name: e.target.value })}
            />
          </label>
          <label>
            Main role
            <select
              disabled={busy}
              aria-label="Main role"
              value={player.main_role ?? ''}
              onChange={(e) => {
                const main = (e.target.value || null) as Role | null;
                change({ ...player, main_role: main });
                if (main) select(main);
              }}
            >
              {personal && <option value="">No preference</option>}
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleName(r)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rank
            <span className="lib-rank">
              {player.rank && <Rank rank={player.rank} />}
              <select
                disabled={busy}
                aria-label="Rank"
                value={player.rank ?? ''}
                onChange={(e) => change({ ...player, rank: e.target.value || null })}
              >
                <option value="">Not set</option>
                {RANKS.map((rank) => (
                  <option key={rank}>{rank}</option>
                ))}
              </select>
            </span>
          </label>
        </div>
        {personal && (
          <p className="profile-help">
            Your display name and rank are visible in rooms. Your main role is a preference only.
          </p>
        )}
        <h3>Champion pools</h3>
        {ROLES.map((r) => (
          <div className="lib-role" key={r} data-active={role === r}>
            <button
              aria-pressed={role === r}
              aria-label={'Edit ' + roleName(r) + ' pool'}
              onClick={() => {
                select(r);
                jump();
              }}
            >
              <Position role={r} />
              <b>{player.role_pools[r].length}</b>
              {player.main_role === r && <small>Main</small>}
            </button>
            <div className="lib-tiles">
              {player.role_pools[r].map((id) => (
                <button
                  key={id}
                  disabled={busy}
                  aria-label={'Remove ' + names[id] + ' from ' + roleName(r)}
                  data-hint={'Remove ' + names[id]}
                  onClick={() =>
                    update(
                      r,
                      player.role_pools[r].filter((v) => v !== id),
                    )
                  }
                >
                  <Portrait id={id} />
                  <span>×</span>
                </button>
              ))}
              {!player.role_pools[r].length && <span className="lib-none">No champions</span>}
            </div>
          </div>
        ))}
      </div>
      <div ref={panel} className="lib-catalogue">
        <h2>
          <Position role={role} /> <span>Choose champions</span>
          <button
            className="lib-return"
            onClick={() =>
              panel.current
                ?.closest('.library-editor')
                ?.querySelector('[data-active=true]')
                ?.scrollIntoView({ block: 'center' })
            }
          >
            Pools ↑
          </button>
        </h2>
        <ChampionCatalogue
          key={role}
          initialRole={role}
          catalogue={catalogue}
          selected={pool}
          disabled={busy}
          onChoose={(id) => update(role, pool.includes(id) ? pool.filter((c) => c !== id) : [...pool, id])}
        />
      </div>
    </div>
  );
}

export function TeamEditor({
  team,
  change,
  role,
  select,
  players,
  create,
  busy,
}: {
  team: ScoutTeam;
  change: (t: ScoutTeam) => void;
  role: Role;
  select: (r: Role) => void;
  players: LibraryPlayer[];
  create: (query: string) => void;
  busy: boolean;
}) {
  const { panel, jump } = useMobilePanel();
  const assigned = (r: Role) => players.find((p) => p.id === team.roster[r]);
  function assign(r: Role, id: string | null) {
    change({ ...team, roster: { ...team.roster, [r]: id } });
  }
  const count = ROLES.filter(assigned).length;
  return (
    <div className="lib-split lib-roster">
      <div className="lib-profile">
        <label>
          Team name
          <input
            disabled={busy}
            autoFocus
            placeholder="Team name"
            maxLength={32}
            value={team.name}
            onChange={(e) => change({ ...team, name: e.target.value })}
          />
        </label>
        <h3>
          Roster <span>{count}/5 players</span>
        </h3>
        <div role="tablist" aria-label="Team positions" aria-orientation="vertical">
          {ROLES.map((r) => {
            const player = assigned(r);
            return (
              <div key={r} className="lib-seat" data-active={r === role}>
                <button
                  role="tab"
                  aria-selected={r === role}
                  aria-label={roleName(r) + ' ' + (player?.name ?? 'Vacant')}
                  onClick={() => {
                    select(r);
                    jump();
                  }}
                >
                  <Position role={r} />
                  <span>
                    <LinkedMark player={player} />
                    {player?.name ?? (team.roster[r] === null ? 'Choose player' : 'Unavailable')}
                  </span>
                </button>
                {player && (
                  <>
                    <Slot role={r} player={player} />
                    <button
                      disabled={busy}
                      aria-label={'Remove ' + roleName(r) + ' player'}
                      data-hint="Remove from team"
                      onClick={() => {
                        assign(r, null);
                        select(r);
                      }}
                    >
                      ×
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
        <p className="lib-note">
          {count < 5
            ? 'Save now or add more players later.'
            : 'Each position uses the player’s pool for that role.'}
        </p>
      </div>
      <div ref={panel} className="lib-lookup">
        <h2>
          <Position role={role} /> <span>{assigned(role) ? 'Replace player' : 'Choose player'}</span>
        </h2>
        <fieldset className="shared-search" disabled={busy}>
          <PlayerSearch
            key={role}
            role={role}
            players={players}
            value={team.roster[role] ?? ''}
            used={ROLES.filter((other) => other !== role)
              .map((other) => team.roster[other])
              .filter((id) => id !== null)}
            disabled={busy}
            onChoose={(id) => {
              assign(role, id);
              if (matchMedia('(max-width:759px)').matches)
                panel.current
                  ?.closest('.library-editor')
                  ?.querySelector('[data-active=true]')
                  ?.scrollIntoView({ block: 'center' });
            }}
            create={create}
          />
        </fieldset>
      </div>
    </div>
  );
}
