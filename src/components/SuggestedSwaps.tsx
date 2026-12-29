import CollectiveSwapPrompt from './CollectiveSwapPrompt';
import type { View } from '../projection/useProjection';
import { useBoardPopover } from './BoardPopover';
import {
  detailsLabel,
  holders,
  matchingSwap,
  type CollectiveSwap,
  type SwapOffer,
} from '../domain/swapActions';
import { SwapContext, swapLabels } from './SwapIndicator';
import { useLayoutEffect, useRef, type ReactNode, useEffect, useMemo, useState } from 'react';
import { evaluateSwaps, slot, swapIndex, swapPlan, type Swap } from '../domain/suggestedSwaps';
import type { Pair, State, Team, Role } from '../domain/types';
import { SwapSummary, SwapGlyph } from './SwapSummary';
import { names } from './Champions';
import { roleName } from '../domain/roles';
import { Modal } from './Modal';
import { swapAdvantage } from './roomScore';
import './suggestedSwaps.css';

const teams = ['ally', 'enemy'] as const;
type Load = { key: string; fragments: Pair[][] | null };

function useSwaps(state: State, base: Map<string, Pair>, view: View, version: number) {
  const { dataset, statisticsLoading, shrinkage, roleCatalogue } = state;
  // Load 4A shards only when the bar explicitly falls back. A pending
  // projection must expose neither the old arrows nor fallback actions.
  const revealed = !!view.reason;
  const [ally, enemy] = useMemo(
    () => teams.map((t) => (revealed ? swapPlan(state, t) : { keys: [], assignments: [] })),
    [state, revealed],
  );
  const keys = [...ally.keys, ...enemy.keys];
  const identity = revealed
    ? JSON.stringify([dataset.snapshotId, state.picks.ally.map(slot), state.picks.enemy.map(slot), keys])
    : 'projected:' + version;
  const ready = !statisticsLoading && !!shrinkage && (!!roleCatalogue || !dataset.snapshotId);
  const request = ready && dataset.snapshotId && keys.length ? identity : '';
  const [loaded, setLoaded] = useState<Load>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!request) return;
    let active = true;
    // A synthetic board has no snapshot and must never initialize an authenticated client.
    import('../lib/rooms')
      .then(({ loadSwapFragments }) => loadSwapFragments(dataset, keys))
      .then((fragments) => {
        if (active) setLoaded({ key: request, fragments });
      })
      .catch(() => {
        if (active) setLoaded({ key: request, fragments: null });
      });
    return () => {
      active = false;
    };
    // The immutable snapshot and the exact set of requested seats define the read.
  }, [request, retry]);

  const fragments = request && loaded?.key === request ? loaded.fragments : undefined;
  const results = useMemo(() => {
    if (!revealed) return view.projection?.swaps;
    if (!ready || !keys.length || (request && !fragments)) return;
    const index = swapIndex(state, base, fragments ?? []);
    return {
      ally: evaluateSwaps(state, 'ally', ally, index),
      enemy: evaluateSwaps(state, 'enemy', enemy, index),
    };
    // Eligibility is completely described by the possible edges in identity.
  }, [identity, ready, base, shrinkage, fragments, revealed, view.projection]);
  return {
    results,
    failed: fragments === null,
    retry: () => {
      setLoaded(undefined);
      setRetry((n) => n + 1);
    },
  };
}

function Perform({ mode, row, run }: { mode: string; row: Swap; run: (touch: boolean) => void }) {
  const touch = useRef(false);
  return (
    <button
      className="swap-perform"
      type="button"
      disabled={mode === 'Pending'}
      aria-label={[
        mode,
        ...row.moves.map(({ proposed: p }) => names[p.championId] + ' ' + roleName(p.role)),
        swapAdvantage(row).short,
      ].join(', ')}
      onPointerDown={(e) => {
        touch.current = e.pointerType !== 'mouse';
      }}
      onClick={(e) => run(e.detail > 0 && touch.current)}
    >
      <SwapGlyph />
      {mode}
    </button>
  );
}

