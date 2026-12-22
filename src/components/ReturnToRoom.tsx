import { useEffect, useState } from 'react';
import { supabase } from '../lib/client';
import { currentRoomKey, forgetCurrentRoom, readShortcut, type RoomShortcut } from '../lib/currentRoom';
import './returnToRoom.css';

function useRoomShortcut() {
  const [room, setRoom] = useState<RoomShortcut | null>(null);
  useEffect(() => {
    let revision = 0;
    let user: string | undefined;
    async function refresh() {
      // Analysis can mount before the anonymous session has been restored.
      if (supabase && !user) return;
      const request = ++revision;
      const slug = localStorage.getItem(currentRoomKey);
      if (!slug) return setRoom(null);
      try {
        const next = await readShortcut(slug);
        if (request !== revision || localStorage.getItem(currentRoomKey) !== slug) return;
        if (!next) forgetCurrentRoom(slug);
        setRoom(next);
      } catch {
        // A transport failure does not prove that membership expired. Retry on focus.
      }
    }
    function resume() {
      if (!document.hidden) void refresh();
    }
    function storage(e: StorageEvent) {
      if (e.key === null || e.key === currentRoomKey || e.key === 'draftroom-demo') {
        if (e.key !== 'draftroom-demo') setRoom(null);
        void refresh();
      }
    }
    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (event !== 'INITIAL_SESSION' && session?.user.id === user) return;
      user = session?.user.id;
      ++revision;
      setRoom(null);
      // Run session reads outside the auth callback's lock.
      if (user) queueMicrotask(resume);
    }).data.subscription;
    if (!supabase) resume();
    const timer = window.setInterval(resume, 30000);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
    return () => {
      ++revision;
      user = undefined;
      subscription?.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('pageshow', resume);
      window.removeEventListener('focus', resume);
    };
  }, []);
  return room;
}

export default function ReturnToRoom({ beforeReturn }: { beforeReturn?: () => Promise<boolean> }) {
  const room = useRoomShortcut();
  if (!room) return null;
  const live = room.phase === 'live';
  const href = '/rooms/' + encodeURIComponent(room.slug) + (live ? '/draft' : '/setup');
  const description = room.name + (live ? ' — Draft in progress' : ' — Lobby');
  return (
    <a
      className="return-to-room"
      href={href}
      aria-label="Return to room"
      aria-description={description}
      data-hint={description}
      onClick={async (event) => {
        if (!beforeReturn || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        if (await beforeReturn()) location.assign(href);
      }}
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M13 4h7v16h-7M3 12h12m-5-5 5 5-5 5" />
      </svg>
      <span>Return to room</span>
    </a>
  );
}
