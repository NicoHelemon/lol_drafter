import type { ReactNode } from 'react';
import type { SwapOffer } from '../domain/swapActions';
import type { Role } from '../domain/types';
import { roleName } from '../domain/roles';
import { names, Portrait } from './Champions';
import { RoleIcon } from './RoleIcon';
import { swapAdvantage } from './roomScore';

export function SwapGlyph({ kind = 'swap' }: { kind?: 'swap' | 'right' | 'down' | 'eye' | 'mouse' }) {
  const path = {
    swap: 'M3 6h14l-3.5-3.5M17 14H3l3.5 3.5',
    right: 'M3 10h14m-5-5 5 5-5 5',
    down: 'M5 8l5 5 5-5',
    eye: 'M1 10Q10 -4 19 10Q10 24 1 10ZM13 10a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
    mouse: 'M3 2l14 7-6 2-2 6z',
  };
  return (
    <svg
      viewBox="0 0 20 20"
      width="16"
      height="16"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={kind === 'swap' ? 2.2 : 1.6}
    >
      <path d={path[kind]} />
    </svg>
  );
}

export function SwapSummary({
  row,
  mine,
  children,
}: {
  row: Pick<SwapOffer, 'moves' | 'before' | 'after'>;
  mine?: Role | null;
  children?: ReactNode;
}) {
  const value = swapAdvantage(row);
  return (
    <div className="swap-summary">
      <div className="swap-moves">
        {row.moves.map(({ current, proposed }) => (
          <div key={current.role} data-mine={current.role === mine || undefined}>
            <span className="swap-role">
              <RoleIcon role={current.role} />
              <span>{roleName(current.role)}</span>
            </span>
            <span className="swap-old">
              {names[current.championId]}
              <Portrait id={current.championId} />
            </span>
            <span className="swap-direction" aria-label="becomes">
              <SwapGlyph kind="right" />
            </span>
            <span className="swap-new">
              <Portrait id={proposed.championId} />
              {names[proposed.championId]}
            </span>
          </div>
        ))}
      </div>
      <div className="swap-impact">
        <span>Draft advantage</span>
        <span className="swap-comparison">
          {value.before}
          <SwapGlyph kind="right" />
          {value.after}
          <strong
            className={
              row.after > row.before ? 'swap-positive' : row.after < row.before ? 'swap-negative' : ''
            }
          >
            ({value.delta})
          </strong>
        </span>
        {children}
      </div>
    </div>
  );
}