export default function SuggestedSwaps({
  state,
  base,
  view,
  children,
  version,
  uid,
  readOnly,
  busy,
  pending,
  onOffer,
  swapRequest,
}: {
  state: State;
  base: Map<string, Pair>;
  view: View;
  children: ReactNode;
  version: number;
  uid: string;
  swapRequest?: { request: CollectiveSwap; respond: (accept: boolean) => void };
  readOnly: boolean;
  busy: boolean;
  pending: Set<Role>;
  onOffer: (offer: SwapOffer) => void;
}) {
  const { results, failed, retry } = useSwaps(state, base, view, version);
  const label = results && detailsLabel(results.ally.all, results.enemy.all);
  const projected = !!view.projection;
  const identity = version + ':' + projected + ':';
  const trigger = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [opened, setOpen] = useState(false);
  const [team, setTeam] = useState<Team>('ally');
  const [expanded, expand] = useState(false);
  const [preview, highlight] = useState<Swap | null>(null);
  const [target, setTarget] = useState<Swap>();
  const [review, setReview] = useState<{ side: Team; row: Swap; identity: string }>();
  const available = teams.filter((t) => results?.[t].all.length);
  const active = available.includes(team) ? team : (available[0] ?? team);
  const current = results?.[active];
  const full = expanded && !!current && current.all.length > current.frontier.length;
  // The frontier is stored simplest first. Presentation alone reverses it.
  const rows = full ? current?.all : current?.frontier.slice().reverse();
  const open = !!label && opened;
  function close() {
    setOpen(false);
    highlight(null);
    setTarget(undefined);
  }
  useBoardPopover(open, close, trigger, panel, 'swaps', opener);
  useLayoutEffect(() => {
    if (!results) return;
    if (!label) close();
    else if (active !== team) {
      setTeam(active);
      expand(false);
    }
  }, [results, label, active, team]);
  useLayoutEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
  }, [active, full, open]);
  useLayoutEffect(() => {
    if (!target || !open) return;
    const item = panel.current?.querySelector<HTMLElement>('[data-swap-key="' + target.key + '"]');
    item?.focus({ preventScroll: true });
    setTarget(undefined);
  }, [target, open]);
  const best = { ally: results?.ally.all[0], enemy: results?.enemy.all[0] };
  function action(side: Team, row: Swap) {
    if (readOnly) return 'Spectating';
    if (busy || (side === 'ally' && row.moves.some((m) => pending.has(m.current.role)))) return 'Pending';
    return holders(state, side, row).some((id) => id !== uid) ? 'Propose' : 'Swap';
  }
  function activate(side: Team, row: Swap, touch: boolean, source?: HTMLButtonElement) {
    if (!results?.[side].all.includes(row)) return;
    const mode = action(side, row);
    if (mode === 'Pending') return;
    if (mode === 'Spectating') {
      opener.current = source ?? null;
      setTeam(side);
      expand(false);
      setTarget(row);
      setOpen(true);
      return;
    }
    if (touch) {
      setReview({ side, row, identity });
      return;
    }
    close();
    setReview(undefined);
    const { moves, before, after } = row;
    onOffer({ team: side, moves, before, after, projected });
  }
  function toggle() {
    if (open) return close();
    opener.current = null;
    const complex = (side: Team) =>
      !!results && (results[side].all.length > 1 || results[side].all.some((r) => r.moves.length > 2));
    setTeam(!best.ally || (complex('enemy') && !complex('ally')) ? 'enemy' : 'ally');
    expand(false);
    setOpen(true);
  }
  const controls = failed ? (
    <div className="swap-retry" role="status">
      Could not load swap statistics. <button onClick={retry}>Retry</button>
    </div>
  ) : label && current ? (
    <div className={'swap-panel side-' + state.side}>
      <button
        type="button"
        className="swap-toggle"
        ref={trigger}
        onClick={toggle}
        aria-expanded={open}
        aria-controls="suggested-swaps"
      >
        <SwapGlyph />
        {label}
        <SwapGlyph kind="down" />
      </button>
      {open && (
        <div
          className="swap-content"
          ref={panel}
          id="suggested-swaps"
          role="region"
          aria-label="Suggested swaps"
        >
          <div className="swap-heading">
            {available.length === 1 ? (
              <b className={'swap-' + active}>{swapLabels[active]}</b>
            ) : (
              <div className="swap-options">
                {available.map((t) => (
                  <button
                    type="button"
                    key={t}
                    className={'swap-' + t}
                    aria-pressed={active === t}
                    onClick={() => {
                      if (active !== t) {
                        setTeam(t);
                        expand(false);
                        highlight(null);
                      }
                    }}
                  >
                    {swapLabels[t]}
                  </button>
                ))}
              </div>
            )}
            {current.all.length > current.frontier.length && (
              <button className="swap-expand" aria-expanded={full} onClick={() => expand(!full)}>
                {full ? 'Show less' : 'Show all (' + current.all.length + ')'}
                <SwapGlyph kind="down" />
              </button>
            )}
          </div>
          {!projected && <small>Revealed picks only</small>}
          <ol>
            {rows?.map((row) => (
              <li
                className="swap-row"
                key={identity + active + row.key + row.gain}
                data-swap-key={row.key}
                tabIndex={0}
                onMouseEnter={() => highlight(row)}
                onMouseLeave={() => highlight(null)}
                onFocus={() => highlight(row)}
                onBlur={() => highlight(null)}
              >
                <SwapSummary row={row}>
                  {!readOnly && (
                    <Perform
                      mode={action(active, row)}
                      row={row}
                      run={(touch) => activate(active, row, touch)}
                    />
                  )}
                </SwapSummary>
              </li>
            ))}
          </ol>
          {current.skipped > 0 && <small>{current.skipped} excluded for incomplete coverage.</small>}
        </div>
      )}
    </div>
  ) : null;
  const valid =
    review &&
    !swapRequest &&
    review.identity === identity &&
    results?.[review.side].all.includes(review.row) &&
    !readOnly;
  const propose = review && action(review.side, review.row) === 'Propose';
  const verb = propose ? 'Propose swap' : 'Swap champions';
  return (
    <SwapContext.Provider
      value={{
        best,
        controls,
        identity,
        projected,
        side: state.side,
        action,
        activate,
        highlight,
        preview: preview && teams.some((t) => results?.[t].all.includes(preview)) ? preview : null,
      }}
    >
      {children}
      {swapRequest && (
        <CollectiveSwapPrompt
          key={swapRequest.request.id}
          {...swapRequest}
          uid={uid}
          state={state}
          busy={busy}
          verified={
            results &&
            !!label &&
            projected === swapRequest.request.projected &&
            !!matchingSwap(swapRequest.request, results[swapRequest.request.team].all)
          }
        />
      )}
      {valid && (
        <Modal style="swap-confirm" label={verb} close={() => setReview(undefined)}>
          <h2>{verb}?</h2>
          <p>
            {propose ? 'Each affected teammate must agree.' : 'Champions will move immediately.'} Roles stay
            the same.
          </p>
          <SwapSummary row={review.row} />
          <footer>
            <button data-initial onClick={() => setReview(undefined)}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={action(review.side, review.row) === 'Pending'}
              onClick={() => activate(review.side, review.row, false)}
            >
              {verb}
            </button>
          </footer>
        </Modal>
      )}
    </SwapContext.Provider>
  );
}
