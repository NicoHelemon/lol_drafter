import { clearAnalysisSelections } from '../analysis/configuration';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ROLES, type Role, type RoleCatalogue, type Team } from '../domain/types';
import { roleName } from '../domain/roles';
import {
  type AnalysisTeam,
  emptyAnalysisTeam,
  hasAnalysisTeam,
  seatPool,
  editAnalysisPool,
  importAnalysisPlayer,
  importAnalysisTeam,
  removeAnalysisPlayer,
} from '../analysis/teams';
import ImportPicker from './library/ImportPicker';
import { names } from './Champions';
import { Dialog, Face, Icon, RolePic } from './analysis/UI';
import Catalogue from './analysis/Catalogue';

// The top layer avoids clipping the overflow grid against the board.
function More({ count, label, children }: { count: number; label: string; children: ReactNode }) {
  const pop = useRef<HTMLDivElement>(null),
    trigger = useRef<HTMLButtonElement>(null),
    held = useRef(false),
    timer = useRef<number>(0);
  function show() {
    const p = pop.current!,
      button = trigger.current!;
    function place() {
      const r = button.getBoundingClientRect(),
        gap = 5;
      p.style.left =
        Math.max(8, Math.min(innerWidth - p.offsetWidth - 8, r.left + r.width / 2 - p.offsetWidth / 2)) + 'px';
      p.style.top =
        Math.max(
          8,
          r.bottom + p.offsetHeight + gap < innerHeight ? r.bottom + gap : r.top - p.offsetHeight - gap,
        ) + 'px';
    }
    clearTimeout(timer.current);
    if (!p.matches(':popover-open')) p.showPopover();
    place();
  }
  function leave() {
    timer.current = window.setTimeout(() => {
      if (!held.current) pop.current?.hidePopover();
    }, 170);
  }
  useLayoutEffect(() => {
    const close = () => pop.current?.hidePopover();
    window.addEventListener('scroll', close);
    window.addEventListener('resize', close);
    return () => {
      clearTimeout(timer.current);
      window.removeEventListener('scroll', close);
      window.removeEventListener('resize', close);
    };
  }, []);
  return (
    <>
      <button
        className="overflow"
        aria-label={label}
        ref={trigger}
        aria-haspopup="dialog"
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') show();
        }}
        onPointerLeave={leave}
        onClick={() => {
          show();
          held.current = true;
          pop.current?.querySelector('button')?.focus({ preventScroll: true });
        }}
      >
        +{count}
      </button>
      <div
        popover="auto"
        ref={pop}
        role="dialog"
        aria-label={label}
        className="all-pool"
        onToggle={(e) => {
          if (e.newState === 'closed') held.current = false;
        }}
        onFocus={() => (held.current = true)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.hidePopover();
        }}
        onPointerEnter={() => clearTimeout(timer.current)}
        onPointerLeave={leave}
      >
        {children}
      </div>
    </>
  );
}
type Target = { side: Team; role: Role | 'team' };
type Props = {
  teams: Record<Team, AnalysisTeam>;
  change: (side: Team, team: AnalysisTeam, replace?: boolean) => void;
  blocked: Set<string>;
  catalogue?: RoleCatalogue;
};
function Seat({
  side,
  role,
  team,
  update,
  blocked,
  open,
  edit,
}: {
  side: Team;
  role: Role;
  team: AnalysisTeam;
  update: (t: AnalysisTeam) => void;
  blocked: Set<string>;
  open: () => void;
  edit: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    [capacity, resize] = useState(7);
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const gap = parseFloat(getComputedStyle(el).columnGap);
      resize(
        Math.max(
          2,
          Math.floor((el.clientWidth + gap + 0.1) / (el.nextElementSibling!.getBoundingClientRect().width + gap)),
        ),
      );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.nextElementSibling!);
    measure();
    return () => observer.disconnect();
  }, []);
  const seat = team.seats[role],
    player = seat.player,
    who = player?.identity,
    pool = seatPool(seat, role),
    choice = seat.fixed;
  const ids = choice && !pool.includes(choice) ? [...pool, choice] : pool;
  const visible = ids.length > capacity ? ids.slice(0, capacity - 1) : ids;
  if (choice && !visible.includes(choice)) visible[visible.length - 1] = choice;
  const available = pool.filter((id) => !blocked.has(id)).length;
  const invalid = !choice && !available && (!!player || !!pool.length);
  const title = roleName(role),
    modified = player && pool.join() !== player.importedPools[role].join();
  const status = choice
    ? names[choice]
    : invalid
      ? pool.length
        ? 'Unavailable'
        : 'Needs picks'
      : !pool.length
        ? 'Solo Queue'
        : available === 1
          ? '1 available'
          : available + ' options';
  function tile(id: string) {
    const picked = choice === id,
      off = !picked && blocked.has(id);
    return (
      <span
        className={'tile ' + (picked ? 'lock tile-selected' : off ? 'off' : choice ? 'rest' : '')}
        data-champion={id}
        key={id}
      >
        <button
          className="asset champion-choice"
          aria-pressed={picked}
          aria-label={'Pick ' + names[id] + ' ' + title + ' ' + side}
          disabled={off}
          title={
            off
              ? names[id] + ' is already selected or banned'
              : (picked ? 'Click to unselect ' : 'Click to select ') + names[id]
          }
          onClick={() => {
            const t = structuredClone(team);
            t.seats[role].fixed = picked ? undefined : id;
            update(t);
          }}
        >
          <Face id={id} />
          {picked && <Icon name="check" size={12} />}
        </button>
        {pool.includes(id) && (
          <button
            className="remove"
            aria-label={'Remove ' + names[id] + ' from ' + side + ' ' + title + ' pool'}
            onClick={() => {
              const next = editAnalysisPool(
                team,
                role,
                pool.filter((c) => c !== id),
              );
              if (picked) delete next.seats[role].fixed;
              update(next);
            }}
          >
            <Icon name="close" size={11} />
          </button>
        )}
      </span>
    );
  }
  const meta = who
    ? [
        who.name,
        who.rank,
        who.mainRole ? roleName(who.mainRole) : 'No preference',
        modified ? 'Edited locally' : '',
      ]
        .filter(Boolean)
        .join(', ')
    : 'Import player';
  return (
    <article
      aria-label={title + ' ' + side + ' configuration'}
      className={'analysis-seat side' + (side === 'ally' ? 0 : 1) + (invalid ? ' invalid' : '')}
    >
      <button
        className="identity"
        aria-label={
          who ? who.name + ' options, ' + title + ' ' + side : 'Import ' + side + ' ' + title + ' player'
        }
        title={meta}
        onClick={open}
      >
        <b>
          {who?.name ?? title} {modified ? '*' : ''}
          <Icon name={who ? 'down' : 'user'} size={12} />
        </b>
        <small
          className={choice ? 'gold' : invalid ? 'neg' : ''}
          title={
            invalid ? 'Add candidates or remove exclusions' : available > 1 ? 'Equal initial chances' : status
          }
        >
          {status}
        </small>
      </button>
      <div className="pool analysis-candidates" ref={ref}>
        {!ids.length ? (
          <button
            className="auto"
            title={player ? 'This profile has no candidates' : 'Solo Queue pick rates'}
            onClick={edit}
          >
            {player ? (
              'Add candidates'
            ) : (
              <>
                <Icon name="chart" />
                Pick rates
              </>
            )}
          </button>
        ) : (
          visible.map(tile)
        )}
        {ids.length > visible.length && (
          <More count={ids.length - visible.length} label={'View all ' + title + ' ' + side + ' candidates'}>
            {ids.map(tile)}
          </More>
        )}
      </div>
      <button
        className="plus"
        aria-label={'Add ' + side + ' ' + title + ' candidate'}
        title="Edit candidates"
        onClick={edit}
      >
        <Icon name="plus" />
      </button>
    </article>
  );
}
export default function AnalysisTeamEditor({ teams, change, blocked, catalogue }: Props) {
  const [picker, pick] = useState<{ side: Team; role: Role }>(),
    [importing, load] = useState<Target>(),
    [menu, options] = useState<Target>();
  function head(side: Team) {
    const ally = side === 'ally',
      team = teams[side];
    return (
      <div className={'teamhead side' + (ally ? 0 : 1)}>
        <div className="tname">
          <Icon name="team" size={17} />
          <b>{ally ? 'Allies' : 'Enemies'}</b>
          {team.source && <span title={team.source.name}>{team.source.name}</span>}
        </div>
        <div className="teamacts">
          <button
            className="plain"
            aria-label={'Import ' + side + ' team'}
            title="Import team"
            onClick={() => load({ side, role: 'team' })}
          >
            <Icon name="import" size={14} />
            <span>Import team</span>
          </button>
          <button
            className="ib"
            aria-label={side + ' team options'}
            popoverTarget={'options-' + side}
            title="Team options"
          >
            <Icon name="menu" />
          </button>
          <div
            popover="auto"
            id={'options-' + side}
            className="team-menu"
            onClick={(e) => e.currentTarget.hidePopover()}
          >
            <button
              disabled={!ROLES.some((r) => team.seats[r].fixed)}
              aria-label={'Unselect all ' + side + ' picks'}
              onClick={() => change(side, clearAnalysisSelections(team))}
            >
              Unselect all
            </button>
            <button
              disabled={!hasAnalysisTeam(team)}
              aria-label={'Reset team (' + side + ')'}
              onClick={() => change(side, emptyAnalysisTeam())}
            >
              Reset team
            </button>
          </div>
        </div>
      </div>
    );
  }
  function seat(side: Team, role: Role) {
    return (
      <Seat
        {...{ side, role, blocked }}
        team={teams[side]}
        update={(t) => change(side, t)}
        open={() => (teams[side].seats[role].player ? options({ side, role }) : load({ side, role }))}
        edit={() => pick({ side, role })}
      />
    );
  }
  const close = () => pick(undefined);
  const target = picker && teams[picker.side],
    selected = picker && target?.seats[picker.role];
  const initial = picker && selected ? seatPool(selected, picker.role) : [];
  const profile = menu && menu.role !== 'team' ? teams[menu.side].seats[menu.role].player?.identity : null;
  return (
    <section className="board wide" aria-label="Team configuration">
      <div className="pair heads">
        {head('ally')}
        <div className="caps">Role</div>
        {head('enemy')}
      </div>
      {ROLES.map((role) => (
        <div className="pair" key={role}>
          {seat('ally', role)}
          <div className="mid" title={roleName(role)}>
            <RolePic role={role} />
            <span>{roleName(role)}</span>
          </div>
          {seat('enemy', role)}
        </div>
      ))}
      {menu && profile && (
        <Dialog label="Player options" title={profile.name} close={() => options(undefined)}>
          <p>
            {profile.mainRole ? roleName(profile.mainRole) : 'No preference'} / {profile.rank ?? 'Rank not set'}.
            Changes to this pool stay in Analysis.
          </p>
          <div className="player-options">
            <button
              onClick={() => {
                load(menu);
                options(undefined);
              }}
            >
              Import player
            </button>
            <button
              onClick={() => {
                if (menu.role !== 'team') pick({ side: menu.side, role: menu.role });
                options(undefined);
              }}
            >
              Edit candidates
            </button>
            <button
              onClick={() => {
                if (menu.role !== 'team') change(menu.side, removeAnalysisPlayer(teams[menu.side], menu.role));
                options(undefined);
              }}
            >
              Remove player
            </button>
          </div>
        </Dialog>
      )}
      {picker && target && (
        <Catalogue
          {...picker}
          initial={initial}
          blocked={new Set([...blocked].filter((id) => id !== selected?.fixed))}
          catalogue={catalogue}
          close={close}
          apply={(ids) => {
            if (ids.join() === initial.join()) return;
            const next = editAnalysisPool(target, picker.role, ids);
            if (selected?.fixed && initial.includes(selected.fixed) && !ids.includes(selected.fixed))
              delete next.seats[picker.role].fixed;
            change(picker.side, next);
          }}
        />
      )}
      {importing && (
        <ImportPicker
          team={importing.side}
          role={importing.role === 'team' ? null : importing.role}
          onClose={() => load(undefined)}
          onChoose={(entry, players) => {
            const { side, role } = importing;
            if ('roster' in entry) change(side, importAnalysisTeam(entry, players), true);
            else if (role !== 'team') change(side, importAnalysisPlayer(teams[side], role, entry));
            load(undefined);
          }}
        />
      )}
    </section>
  );
}
