import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { champions } from '../data/provider';
import { catalogueChoices, normalizeChampion, pickRateLabel, ROLE_SHARE_MIN } from '../domain/catalogue';
import { ROLES, type Role, type RoleCatalogue } from '../domain/types';
import { roleName } from '../domain/roles';
import { names, Portrait } from './Champions';
import { Icon, roles } from './Visual';
import './championCatalogue.css';

type Props = {
  catalogue?: RoleCatalogue;
  initialRole?: Role;
  selected: string[];
  current?: string;
  blocked?: Set<string>;
  disabled?: boolean;
  status?: (id: string) => string | undefined;
  onChoose: (id: string) => void | Promise<boolean>;
  onRemove?: (id: string) => void;
  limit?: number;
  selectionLabel?: string;
  removeSuffix?: string;
  single?: boolean;
  beforeGrid?: ReactNode;
};

export function CatalogueDialog({
  title,
  label,
  close,
  dismiss = 'Close',
  children,
  footer,
}: {
  title: ReactNode;
  label: string;
  close: () => void;
  dismiss?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    if (matchMedia('(pointer:fine)').matches) dialog.querySelector('input')?.focus();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="cc-dialog"
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target !== ref.current) return;
        const r = ref.current.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
      }}
    >
      <div className="cc-head">
        <h2>{title}</h2>
        <button aria-label={dismiss} onClick={close}>
          <Icon name="close" />
        </button>
      </div>
      {children}
      <div className="cc-foot">{footer}</div>
    </dialog>
  );
}

