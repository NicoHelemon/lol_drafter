import { useEffect, useState } from 'react';
import type { CollectiveSwap } from '../domain/swapActions';
import type { State } from '../domain/types';
import { roleName } from '../domain/roles';
import { Modal } from './Modal';
import { names } from './Champions';
import { SwapSummary } from './SwapSummary';

export default function CollectiveSwapPrompt({
  request,
  state,
  uid,
  busy,
  verified,
  respond,
}: {
  verified?: boolean;
  request: CollectiveSwap;
  state: State;
  uid: string;
  busy: boolean;
  respond: (accept: boolean) => void;
}) {
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);
  const author = state.players.find((p) => p.id === request.author)!;
  const me = state.players.find((p) => p.id === uid);
  const mine = request.moves.find((m) => m.current.role === me?.role);
  const waiting = request.accepted.includes(uid) || uid === request.author;
  const seconds = Math.max(0, Math.ceil((Date.parse(request.expires_at) - now) / 1000));
  return (
    <Modal
      label="Champion swap request"
      style="swap-confirm"
      close={() => {
        if (!busy) respond(false);
      }}
    >
      <h2>
        Champion swap request{' '}
        <small aria-live="polite">
          {request.accepted.length} / {request.required.length} accepted
        </small>
      </h2>
      <p>
        <b>
          {uid === author.id ? 'You' : author.name}
          {author.role && ' (' + roleName(author.role) + ')'}
        </b>{' '}
        {uid === author.id ? 'proposed' : 'proposes'} a swap.{' '}
        {mine && (
          <>
            You would play <b>{names[mine.proposed.championId]}</b> instead of{' '}
            {names[mine.current.championId]}. Your role stays the same.
          </>
        )}
      </p>
      {verified ? (
        <SwapSummary row={request} mine={me?.role} />
      ) : (
        <p role="status">
          {verified === false ? 'Cannot verify this swap against your draft.' : 'Checking this swap…'}
        </p>
      )}
      {!request.projected && <small>Revealed picks only</small>}
      <div className="swap-progress">
        {request.required.map((id) => (
          <span key={id} className={request.accepted.includes(id) ? 'accepted' : ''}>
            {request.accepted.includes(id) ? '✓' : '○'}{' '}
            {id === uid ? 'You' : state.players.find((p) => p.id === id)?.name}
          </span>
        ))}
      </div>
      <footer>
        <small>
          {waiting ? 'Waiting for approval' : 'Time left'} ({seconds}s)
        </small>
        {uid === request.author ? (
          <button disabled={busy} onClick={() => respond(false)}>
            Cancel
          </button>
        ) : (
          <>
            <button data-initial disabled={busy} onClick={() => respond(false)}>
              Decline
            </button>
            {!waiting && (
              <button className="primary" disabled={busy || !verified} onClick={() => respond(true)}>
                Accept
              </button>
            )}
          </>
        )}
      </footer>
    </Modal>
  );
}
