import ProjectionHelp from './ProjectionHelp';
import type { View } from '../projection/useProjection';
import type { teamAdvantage } from '../domain/teamScore';
import type { State } from '../domain/types';
import { draftAdvantage } from './roomScore';

type Side = State['side'];

export default function TeamAdvantage({
  result,
  side,
  view,
}: {
  view: View;
  result: ReturnType<typeof teamAdvantage>;
  side: Side;
}) {
  const value = view.projection?.mean ?? (view.reason ? result.value : null);
  const { label, color } = draftAdvantage(value, side);
  const position = value === null || color === 'neutral' ? 50 : 50 - Math.max(-1, Math.min(1, value)) * 50;
  const waiting = 'pending' in view;
  return (
    <div className={`team-advantage ${color}`} role="group" aria-label="Draft advantage">
      <div className="advantage-label">
        <strong>Draft advantage</strong> <b>{waiting ? '…' : label}</b>
        {view.reason && (
          <small className="sr-only">
            {value === null ? 'Awaiting team scores' : result.provisional ? 'Provisional' : ''}
          </small>
        )}
        <ProjectionHelp view={view} count={result.ally.picks + result.enemy.picks} />
      </div>
      <div
        className="advantage-track"
        role="img"
        aria-label={`Draft advantage ${waiting ? 'updating' : label}. Positive favors allies, negative favors enemies. Scale capped at one point per side.`}
      >
        <span
          className="advantage-fill"
          style={{ left: `${Math.min(50, position)}%`, width: `${Math.abs(position - 50)}%` }}
        />
        <span className="advantage-zero" />
        {value !== null && <span className="advantage-marker" style={{ left: `${position}%` }} />}
      </div>
      <div className="advantage-scale">
        <span>Allies +1</span>
        <span>Even</span>
        <span>Enemies −1</span>
      </div>
    </div>
  );
}
