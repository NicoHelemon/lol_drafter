import { useState } from 'react';
import { champions } from '../../data/provider';
import { ROLES, type Role, type RoleCatalogue } from '../../domain/types';
import { catalogueChoices } from '../../domain/catalogue';
import { roleName } from '../../domain/roles';
import { names } from '../Champions';
import { Dialog, Face, Icon, RolePic } from './UI';

export default function Catalogue({
  catalogue,
  initial,
  blocked,
  role,
  side,
  close,
  apply,
}: {
  catalogue?: RoleCatalogue;
  initial: string[];
  blocked: Set<string>;
  role?: Role;
  side?: string;
  close: () => void;
  apply: (ids: string[]) => void;
}) {
  const [draft, set] = useState(initial),
    [filter, change] = useState<Role | 'all'>(role ?? 'all'),
    [query, search] = useState(''),
    [order, sort] = useState<'popularity' | 'alphabetical'>('popularity');
  const choices = catalogueChoices(champions, catalogue, { role: filter, sort: order, query, pinned: initial });
  function toggle(id: string) {
    set((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }
  return (
    <Dialog
      style="picker"
      title={
        role ? (
          <>
            <RolePic role={role} />
            {side === 'ally' ? 'Ally' : 'Enemy'} {roleName(role)} candidates
          </>
        ) : (
          'Choose bans'
        )
      }
      label={role ? 'Choose ' + side + ' candidate' : 'Choose analysis ban'}
      close={close}
      dismiss={role ? 'Close candidate selector' : 'Close champion selector'}
    >
      <div className="selected">
        <b>
          {role ? 'Candidates' : 'Bans'} {draft.length}
          {!role && '/10'}
        </b>
        {draft.map((id) => (
          <button
            key={id}
            className="asset"
            aria-label={'Remove ' + names[id]}
            title={'Remove ' + names[id]}
            onClick={() => toggle(id)}
          >
            <Face id={id} />
          </button>
        ))}
      </div>
      <div className="tools">
        <label>
          <Icon name="search" />
          <input
            aria-label="Search champions"
            placeholder={'Search ' + champions.length + ' champions'}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <div className="filters">
          <button
            className={filter === 'all' ? 'on' : ''}
            aria-pressed={filter === 'all'}
            onClick={() => change('all')}
          >
            All
          </button>
          {ROLES.map((r) => (
            <button
              key={r}
              aria-label={'Filter ' + roleName(r)}
              title={roleName(r)}
              aria-pressed={filter === r}
              className={filter === r ? 'on' : ''}
              disabled={!catalogue}
              onClick={() => change(filter === r ? 'all' : r)}
            >
              <RolePic role={r} />
            </button>
          ))}
        </div>
        <select aria-label="Sort champions" value={order} onChange={(e) => sort(e.target.value as typeof order)}>
          <option value="popularity">Popularity</option>
          <option value="alphabetical">A – Z</option>
        </select>
      </div>
      <div className="catalog" key={filter + order + query}>
        {choices.map((c) => {
          const has = draft.includes(c.id),
            off = blocked.has(c.id) || (!role && draft.length >= 10 && !has);
          return (
            <button
              key={c.id}
              aria-label={c.name}
              aria-pressed={has}
              className={has ? 'on' : ''}
              disabled={off && !has}
              onClick={() => toggle(c.id)}
            >
              <Face id={c.id} />
              <b>{c.name}</b>
              <small>
                {off
                  ? 'Unavailable'
                  : c.popularity == null
                    ? c.games == null
                      ? '—'
                      : c.games.toLocaleString('en-US') + ' games'
                    : c.popularity.toFixed(1) + '%'}
              </small>
              {has && <Icon name="check" />}
            </button>
          );
        })}
        {!choices.length && <div className="empty">No champions found. Try All roles.</div>}
      </div>
      <div className="modalfoot">
        <small>
          {role
            ? 'Adding a candidate does not select it. Click a portrait on the board to select.'
            : 'Bans apply to both teams.'}
        </small>
        <button className="plain" onClick={close}>
          Cancel
        </button>
        <button
          className="primary"
          onClick={() => {
            apply(draft);
            close();
          }}
        >
          Apply
        </button>
      </div>
    </Dialog>
  );
}
