import { useRef, useState } from 'react';
import type { View } from '../projection/useProjection';
import { names, Portrait } from './Champions';
import { Icon } from './Visual';
import { banValue } from './roomScore';
import './banSuggestions.css';

const chance = (p: number) => (100 * p).toFixed(1) + '%';

export default function BanSuggestions({
  view,
  initial,
  replacing,
  disabled,
  onSelect,
  browse,
}: {
  view?: View;
  initial?: string;
  replacing?: string;
  disabled: boolean;
  onSelect: (id: string) => void;
  browse?: () => void;
}) {
  const [inspected, inspect] = useState(initial);
  const [details, explain] = useState(false);
  const [armed, arm] = useState<string>();
  // The parent keys the whole strip by Room revision and target slot. Also
  // reject a pointer sequence spanning a local worker refresh.
  const pressed = useRef<{ id: string; projection: View['projection']; touch: boolean }>(undefined);
  const projection = view?.projection;
  const rows = projection?.suggestions ?? [];
  const active = rows.find((row) => row.championId === inspected) ?? rows[0];
  const message = projection
    ? 'No suggested bans'
    : view && 'pending' in view
      ? 'Updating suggestions…'
      : 'Suggestions unavailable';
  return (
    <div className={'sb ' + (browse ? 'sb-short' : 'sb-wide')}>
      <div className="sb-main">
        <div className="sb-heading">
          <strong>Suggested bans</strong>
          {active && (
            <button
              type="button"
              className="sb-info"
              aria-label="How suggested bans work"
              aria-expanded={details}
              onClick={() => explain(!details)}
            >
              <Icon name="info" size={14} />
            </button>
          )}
        </div>
        {!active ? (
          <span role="status">{message}</span>
        ) : (
          <div className="sb-row">
            {rows.map((row) => {
              const id = row.championId;
              return (
                <button
                  type="button"
                  key={id}
                  className="sb-option"
                  disabled={disabled}
                  aria-label={(browse ? 'Inspect ' : 'Ban ') + names[id]}
                  data-focus={active === row || undefined}
                  aria-description={
                    'Ban score ' +
                    banValue(row.score, true) +
                    (details ? ', draft advantage change ' + banValue(row.globalGain, true) : '')
                  }
                  onPointerMove={(e) => {
                    if (e.pointerType === 'mouse' && !e.buttons) inspect(id);
                  }}
                  onFocus={() => inspect(id)}
                  onPointerDown={(e) => {
                    pressed.current = { id, projection, touch: e.pointerType === 'touch' };
                    inspect(id);
                  }}
                  onKeyDown={() => {
                    pressed.current = undefined;
                  }}
                  onClick={(e) => {
                    const start = pressed.current;
                    pressed.current = undefined;
                    if (e.detail && (start?.id !== id || start.projection !== projection)) return;
                    if (!browse && start?.touch && e.detail !== 0 && armed !== id) {
                      arm(id);
                      return;
                    }
                    arm(undefined);
                    onSelect(id);
                  }}
                >
                  <Portrait id={id} />
                </button>
              );
            })}
          </div>
        )}
        {!browse && armed && <span role="status">Tap {names[armed]} again to ban.</span>}
      </div>
      {active && projection && (
        <div className="sb-detail">
          <div aria-live="polite" aria-atomic="true">
            {replacing && <div className="sb-context">Starting with {names[replacing]} unbanned</div>}
            <div className="sb-id">
              <strong>{names[active.championId]}</strong>
              <span>
                Ban score <b>{banValue(active.score, true)}</b>
              </span>
            </div>
            {details && (
              <div className="sb-adv">
                <span>Draft advantage</span>
                <span>
                  {banValue(projection.mean)} <i>→</i> {banValue(active.after)}{' '}
                  <b>({banValue(active.globalGain, true)})</b>
                </span>
              </div>
            )}
          </div>
          {details && (
            <div className="sb-math">
              <div>
                Enemy-only gain <b>{banValue(active.enemyGain, true)}</b>
              </div>
              <p>
                Bans are ranked by the smaller of two gains. Enemy-only gain assumes your team can still pick{' '}
                {names[active.championId]}. Draft advantage includes the ban for both teams.
              </p>
              <div>Pick chance before the ban</div>
              <div>
                <span>
                  Allies <b>{chance(active.ally)}</b>
                </span>
                <span>
                  Enemies <b>{chance(active.enemy)}</b>
                </span>
              </div>
              <p>Each suggestion is for the next ban only. Values are rounded separately.</p>
            </div>
          )}
        </div>
      )}
      {browse && (
        <button type="button" disabled={disabled} className="sb-browse" onClick={browse}>
          Browse champions <Icon name="right" size={13} />
        </button>
      )}
    </div>
  );
}
