import { useEffect, useRef, useState } from 'react';
import { supabase } from '../../lib/client';
import { shared, snapshot, editLease, type RecordItem, type Space, type Snapshot } from '../../lib/shared';
import { errorMessage } from '../../lib/errors';

export function useSpaces() {
  const [spaces, setSpaces] = useState<Space[]>([]),
    [space, set] = useState(''),
    [user, identify] = useState(''),
    [ready, enable] = useState(false);
  const [opening, start] = useState(!!supabase);
  const [notice, warn] = useState('');
  const epoch = useRef(0),
    sessionUser = useRef<string | undefined>(undefined);
  const key = (uid: string) => 'draftroom-library-' + uid;
  async function refresh(preferred?: string) {
    if (!supabase) return;
    const seq = ++epoch.current;
    const session = (await supabase.auth.getSession()).data.session;
    if (!session || session.user.is_anonymous || seq !== epoch.current) return;
    const uid = session.user.id;
    sessionUser.current = uid;
    try {
      const values = await shared<Space[]>('spaces');
      if (seq !== epoch.current || !Array.isArray(values)) return;
      identify(uid);
      setSpaces(values);
      enable(true);
      const next = preferred ?? localStorage.getItem(key(uid)) ?? '';
      const active = values.some((x) => x.id === next) ? next : '';
      set(active);
      localStorage.setItem(key(uid), active);
    } catch (e) {
      if (seq === epoch.current && preferred !== undefined) warn(errorMessage(e));
    }
  }
  function select(id: string) {
    ++epoch.current;
    set(id);
    warn('');
    if (user) localStorage.setItem(key(user), id);
  }
  useEffect(() => {
    if (!supabase) return;
    let live = true;
    void refresh().finally(() => {
      if (live) start(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (sessionUser.current && session?.user.id !== sessionUser.current)) {
        sessionUser.current = session?.user.id;
        ++epoch.current;
        set('');
        setSpaces([]);
        enable(false);
        identify('');
        warn('');
        if (session && !session.user.is_anonymous) {
          start(true);
          window.setTimeout(() => {
            if (live)
              void refresh().finally(() => {
                if (live) start(false);
              });
          }, 0);
        }
      }
    });
    return () => {
      live = false;
      ++epoch.current;
      data.subscription.unsubscribe();
    };
  }, []);
  return { space, spaces, opening, ready, select, refresh, notice, warn, user };
}
export type Spaces = ReturnType<typeof useSpaces>;

// Each mounted scope owns its request sequence. Late responses cannot replace newer edits.
export function useSnapshot(scope: Spaces, paused = false) {
  const [view, show] = useState<Snapshot>(),
    [warning, setWarning] = useState('');
  const current = useRef<Snapshot | undefined>(undefined),
    serial = useRef(0);
  const space = scope.space;
  async function sync() {
    if (!space || paused) return;
    const seq = ++serial.current;
    try {
      const next = await snapshot(space, current.current?.revision);
      if (seq !== serial.current) return;
      const combined = {
        ...next,
        players: next.players ?? [
          ...(current.current?.players ?? []).filter((p) => p.kind !== 'linked'),
          ...(next.links ?? []),
        ],
        teams: next.teams ?? current.current?.teams ?? [],
      };
      current.current = combined;
      show(combined);
      setWarning('');
    } catch (e) {
      if (seq !== serial.current) return;
      const msg = errorMessage(e);
      if (/access lost|Sign in/.test(msg)) {
        show(undefined);
        scope.select('');
        scope.warn('Access ended. Returned to My library.');
        void scope.refresh('');
      } else setWarning('Could not refresh this library. Retrying… ' + msg);
    }
  }
  useEffect(() => {
    if (!space || paused) return;
    let pending = false;
    const poll = () => {
      if (!document.hidden && !pending) {
        pending = true;
        void sync().finally(() => (pending = false));
      }
    };
    poll();
    const timer = setInterval(poll, 5000);
    window.addEventListener('online', poll);
    document.addEventListener('visibilitychange', poll);
    return () => {
      ++serial.current;
      clearInterval(timer);
      window.removeEventListener('online', poll);
      document.removeEventListener('visibilitychange', poll);
    };
  }, [space, paused]);
  return { view, warning, sync };
}

export function useLease(space: string, entry: RecordItem | undefined) {
  const [ticket, set] = useState<string>(),
    [problem, warn] = useState(''),
    [waiting, wait] = useState(false);
  const serial = useRef(0),
    activity = useRef(Date.now());
  const id = entry?.id;
  const release = (t: string) => {
    if (entry) void editLease(space, entry, 'release', t).catch(() => {});
  };
  async function acquire() {
    if (!entry || !id || waiting) return;
    const seq = ++serial.current;
    wait(true);
    try {
      const value = await editLease(space, entry, 'acquire', ticket);
      if (seq !== serial.current) {
        release(value);
        return;
      }
      activity.current = Date.now();
      set(value);
      warn('');
    } catch (e) {
      if (seq === serial.current) warn(errorMessage(e));
    } finally {
      if (seq === serial.current) wait(false);
    }
  }
  useEffect(() => {
    set(undefined);
    wait(false);
    warn('');
    return () => {
      ++serial.current;
    };
  }, [space, id]);
  useEffect(() => {
    if (!ticket || !entry || !id) return;
    let alive = true;
    const active = () => {
      activity.current = Date.now();
    };
    const renew = async () => {
      if (document.hidden || Date.now() - activity.current > 180000) {
        if (Date.now() - activity.current > 180000) {
          set(undefined);
          warn('Editing paused. Resume to check the saved version.');
        }
        return;
      }
      try {
        await editLease(space, entry, 'renew', ticket);
      } catch (e) {
        if (alive) {
          set(undefined);
          warn(errorMessage(e));
        }
      }
    };
    const timer = setInterval(renew, 30000);
    window.addEventListener('pointerdown', active);
    window.addEventListener('keydown', active);
    document.addEventListener('visibilitychange', renew);
    return () => {
      alive = false;
      clearInterval(timer);
      release(ticket);
      window.removeEventListener('pointerdown', active);
      window.removeEventListener('keydown', active);
      document.removeEventListener('visibilitychange', renew);
    };
  }, [ticket, space, id]);
  return {
    ticket,
    problem,
    waiting,
    acquire,
    lose: () => {
      set(undefined);
      warn('Resume editing to check your access and version.');
    },
  };
}
