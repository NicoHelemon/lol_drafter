import {historyKey} from '../components/keyboard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { analysisConnection } from './data';
import { configurationSpace, enemyPopulation } from './configuration';
import { searchInput, searchKey, MAX_SEARCH_CARTESIAN, type CompositionRecommendation } from './search';
import { emptyAnalysisTeam, type AnalysisTeam } from './teams';
import { championIds } from '../data/provider';
import type { AnalysisWorkerMessage, AnalysisWorkerRequest } from './protocol';
import type { AnalysisContext } from './model';
import { selectionMessage } from './presentation';
import { errorMessage } from '../lib/errors';

// History stores UI frames only. Simulation buffers live in a bounded cache,
// keyed by snapshot, seed, effective distributions and any inspected lineup.
export type Detail = Pick<CompositionRecommendation, 'picks' | 'id'>;
export type Frame = {
  ally: AnalysisTeam;
  enemy: AnalysisTeam;
  bans: string[];
  seed: string;
  detail?: Detail;
  auto: boolean;
  view: 'analysis' | 'search';
};
export const emptyFrame = (seed = '20261216'): Frame => ({
  ally: emptyAnalysisTeam(),
  enemy: emptyAnalysisTeam(),
  bans: [],
  seed,
  auto: false,
  view: 'analysis',
});
export type Answer = Extract<AnalysisWorkerMessage, { type: 'result' }> & { picks: Detail['picks']; key: string };
type Ranking = Extract<AnalysisWorkerMessage, { type: 'search-result' }> & { key: string };
type Job = { kind: 'analysis' | 'search'; delay: number; scroll: boolean };
type History = { current: Frame; past: Frame[]; future: Frame[] };
type Progress = Extract<AnalysisWorkerMessage, { type: 'progress' }>;
export function describe(frame: Frame, context?: AnalysisContext) {
  const input = searchInput(frame.ally, frame.bans, enemyPopulation(frame.enemy), Number(frame.seed));
  const key = searchKey(context?.metadata.snapshotId, input) + (frame.seed.trim() === '' ? '|invalid' : '');
  const space = configurationSpace(input, context?.catalogue, championIds);
  const validation = !frame.seed.trim()
    ? 'Choose a seed.'
    : space.kind === 'incomplete' || space.kind === 'incompatible'
      ? space.message
      : '';
  const reason =
    validation ||
    (space.kind === 'partial'
      ? 'Add candidates to all five allied roles to search.'
      : space.kind === 'unique'
        ? 'Only one allied composition is possible.'
        : space.upperBound > MAX_SEARCH_CARTESIAN
          ? 'This search is too large. Select champions or reduce pools.'
          : '');
  const picks = frame.detail?.picks ?? (space.kind === 'unique' ? space.picks : []);
  return {
    input,
    key,
    space,
    validation,
    reason,
    picks,
    analysisKey: frame.detail ? key + '|' + frame.detail.id : key,
  };
}
export function useWorkspace(context?: AnalysisContext) {
  const [history, set] = useState<History>(() => ({ current: emptyFrame(), past: [], future: [] }));
  const { current: frame, past, future } = history;
  const info = useMemo(() => describe(frame, context), [frame, context]);
  const { key, analysisKey, validation, reason, input, picks } = info;
  const [answers, store] = useState<Answer[]>([]),
    [rank, save] = useState<Ranking>();
  const [job, schedule] = useState<Job>(),
    [progress, report] = useState<Progress>(),
    [error, fail] = useState('');
  const worker = useRef<Worker | null>(null),
    serial = useRef(0),
    afterSearch = useRef<Job | undefined>(undefined),
    output = useRef<HTMLDivElement>(null);
  const ranking = rank?.key === key ? rank : undefined;
  const answer = answers.find((r) => r.key === analysisKey);
  function reveal() {
    requestAnimationFrame(() => {
      const el = output.current;
      if (el && (el.getBoundingClientRect().top > innerHeight - 155 || el.getBoundingClientRect().top < 120))
        el.scrollIntoView({ block: 'start' });
    });
  }
  function cancel() {
    ++serial.current;
    afterSearch.current = undefined;
    save((old) => old?.result.complete ? old : undefined);
    schedule(undefined);
    report(undefined);
    fail('');
  }
  function resetResults() {
    cancel();
    store([]);
    save(undefined);
    set((h) => ({ ...h, current: { ...h.current, detail: undefined, view: 'analysis', auto: false } }));
  }
  function move(next: History, delay = 180) {
    const to = next.current;
    const dest = describe(to, context);
    cancel();
    set(next);
    if (to.auto && context && !dest.validation && !answers.some((r) => r.key === dest.analysisKey))
      schedule({ kind: 'analysis', delay, scroll: false });
  }
  function edit(patch: Partial<Frame>, delay = 180) {
    const next = { ...frame, detail: undefined, ...patch };
    if (JSON.stringify(frame) === JSON.stringify(next)) return;
    move({ current: next, past: [...past.slice(-49), frame], future: [] }, delay);
  }
  function reset() {
    edit(emptyFrame(frame.seed));
    cancel();
    store([]);
    save(undefined);
  }
  function undo() {
    if (past.length) move({ current: past.at(-1)!, past: past.slice(0, -1), future: [frame, ...future] });
  }
  function redo() {
    if (future.length) move({ current: future[0], past: [...past, frame], future: future.slice(1) });
  }
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      const action=historyKey(e);
      if(!action)return;
      e.preventDefault();
      if(action==='redo')redo();else undo();
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  function open(kind: Job['kind'], detail?: Detail) {
    if (!context || validation || (kind === 'search' && reason)) return;
    const next = { ...frame, view: kind, detail, auto: frame.auto || kind === 'analysis' };
    const ready =
      kind === 'search' ? ranking : answers.find((r) => r.key === describe(next, context).analysisKey);
    // Once the first tier is visible, navigation can reuse the running search.
    // Queue uncached details behind it rather than losing the remaining tiers.
    if (job?.kind === 'search' && ranking && !ranking.result.complete) {
      afterSearch.current = ready ? undefined : { kind, delay: 0, scroll: true };
      set({ ...history, current: next });
      reveal();
      return;
    }
    cancel();
    set({ ...history, current: next });
    if (ready) reveal();
    else schedule({ kind, delay: 0, scroll: true });
  }
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  // A single request owns the worker. Superseding a job cancels both the debounce
  // and a pending download. Also guard the async session and late worker messages.
  useEffect(() => {
    if (!job || !context) return;
    const id = ++serial.current;
    const valid = () => id === serial.current;
    let revealed = false;
    function finish(message = '') {
      if (valid()) {
        fail(message);
        report(undefined);
        const queued = afterSearch.current;
        afterSearch.current = undefined;
        if (message) save((old) => old?.id === id ? undefined : old);
        schedule(queued);
        if (job?.scroll && !revealed) reveal();
      }
    }
    async function run() {
      if (!valid() || !context || !job) return;
      report({ type: 'progress', id, phase: 'loading', done: 0, total: 1 });
      try {
        const connection = await analysisConnection();
        if (!valid()) return;
        const w = (worker.current ??= new Worker(new URL('./analysis.worker.ts', import.meta.url), {
          type: 'module',
        }));
        w.onerror = () => {
          w.terminate();
          worker.current = null;
          finish('The analysis worker stopped. Please retry.');
        };
        w.onmessage = ({ data: m }: MessageEvent<AnalysisWorkerMessage>) => {
          if (!valid() || id !== m.id) return;
          if (m.type === 'progress') {
            report(m);
            return;
          }
          if (m.type === 'error') {
            finish(selectionMessage(m.message));
            return;
          }
          if (m.type === 'search-result') {
            save({ ...m, key });
            if (!m.result.complete) {
              if (job.scroll && !revealed) reveal();
              revealed = true;
              return;
            }
          } else
            store((old) => [
              { ...m, key: analysisKey, picks },
              ...old.filter((r) => r.key !== analysisKey).slice(0, 4),
            ]);
          finish();
        };
        const payload = { id, connection, context };
        w.postMessage(
          job.kind === 'search' || !picks.length
            ? { ...payload, type: job.kind === 'search' ? 'search' : 'pool', input }
            : ({
                ...payload,
                type: 'run',
                input: { picks, enemy: input.enemy, bans: input.bans, seed: input.seed },
              } satisfies AnalysisWorkerRequest),
        );
      } catch (e) {
        finish(errorMessage(e));
      }
    }
    const timer = setTimeout(run, job.delay);
    return () => {
      clearTimeout(timer);
      if (valid()) ++serial.current;
      worker.current?.postMessage({ type: 'cancel', id } satisfies AnalysisWorkerRequest);
    };
  }, [job, context, job?.kind === 'search' ? key : analysisKey]);
  return {
    frame,
    edit,
    reset,
    resetResults,
    undo,
    redo,
    canUndo: !!past.length,
    canRedo: !!future.length,
    open,
    cancel,
    job,
    progress,
    error,
    output,
    answer,
    previous: answers[0],
    ranking,
    global: answers.some((a) => a.key === key),
    ...info,
  };
}
