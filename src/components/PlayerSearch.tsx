import { useId, useState, useEffect, useRef } from 'react';
import type { Role, LibraryPlayer } from '../domain/types';
import { roleName } from '../domain/roles';
import { LinkedMark, Position, Rank } from './library/Preview';
import { alpha } from './library/model';

export default function PlayerSearch({
  role,
  players,
  value,
  used,
  disabled,
  onChoose,
  create,
}: {
  role: Role;
  players: LibraryPlayer[];
  value: string;
  used: string[];
  disabled: boolean;
  onChoose: (id: string) => void;
  create: (name: string) => void;
}) {
  const chosen = players.find((p) => p.id === value),
    [query, setQuery] = useState(chosen?.name ?? ''),
    [active, setActive] = useState(0),
    id = useId();
  // Refresh a displayed name without replacing an in-progress search.
  const previous = useRef(chosen?.name);
  useEffect(() => {
    const old = previous.current;
    previous.current = chosen?.name;
    setQuery((q) => (q === old ? (chosen?.name ?? '') : q));
  }, [chosen?.name]);
  const needle = (query === chosen?.name ? '' : query).trim();
  const results = players
    .filter((p) => !used.includes(p.id) && p.name.toLowerCase().includes(needle.toLowerCase()))
    .sort((a, b) => Number(b.main_role === role) - Number(a.main_role === role) || alpha(a, b));
  function choose(p: LibraryPlayer) {
    onChoose(p.id);
    setQuery(p.name);
    setActive(0);
  }
  return (
    <>
      <div className="lib-controls">
        <input
          role="combobox"
          aria-label={roleName(role) + ' team player'}
          aria-autocomplete="list"
          aria-expanded="true"
          aria-controls={id}
          aria-activedescendant={results[active] ? id + '-' + active : undefined}
          autoComplete="off"
          maxLength={32}
          disabled={disabled}
          placeholder="Search players…"
          value={query}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && needle) {
              e.preventDefault();
              e.stopPropagation();
              setQuery('');
              setActive(0);
            } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && results.length) {
              e.preventDefault();
              const n = (active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
              setActive(n);
              document.getElementById(id + '-' + n)?.scrollIntoView({ block: 'nearest' });
            } else if (e.key === 'Enter' && results[active]) {
              e.preventDefault();
              choose(results[active]);
            }
          }}
        />
        <button onClick={() => create(needle)}>Create player</button>
      </div>
      <div role="listbox" id={id} aria-label={roleName(role) + ' player suggestions'} className="lib-options">
        {results.map((p, i) => (
          <button
            type="button"
            role="option"
            id={id + '-' + i}
            aria-selected={p.id === value}
            aria-label={p.name + (p.kind === 'linked' ? ' (linked)' : '')}
            className={i === active ? 'focused' : ''}
            key={p.id}
            onClick={() => choose(p)}
          >
            <b data-hint={p.name}>
              <LinkedMark player={p} />
              {p.name}
            </b>
            <Position role={p.main_role} />
            <Rank rank={p.rank} />
            <small>
              {p.role_pools[role].length} for {roleName(role)}
            </small>
          </button>
        ))}
        {!results.length && (
          <p className="lib-note">
            {players.length ? 'No matching available players.' : 'Create a player to start your roster.'}
          </p>
        )}
      </div>
    </>
  );
}
