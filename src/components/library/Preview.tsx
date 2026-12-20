import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ROLES, type Role, type LibraryPlayer, type ScoutTeam } from '../../domain/types';
import { roleName } from '../../domain/roles';
import { RoleIcon } from '../RoleIcon';
import RankBadge from '../RankBadge';
import { Portrait, names } from '../Champions';
import { poolCapacity } from '../CompactPool';

export function LinkedMark({ player }: { player?: LibraryPlayer }) {
  if (player?.kind !== 'linked') return null;
  const label = player.self ? 'Your linked profile' : 'Linked player profile';
  return (
    <span className="linked-mark" title={label} role="img" aria-label={label}>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        <path d="M10 13a5 5 0 0 0 7 .1l4-4a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.1l-4 4a5 5 0 0 0 7 7l2-2" />
      </svg>
    </span>
  );
}
export function Position({ role }: { role: Role | null }) {
  if (!role) return <span className="lib-position">No preference</span>;
  return (
    <span className="lib-position">
      <RoleIcon role={role} />
      {roleName(role)}
    </span>
  );
}
export function Rank({ rank }: { rank: string | null }) {
  return rank ? (
    <RankBadge rank={rank} />
  ) : (
    <span className="lib-none" title="Rank not set">
      Rank not set
    </span>
  );
}
function More({ count, label, children }: { count: number; label: string; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const pinned = useRef(false);
  const [mounted, mount] = useState(false);
  useLayoutEffect(() => {
    if (!mounted) return;
    const node = panel.current!;
    const reposition = () => {
      const box = node.previousElementSibling!.getBoundingClientRect();
      node.style.left =
        Math.max(8, Math.min(innerWidth - node.offsetWidth - 8, box.right - node.offsetWidth)) + 'px';
      node.style.top =
        Math.max(
          8,
          box.bottom + node.offsetHeight + 6 < innerHeight ? box.bottom : box.top - node.offsetHeight,
        ) + 'px';
    };
    node.showPopover();
    reposition();
    const list = node.closest('.lib-scroll, .library-editor');
    list?.addEventListener('scroll', reposition);
    window.addEventListener('resize', reposition);
    return () => {
      list?.removeEventListener('scroll', reposition);
      window.removeEventListener('resize', reposition);
    };
  }, [mounted]);
  const close = () => {
    pinned.current = false;
    mount(false);
  };
  function show() {
    mount(true);
  }
  return (
    <div
      className="lib-more"
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !pinned.current) close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && panel.current?.matches(':popover-open')) {
          e.stopPropagation();
          e.preventDefault();
          close();
        }
      }}
    >
      <button
        aria-label={label}
        onPointerEnter={(e) => {
          if (e.pointerType === 'mouse') show();
        }}
        onClick={(e) => {
          e.currentTarget.focus({ preventScroll: true });
          if (pinned.current) close();
          else {
            show();
            pinned.current = true;
          }
        }}
      >
        +{count}
      </button>
      {mounted && (
        <div
          ref={panel}
          popover="auto"
          onToggle={(e) => {
            if (!e.currentTarget.matches(':popover-open')) close();
          }}
          className="lib-pop"
        >
          {children}
        </div>
      )}
    </div>
  );
}
export function PoolPreview({ player, role }: { player: LibraryPlayer; role: Role }) {
  const ref = useRef<HTMLDivElement>(null);
  const ids = player.role_pools[role];
  const [limit, setLimit] = useState(0);
  useLayoutEffect(() => {
    const node = ref.current!;
    const resize = () =>
      setLimit(
        poolCapacity(
          node.clientWidth,
          parseFloat(getComputedStyle(node).getPropertyValue('--face')),
          4,
          44,
          ids.length,
        ),
      );
    const observer = new ResizeObserver(resize);
    observer.observe(node);
    resize();
    return () => observer.disconnect();
  }, [ids.length]);
  const others = ROLES.filter((r) => r !== role && player.role_pools[r].length);
  return (
    <div ref={ref} className="lib-pool">
      {!ids.length && (
        <span className="lib-none" title={others.map(roleName).join(', ')}>
          {others.length ? 'Other roles only' : 'No champions'}
        </span>
      )}
      {ids.slice(0, limit).map((id) => (
        <span title={names[id]} key={id}>
          <Portrait id={id} />
        </span>
      ))}
      {limit < ids.length && (
        <More count={ids.length - limit} label={`All ${roleName(role)} champions for ${player.name}`}>
          <strong>
            {player.name} / {roleName(role)}
          </strong>
          <div className="lib-faces">
            {ids.map((id) => (
              <span title={names[id]} key={id}>
                <Portrait id={id} />
                <small>{names[id]}</small>
              </span>
            ))}
          </div>
        </More>
      )}
    </div>
  );
}
export function Memberships({ teams }: { teams: ScoutTeam[] }) {
  return (
    <div className="lib-members">
      {teams.length ? (
        <>
          <span title={teams[0].name}>{teams[0].name}</span>
          {teams.length > 1 && (
            <More count={teams.length - 1} label="All teams">
              {teams.map((t) => (
                <div key={t.id}>{t.name}</div>
              ))}
            </More>
          )}
        </>
      ) : (
        <span className="lib-none">No team</span>
      )}
    </div>
  );
}
export function Slot({ role, player }: { role: Role; player?: LibraryPlayer | null }) {
  return (
    <div className="lib-slot">
      <span title={roleName(role)} aria-label={roleName(role)}>
        <RoleIcon role={role} />
      </span>
      {player ? (
        <>
          <b title={player.name}>
            <LinkedMark player={player} />
            {player.name}
          </b>
          <Rank rank={player.rank} />
          <PoolPreview role={role} player={player} />
        </>
      ) : (
        <span className="lib-none">{player === null ? 'Vacant' : 'Unavailable'}</span>
      )}
    </div>
  );
}
