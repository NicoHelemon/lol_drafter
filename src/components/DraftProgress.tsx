import { Icon } from './Visual';
import type { State } from '../domain/types';
import { advanceDraft, stage, draftStages } from '../domain/progression';
export default function DraftProgress({
  children,
  state,
  host,
  busy,
  change,
  undoCount,
  redoCount,
  onHistory,
}: {
  children: React.ReactNode;
  state: State;
  host: boolean;
  busy: boolean;
  change: (fn: (s: State) => State) => Promise<void>;
  undoCount: number;
  redoCount: number;
  onHistory: (action: 'undo' | 'redo') => void;
}) {
  const current = stage(state);
  return (
    <div
      className={`draft-progress ${state.openDraft ? 'open' : (current?.side ?? 'both')}`}
      role="region"
      aria-label="Draft progression"
    >
      {host && state.draftMode && (
        <div className="actions">
          <button
            aria-label="Undo"
            data-hint="Undo (Ctrl + Z)"
            aria-keyshortcuts="Control+z Meta+z"
            disabled={busy || !undoCount}
            onClick={() => onHistory('undo')}
          >
            <Icon name="undo" />
          </button>
          <button
            aria-label="Redo"
            data-hint="Redo (Ctrl + Y)"
            aria-keyshortcuts="Control+y Control+Shift+z Meta+y Meta+Shift+z"
            disabled={busy || !redoCount}
            onClick={() => onHistory('redo')}
          >
            <Icon name="redo" />
          </button>
        </div>
      )}
      {children}
      <span className="turn-divider" />
      {state.draftMode && !state.openDraft && (
        <span className="mode">
          {state.draftMode}{' '}
          {current && (
            <small>
              {(state.draftStep ?? 0) + 1}/{draftStages(state.draftMode).length}
            </small>
          )}
        </span>
      )}
      <h3>{state.openDraft || !state.draftMode ? 'Open draft' : (current?.label ?? 'Draft complete')}</h3>
      {host && state.draftMode && current && current.kind !== 'pick' && (
        <button disabled={busy} onClick={() => void change(advanceDraft)}>
          {current.kind === 'ban' ? 'No ban' : 'Skip remaining bans'}
        </button>
      )}
    </div>
  );
}
