import { lobbyMode, type LobbyMode } from '../domain/progression';
import type { State } from '../domain/types';

const modes = [
  { id: 'open', label: 'Open', description: 'Pick and ban freely for both teams, in any order.' },
  { id: 'ranked', label: 'Ranked', description: 'Enter bans together, then follow ranked pick order.' },
  { id: 'tournament', label: 'Tournament', description: 'Follow tournament ban and pick order.' },
] as const;

export default function DraftModeSelect({
  state,
  disabled,
  onChange,
}: {
  state: State;
  disabled: boolean;
  onChange: (mode: LobbyMode) => void;
}) {
  const selected = modes.find((m) => m.id === (state.draftMode ? lobbyMode(state) : 'open'))!;
  return (
    <div className="mode-switch">
      <h2>Lobby</h2>
      <div role="radiogroup" aria-label="Draft mode" aria-describedby="chosen-mode-description">
        {modes.map((m, i) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={m === selected}
            tabIndex={m === selected ? 0 : -1}
            aria-disabled={disabled}
            aria-description={m.description} data-hint={m.description}
            onClick={() => {
              if (!disabled && (m !== selected || !state.draftMode)) onChange(m.id);
            }}
            onKeyDown={(e) => {
              const keys: Record<string, number> = {
                Home: 0,
                End: 2,
                ArrowRight: i + 1,
                ArrowDown: i + 1,
                ArrowUp: i - 1,
                ArrowLeft: i - 1,
              };
              if (disabled || !(e.key in keys)) return;
              e.preventDefault();
              const next = (keys[e.key] + modes.length) % modes.length;
              e.currentTarget.parentElement?.querySelectorAll('button')[next].focus();
              if (next !== i) onChange(modes[next].id);
            }}
          >
            {m.label}
          </button>
        ))}
      </div>
      <small id="chosen-mode-description">{selected.description}</small>
    </div>
  );
}
