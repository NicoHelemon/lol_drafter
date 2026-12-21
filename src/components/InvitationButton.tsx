import { Modal } from './Modal';
import { useEffect, useRef, useState } from 'react';
import type { Room } from '../domain/types';
import { recoverInvitation, savedInvitation, rememberInvitation, invitationUrl } from '../lib/invitations';
import { errorMessage } from '../lib/errors';
import { Icon } from './Visual';

export default function InvitationButton({
  room,
  uid,
  token,
  onToken,
}: {
  room: Room;
  uid: string;
  token: string;
  onToken: (token: string) => void;
}) {
  const [working, setWorking] = useState(false),
    [manual, setManual] = useState(''),
    [error, setError] = useState(''),
    [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (manual) {
      input.current?.focus();
      input.current?.select();
      return () => button.current?.focus();
    }
  }, [manual]);
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 2500);
      return () => clearTimeout(timer);
    }
  }, [copied]);
  async function copy() {
    if (working) return;
    setWorking(true);
    setError('');
    setCopied(false);
    try {
      const current = token || savedInvitation(uid, room.slug) || (await recoverInvitation(room));
      rememberInvitation(uid, room.slug, current);
      onToken(current);
      const url = invitationUrl(room.slug, current);
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      } catch {
        setManual(url);
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setWorking(false);
    }
  }
  return (
    <>
      <button
        className="copy-room"
        ref={button}
        disabled={working}
        data-hint="Copy a private link so others can join this room"
        onClick={() => void copy()}
      >
        <Icon name="copy" />
        <span className="compact-label">{working ? 'Preparing invitation…' : 'Copy invitation'}</span>
      </button>
      {copied && (
        <span className="invitation-status" role="status">
          Invitation copied
        </span>
      )}
      {error && (
        <span className="invitation-error" role="alert">
          {error}
        </span>
      )}
      {manual && (
        <Modal
          style="modal invitation-dialog"
          label="Copy invitation link"
          outside
          close={() => setManual('')}
        >
          <div className="section-heading">
            <h2>Invitation link</h2>
            <button aria-label="Close invitation link" onClick={() => setManual('')}>
              ×
            </button>
          </div>
          <p>
            Your browser blocked automatic copying. Copy the selected link with Ctrl + C, or copy it from this
            field.
          </p>
          <label>
            Invitation link
            <input data-initial ref={input} readOnly value={manual} onFocus={(e) => e.target.select()} />
          </label>
        </Modal>
      )}
    </>
  );
}
