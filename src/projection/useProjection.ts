import { useEffect, useMemo, useRef, useState } from 'react';
import type { State } from '../domain/types';
import { revision, roomJob, type Reply, type Outcome } from './room';

export type View = Outcome | { pending: true; projection?: never; reason?: never };
export function useProjection(state: State): View {
  const input = useMemo(() => {
    const job = roomJob(state);
    return job && { job, key: revision(state, job) };
  }, [state]);
  const key = input?.key;
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const [answer, setAnswer] = useState<{ key: string; value: Outcome }>();
  const [retry, setRetry] = useState(0);
  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
    },
    [],
  );
  useEffect(() => {
    if (!input || !key) return;
    const id = ++sequence.current;
    let retryTimer: number | undefined;
    function finish(value: Outcome) {
      if (id !== sequence.current) return;
      setAnswer({ key: key!, value });
      if (value.reason?.includes('unavailable'))
        retryTimer = window.setTimeout(() => setRetry((n) => n + 1), 30000);
    }
    function fail() {
      if (id !== sequence.current) return;
      worker.current?.terminate();
      worker.current = null;
      finish({ reason: 'Projection worker unavailable.' });
    }
    const timer = setTimeout(() => {
      try {
        const w = (worker.current ??= new Worker(new URL('./projection.worker.ts', import.meta.url), {
          type: 'module',
        }));
        w.onmessage = ({ data }: MessageEvent<Reply>) => {
          if (data.id === id) finish(data);
        };
        w.onerror = fail;
        w.onmessageerror = fail;
        w.postMessage({ id, job: input!.job });
      } catch {
        fail();
      }
    }, 35);
    return () => {
      ++sequence.current;
      clearTimeout(timer);
      clearTimeout(retryTimer);
    };
    // The revision covers every input. Incidental hydration and presence updates must not restart the worker.
  }, [key, retry]);
  if (!input)
    return state.statisticsLoading
      ? { pending: true }
      : { reason: state.dataset.fictional ? 'Fictional data.' : 'Projection data unavailable.' };
  return answer && answer.key === key ? answer.value : { pending: true };
}
