import { useConfirmation } from './Modal';
import GuideLink from './GuideLink';
import { Brand, Icon } from './Visual';
import { MyShares } from './library/Links';
import { useEffect, useRef, useState } from 'react';
import { type Account, readProfile, emptyPools, saveProfile, supportsPreferences } from '../lib/accounts';
import { errorMessage } from '../lib/errors';
import { GameProfileEditor, type GameFields } from './library/Editors';
import './library/library.css';

type Props = { account: Account; onChange: (account: Account) => void; onClose: () => void };
function fields(p: Account['profile']): GameFields {
  return {
    name: p?.display_name ?? '',
    main_role: p?.main_role ?? null,
    rank: p?.rank ?? null,
    role_pools: { ...emptyPools(), ...p?.role_pools },
  };
}
export default function PersonalProfile({ account, onChange, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [base, setBase] = useState(account.profile),
    [draft, change] = useState(() => fields(base));
  const [canSave, setCanSave] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [revision, reload] = useState(0);
  const original = fields(base),
    dirty = JSON.stringify(original) !== JSON.stringify(draft);
  const onboarding = base?.onboarding_complete === false;
  const lock = useRef(false),
    closing = useRef(false);
  const compatible = supportsPreferences(base);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setCanSave(false);
    void readProfile()
      .then((profile) => {
        if (!active) return;
        if (profile?.user_id !== account.id && (profile || account.profile))
          throw Error('Your session changed. Please sign in again.');
        setCanSave(true);
        setBase(profile);
        change(fields(profile));
        setError('');
        onChange({ ...account, profile });
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [account.id, revision]);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    if (!history.state?.personalEditor) history.pushState({ ...history.state, personalEditor: true }, '');
    return () => el.close();
  }, []);
  const [ask, confirmation] = useConfirmation(
    JSON.stringify([account.id, base?.version, revision, draft, busy, loading]),
  );
  async function allow() {
    return (
      !busy &&
      !lock.current &&
      (!dirty ||
        (await ask({
          title: 'Discard profile changes?',
          message: 'Your unsaved changes to this profile will be lost.',
          action: 'Discard changes',
          danger: true,
        })))
    );
  }
  function finish() {
    closing.current = true;
    if (history.state?.personalEditor) history.back();
    else onClose();
  }
  useEffect(() => {
    function back() {
      if (closing.current || (!dirty && !lock.current && !busy && !confirmation)) onClose();
      else {
        history.pushState({ ...history.state, personalEditor: true }, '');
        if (!confirmation) void cancel();
      }
    }
    function warn(e: BeforeUnloadEvent) {
      if (!closing.current && (dirty || lock.current)) {
        e.preventDefault();
        e.returnValue = '';
      }
    }
    window.addEventListener('popstate', back);
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('popstate', back);
      window.removeEventListener('beforeunload', warn);
    };
  });
  async function save(later = false) {
    if (lock.current || !canSave || loading || !draft.name.trim()) return;
    if (
      later &&
      JSON.stringify({ ...draft, name: original.name }) !== JSON.stringify(original) &&
      !(await ask({
        title: 'Set up later?',
        message: 'Keep your display name and discard unsaved changes to your roles, rank and pools.',
        action: 'Set up later',
      }))
    )
      return;
    const value = later ? original : draft;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const { main_role, rank } = value;
      const profile = await saveProfile(
        draft.name,
        value.role_pools,
        base?.version ?? 0,
        compatible || main_role || rank ? { main_role, rank } : undefined,
      );
      onChange({ ...account, profile });
      finish();
    } catch (e) {
      setError(errorMessage(e));
      lock.current = false;
      setBusy(false);
    }
  }
  async function cancel() {
    if (await allow()) finish();
  }
  return (
    <dialog
      className="lib-dialog expanded personal"
      ref={dialog}
      aria-label="My profile"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      {confirmation}
      <div className="lib-page">
        <div className="lib-head">
          <span className="brand">
            <Brand />
          </span>
          <h1>{onboarding ? 'Set up your player profile' : 'My profile'}</h1>
          {!onboarding && <MyShares />}
          <GuideLink article="profile" />
          <button disabled={busy} aria-label="Close account" onClick={cancel}>
            <Icon name="close" />
          </button>
        </div>
        <div className="lib-nav">
          <span className="profile-summary">
            {onboarding
              ? 'Prepare your champion pools once and reuse them in rooms.'
              : 'Your pools load when you take a role. Room edits stay there until you choose Save pool.'}
          </span>
          <div className="lib-actions">
            {onboarding ? (
              <button
                disabled={busy || !canSave || loading || !draft.name.trim()}
                onClick={() => void save(true)}
              >
                Set up later
              </button>
            ) : (
              <button disabled={busy} onClick={cancel}>
                Cancel
              </button>
            )}
            <button
              className="primary"
              disabled={busy || !canSave || loading || !draft.name.trim()}
              onClick={() => void save()}
            >
              {busy ? 'Saving…' : 'Save profile'}
            </button>
          </div>
        </div>
        {error && (
          <div className="lib-alert" role="alert">
            {error}
            <button
              onClick={async () => {
                if (await allow()) reload((n) => n + 1);
              }}
            >
              Reload profile
            </button>
          </div>
        )}
        {loading ? (
          <p className="lib-note" role="status">
            Loading profile…
          </p>
        ) : (
          <fieldset disabled={busy} className="library-editor">
            {base && !compatible && (
              <p className="profile-compat">
                Only your display name and pools can be saved until the database update. Leave main role and
                rank unset to save.
              </p>
            )}
            <GameProfileEditor personal player={draft} change={change} busy={busy} />
          </fieldset>
        )}
      </div>
    </dialog>
  );
}