export default function ChampionCatalogue({
  catalogue,
  initialRole,
  selected,
  current,
  blocked,
  disabled = false,
  status,
  onChoose,
  onRemove,
  limit,
  selectionLabel,
  removeSuffix = '',
  single = false,
  beforeGrid,
}: Props) {
  const [query, search] = useState(''),
    [filter, setFilter] = useState<Role | 'all'>(initialRole ?? 'all'),
    [order, sort] = useState<'alphabetical' | 'popularity'>('popularity');
  const input = useRef<HTMLInputElement>(null),
    grid = useRef<HTMLDivElement>(null),
    saving = useRef(false),
    prefix = useId();
  const role = catalogue ? filter : 'all',
    mode = catalogue ? order : 'alphabetical';
  const choices = catalogueChoices(champions, catalogue, {
    role,
    sort: mode,
    query,
    pinned: current ? [...selected, current] : selected,
  });
  const other = normalizeChampion(query) ? choices.findIndex((c) => c.outside) : -1;
  const global = role === 'all' && choices.some((c) => c.popularity !== undefined);
  const note = !catalogue
    ? 'Role popularity data unavailable. Showing all champions.'
    : role === 'all'
      ? global
        ? 'Estimated global pick rate based on ten champion appearances per game.'
        : 'Global pick rate unavailable. Popularity uses recorded games.'
      : 'Role pick rate. The filter requires at least ' +
        ROLE_SHARE_MIN +
        '% of a champion’s games in this role.';
  const context = catalogue?.context;
  const provenance = catalogue?.fictional
    ? 'Fictional demo role data'
    : catalogue
      ? [
          catalogue.source,
          context?.windowDays && context.windowDays + ' days',
          context?.tier &&
            String(context.tier)
              .replace('_plus', '+')
              .replace(/^./, (c) => c.toUpperCase()),
          'updated ' +
            new Date(catalogue.capturedAt).toLocaleDateString('en-GB', { timeZone: 'Europe/Zurich' }),
        ]
          .filter(Boolean)
          .join(', ')
      : '';
  useLayoutEffect(() => {
    if (grid.current) grid.current.scrollTop = 0;
  }, [role, mode, query]);
  const unavailable = (id: string) =>
    blocked?.has(id) || (!!limit && selected.length >= limit && !selected.includes(id));
  const actionable = (id: string) => !disabled && !unavailable(id);
  async function choose(id: string) {
    if (saving.current || !actionable(id)) return;
    saving.current = true;
    try {
      const ok = await onChoose(id);
      if (ok === false || single) return;
      // Don't erase a new search typed while the Room was waiting for the server.
      search((value) => (value === query ? '' : value));
      if (matchMedia('(pointer:fine)').matches && input.current?.value === query)
        input.current.focus({ preventScroll: true });
    } finally {
      saving.current = false;
    }
  }
  function card(c: (typeof choices)[number]) {
    const has = selected.includes(c.id),
      off = unavailable(c.id);
    const caption =
      current === c.id
        ? 'Current pick'
        : (status?.(c.id) ?? (off ? 'Unavailable' : pickRateLabel(c.popularity)));
    return (
      <button
        type="button"
        key={c.id}
        aria-label={c.name}
        data-hint={c.name.length>=10?c.name:undefined}
        aria-pressed={has}
        aria-describedby={prefix + c.id}
        className="champion"
        data-unavailable={off || undefined}
        disabled={!actionable(c.id)}
        onClick={() => void choose(c.id)}
      >
        <span className="cc-face">
          <Portrait id={c.id} />
          {has && <Icon name="check" size={15} />}
        </span>
        <strong className={c.name.length >= 10 ? 'cc-long' : undefined}>{c.name}</strong>
        <small id={prefix + c.id} className={current === c.id ? 'cc-current' : ''}>
          {caption}
        </small>
      </button>
    );
  }
  return (
    <div className="cc">
      <div className="cc-bar">
        <div className="cc-search">
          <Icon name="search" size={19} />
          <input
            ref={input}
            aria-label="Search champions"
            placeholder="Search champions…"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              if (e.repeat || !normalizeChampion(query)) return;
              const hits = choices.filter((c) => actionable(c.id));
              if (hits.length === 1) void choose(hits[0].id);
            }}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                search('');
                input.current?.focus();
              }}
            >
              <Icon name="close" />
            </button>
          )}
        </div>
        <div className="champion-filters">
          <div className="role-filter-buttons" role="group" aria-label="Filter by role">
            {ROLES.map((r) => (
              <button
                type="button"
                key={r}
                disabled={!catalogue}
                aria-pressed={role === r}
                aria-label={'Filter ' + roleName(r)}
                data-hint={role === r ? 'Click ' + roleName(r) + ' again to show all roles' : roleName(r)}
                onClick={() => setFilter(role === r ? 'all' : r)}
              >
                <img src={roles[r]} alt="" />
              </button>
            ))}
          </div>
          <div className="sort-filter-buttons" role="group" aria-label="Sort champions">
            <button
              type="button"
              aria-label="Sort alphabetically"
              data-hint="Alphabetical"
              aria-pressed={mode === 'alphabetical'}
              onClick={() => sort('alphabetical')}
            >
              <svg
                aria-hidden="true"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinejoin="round"
                fill="none"
              >
                <path d="M3 10 6 3l3 7M4 8h4M3 14h6l-6 7h6M17 3v18m-4-4 4 4 4-4" />
              </svg>
            </button>
            <button
              type="button"
              aria-label="Sort by popularity"
              data-hint="Popularity"
              aria-pressed={mode === 'popularity'}
              disabled={!catalogue}
              onClick={() => sort('popularity')}
            >
              <svg
                aria-hidden="true"
                width="19"
                height="19"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              >
                <path d="M5 20v-6m7 6V9m7 11V4" />
              </svg>
            </button>
          </div>
        </div>
      </div>
      {selectionLabel && (
        <div className="cc-strip">
          <span>
            {selectionLabel}
            {single ? '' : ' ' + selected.length + (limit ? '/' + limit : '')}
          </span>
          {!selected.length && <span>—</span>}
          {selected.map((id) =>
            onRemove ? (
              <button
                type="button"
                key={id}
                aria-label={'Remove ' + names[id] + removeSuffix}
                data-hint={'Remove ' + names[id]}
                disabled={disabled}
                onClick={() => onRemove(id)}
              >
                <Portrait id={id} />
                <Icon name="close" size={12} />
              </button>
            ) : (
              <span key={id} className="cc-picked">
                <Portrait id={id} />
                {names[id]}
              </span>
            ),
          )}
        </div>
      )}
      {!query.trim() && beforeGrid}
      <div className="cc-scroll" ref={grid}>
        <div className="champion-grid catalog">
          {(other < 0 ? choices : choices.slice(0, other)).map(card)}
        </div>
        {other >= 0 && (
          <>
            <h3>Other roles</h3>
            <div className="champion-grid catalog">{choices.slice(other).map(card)}</div>
          </>
        )}
        {!choices.length && (
          <p role="status">
            No champions found. {role !== 'all' && !query && 'Click the active role to show all.'}
          </p>
        )}
      </div>
      <div className="cc-info" data-hint={note + ' ' + provenance}>
        <span>
          {!catalogue
            ? note
            : role === 'all' && !choices.length
              ? ''
              : role === 'all'
                ? global
                  ? 'Estimated global pick rate'
                  : 'Global pick rate unavailable'
                : roleName(role) + ' pick rate'}
        </span>
        <span>{provenance}</span>
      </div>
    </div>
  );
}
