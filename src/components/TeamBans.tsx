import { useId, useRef, useState, useLayoutEffect, type ReactNode, type PointerEvent } from 'react';
import type { Picker } from '../App';
import type { State, Team } from '../domain/types';
import { unavailable } from '../domain/scoring';
import { canBan, chooseBan } from '../domain/progression';
import { record } from '../domain/state';
import type { View } from '../projection/useProjection';
import { names, Portrait } from './Champions';
import { Icon } from './Visual';
import { useBoardPopover } from './BoardPopover';
import BanSuggestions, { useBanChoice } from './BanSuggestions';

export default function TeamBans({
  team,
  state,
  busy,
  readOnly,
  version,
  view,
  setPicker,
  change,
  children,
}: {
  team: Team;
  state: State;
  busy: boolean;
  readOnly: boolean;
  version: number;
  view: View;
  setPicker: (picker: Picker) => void;
  change: (fn: (s: State) => State) => Promise<void>;
  children: ReactNode;
}) {
  const bans = state.bans[team];
  const next = bans.findIndex((id, i) => !id && canBan(state, team, i));
  const available = team === 'ally' && !readOnly && next !== -1;
  const first = view.projection?.suggestions.slice(0, 3) ?? [];
  const trigger = useRef<HTMLButtonElement>(null),
    panel = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'hover' | 'pinned'>();
  const [preview, setPreview] = useState<string>();
  const timer = useRef<number>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  const choice = useBanChoice(view, ban, (id) => {
    cancel();
    setPreview(id);
    setMode('pinned');
  });
  function close() {
    choice.clear();
    cancel();
    setMode(undefined);
    setPreview(undefined);
  }
  const visible = available && !!mode;
  const panelId = useId();
  useBoardPopover(visible, close, trigger, panel, 'ban');
  useLayoutEffect(() => {
    close();
    return cancel;
  }, [version, available]);
  function hover(e: PointerEvent, id?: string) {
    if (e.pointerType !== 'mouse' || e.buttons || busy || !available) return;
    cancel();
    setPreview(id);
    if (!visible) timer.current = window.setTimeout(() => setMode('hover'), 135);
  }
  function leave() {
    cancel();
    if (mode === 'hover') timer.current = window.setTimeout(close, 250);
  }
  function ban(id: string) {
    if (!available || busy || unavailable(state).has(id)) return;
    close();
    void change((s) => record(chooseBan(s, team, next, id), 'Banned ' + names[id]));
  }
  function choose(slot: number, id: string | null) {
    if (busy || readOnly || !canBan(state, team, slot) || bans[slot] !== id) return;
    if (panel.current?.contains(document.activeElement)) trigger.current?.focus({ preventScroll: true });
    close();
    setPicker(
      state.openDraft
        ? { kind: 'bans', team, target: { slot, id } }
        : state.draftMode === 'ranked'
          ? { kind: 'bans', team }
          : { kind: 'ban', team, slot },
    );
  }
  const active = state.draftMode && !state.openDraft && bans.some((_, i) => canBan(state, team, i));
  return (
    <section
      className={'team-bans ' + team + (active ? ' current-bans' : '')}
      aria-label={team === 'ally' ? 'Ally bans' : 'Enemy bans'}
    >
      {children}
      {available ? (
        <div className="sb-origin" onPointerLeave={leave}>
          <button
            type="button"
            ref={trigger}
            className="sb-trigger"
            aria-expanded={visible}
            aria-controls={visible ? panelId : undefined}
            onPointerEnter={(e) => hover(e)}
            onClick={() => {
              cancel();
              if (mode === 'pinned') close();
              else setMode('pinned');
            }}
          >
            {first.length ? 'Suggested bans' : 'Bans'} <Icon name="down" size={12} />
          </button>
          {!!first.length && (
            <div className="sb-early">
              {first.map(({ championId: id }) => (
                <button
                  type="button"
                  key={version + ':' + id}
                  disabled={busy}
                  {...choice.button(id)}
                  onPointerEnter={(e) => hover(e, id)}
                  onFocus={() => setPreview(id)}
                >
                  <Portrait id={id} />
                </button>
              ))}
            </div>
          )}
          {visible && (
            <div
              ref={panel}
              id={panelId}
              className="sb-float"
              data-mode={mode}
              onPointerEnter={cancel}
              onFocusCapture={() => {
                cancel();
                setMode('pinned');
              }}
            >
              <BanSuggestions
                key={preview}
                view={view}
                initial={preview}
                disabled={busy}
                choice={choice}
                browse={() => choose(next, null)}
              />
            </div>
          )}
        </div>
      ) : (
        <b>Bans</b>
      )}
      <div className="bans">
        {bans.map((id, slot) => {
          const enabled = !busy && !readOnly && canBan(state, team, slot);
          const reveal = available && enabled && !id;
          return (
            <div key={slot}>
              <button
                data-hint={id ? names[id] : undefined}
                aria-label={`Ban ${slot + 1} ${team}`}
                disabled={!enabled}
                onPointerEnter={reveal ? (e) => hover(e) : undefined}
                onPointerLeave={reveal ? leave : undefined}
                onClick={() => choose(slot, id)}
              >
                {id ? <Portrait id={id} /> : <span>+</span>}
              </button>
              {id && state.openDraft && (
                <button
                  className="remove-ban"
                  aria-label={'Remove ban ' + names[id]}
                  disabled={!enabled}
                  onClick={() =>
                    void change((s) => {
                      s.bans[team][slot] = null;
                      return record(s, 'Unbanned ' + names[id]);
                    })
                  }
                >
                  <Icon name="close" size={13} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
