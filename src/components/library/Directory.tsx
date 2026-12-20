import { rosterSize } from '../../domain/scouting';
import { memo, useMemo, useState } from 'react';
import { ROLES } from '../../domain/types';
import { RANKS } from '../../domain/scouting';
import { roleName } from '../../domain/roles';
import { newScoutPlayer, newScoutTeam, type ScoutLibrary } from '../../lib/scouting';
import { alpha, defaults, findPlayers, findTeams, indexLibrary, type Entry, type Section } from './model';
import { LinkedMark, Memberships, PoolPreview, Position, Rank, Slot } from './Preview';

export const Directory = memo(function Directory({
  library,
  editors,
  section,
  edit,
}: {
  library: ScoutLibrary;
  editors: Record<string, string>;
  section: Section;
  edit: (entry: Entry) => void;
}) {
  const [filters, set] = useState(defaults),
    [teamQuery, search] = useState('');
  const index = useMemo(() => indexLibrary(library), [library]);
  const mixed = 'links' in library && !!library.links;
  const players = section === 'players';
  const rows = players ? findPlayers(library, index, filters) : [];
  const teams = players ? [] : findTeams(library, index, teamQuery);
  const count = rows.length + teams.length,
    total = library[section].length;
  const create = () => edit(players ? newScoutPlayer() : newScoutTeam());
  const kind = players ? 'player' : 'team';
  return (
    <>
      <div className="lib-commands">
        <div className="lib-controls">
          <input
            type="search"
            aria-label="Search library"
            placeholder={players ? 'Search players or teams…' : 'Search teams or players…'}
            value={players ? filters.query : teamQuery}
            onChange={(e) => (players ? set({ ...filters, query: e.target.value }) : search(e.target.value))}
          />
          {players && (
            <>
              <select
                aria-label="Filter main role"
                value={filters.role}
                onChange={(e) => set({ ...filters, role: e.target.value })}
              >
                <option value="all">All roles</option>
                {mixed && <option value="none">No preference</option>}
                {ROLES.map((r) => (
                  <option value={r} key={r}>
                    {roleName(r)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter rank"
                value={filters.rank}
                onChange={(e) => set({ ...filters, rank: e.target.value })}
              >
                <option value="all">All ranks</option>
                {[...new Set(RANKS.map((r) => r.split(' ')[0]))].map((rank) => (
                  <option key={rank}>{rank}</option>
                ))}
                <option value="none">Rank not set</option>
              </select>
              <select
                aria-label="Filter team"
                value={filters.team}
                onChange={(e) => set({ ...filters, team: e.target.value })}
              >
                <option value="all">All teams</option>
                <option value="none">No team</option>
                {[...library.teams].sort(alpha).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {mixed && (
                <select
                  aria-label="Player source"
                  value={filters.source}
                  onChange={(e) => set({ ...filters, source: e.target.value })}
                >
                  <option value="all">All sources</option>
                  <option value="scout">Scouting</option>
                  <option value="linked">Linked profiles</option>
                </select>
              )}
              <select
                aria-label="Sort players"
                value={filters.sort}
                onChange={(e) => set({ ...filters, sort: e.target.value })}
              >
                <option value="name">Name A–Z</option>
                <option value="role">Main role</option>
                <option value="rank">Highest rank</option>
              </select>
            </>
          )}
          {count !== total && (
            <button
              className="lib-reset"
              onClick={() => (players ? set({ ...defaults, sort: filters.sort }) : search(''))}
            >
              Clear ({count}/{total})
            </button>
          )}
          {total > 0 && (
            <button className="primary" onClick={create}>
              New {kind}
            </button>
          )}
        </div>
        {players && !!count && (
          <div className="lib-columns" aria-hidden="true">
            <span>Player</span>
            <span>Main role</span>
            <span>Rank</span>
            <span>Champion pool</span>
            <span>Teams</span>
          </div>
        )}
      </div>
      {!count && (
        <div className="lib-empty">
          <h2>{total ? 'No matching ' + section : 'No ' + section + ' yet'}</h2>
          <p>
            {total
              ? 'Try a different search or clear the filters.'
              : players
                ? 'Keep ranks and champion pools together for each player.'
                : 'Build a roster with existing players or create them as you go.'}
          </p>
          {!total && (
            <button className="primary" onClick={create}>
              Create your first {kind}
            </button>
          )}
        </div>
      )}
      <div className={'library-results library-grid ' + (players ? 'lib-table' : 'lib-cards')}>
        {rows.map((p) => (
          <div key={p.id} className="player-card lib-entry">
            <button
              className="lib-open"
              aria-label={(p.kind === 'linked' ? 'View linked profile ' : 'Edit player ') + p.name}
              title={p.name}
              onClick={() => edit(p)}
            >
              {editors[p.id] && <span title={editors[p.id] + ' is editing'}>✎ </span>}
              <LinkedMark player={p} />
              {p.name}
            </button>
            <Position role={p.main_role} />
            <Rank rank={p.rank} />
            <PlayerPool player={p} />
            <Memberships teams={index.memberships.get(p.id) ?? []} />
            <span aria-hidden="true">›</span>
          </div>
        ))}
        {teams.map((t) => (
          <div key={t.id} className="lib-entry lib-card">
            <button
              className="lib-open"
              aria-label={'Edit team ' + t.name}
              title={t.name}
              onClick={() => edit(t)}
            >
              <span>
                {editors[t.id] && <span title={editors[t.id] + ' is editing'}>✎ </span>}
                {t.name}
              </span>
              <small>{rosterSize(t)}/5 players</small>
            </button>
            {ROLES.map((role) => (
              <Slot
                key={role}
                role={role}
                player={t.roster[role] === null ? null : index.players.get(t.roster[role])}
              />
            ))}
          </div>
        ))}
      </div>
    </>
  );
});

function PlayerPool({ player }: { player: ScoutLibrary['players'][number] }) {
  const role = player.main_role ?? ROLES.find((r) => player.role_pools[r].length);
  if (!role) return <small>No champions</small>;
  const pool = <PoolPreview player={player} role={role} />;
  return player.main_role ? (
    pool
  ) : (
    <div style={{ minWidth: 0 }}>
      <small>{roleName(role)}</small>
      {pool}
    </div>
  );
}
