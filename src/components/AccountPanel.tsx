import { useEffect, useState, useRef, lazy, Suspense } from 'react';
import './account.css';
import {
  type Account,
  emailLoginReady,
  signInPassword,
  registerAccount,
  sendRecoveryCode,
  resendConfirmationCode,
  verifyCode,
  setAccountPassword,
} from '../lib/accounts';
import { errorMessage } from '../lib/errors';
import GuideLink from './GuideLink';
const PersonalProfile = lazy(() => import('./PersonalProfile'));
type Mode = 'signin' | 'signup' | 'recovery';
export default function AccountPanel({
  account,
  onChange,
  onClose,
  settings = false,
}: {
  settings?: boolean;
  account: Account | null;
  onChange: (account: Account) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<Mode>('signin'),
    [email, setEmail] = useState(''),
    [identifier, setIdentifier] = useState(''),
    [loginName, setLoginName] = useState(account?.loginName ?? ''),
    [password, setPassword] = useState(''),
    [repeat, setRepeat] = useState(''),
    [code, setCode] = useState(''),
    [pending, setPending] = useState<{ email: string; type: 'email' | 'recovery' } | null>(null),
    [reset, setReset] = useState(false),
    [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [name, setName] = useState('');
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false);
  useEffect(() => {
    if (account) return;
    let active = true;
    void emailLoginReady()
      .then((value) => {
        if (active) setReady(value);
      })
      .catch((e) => {
        if (active) setError(errorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [account?.id]);
  useEffect(() => {
    if (account?.loginName) setLoginName(account.loginName);
  }, [account?.id, account?.loginName]);
  const settingPassword = !!account && (reset || !account.loginName || !account.hasPassword);
  const showProfile = !!account && !settingPassword && !settings;
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    return () => el.close();
  }, [showProfile]);
  useEffect(() => {
    dialog.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();
  }, [mode, pending, settingPassword]);
  if (account && showProfile)
    return (
      <Suspense
        fallback={
          <div className="modal-backdrop" role="status">
            Opening profile…
          </div>
        }
      >
        <PersonalProfile key={account.id} account={account} onChange={onChange} onClose={onClose} />
      </Suspense>
    );

  function switchMode(next: Mode) {
    setMode(next);
    setPending(null);
    setCode('');
    setPassword('');
    setRepeat('');
    setError('');
  }
  function matchedPassword() {
    if (password !== repeat) throw Error('The passwords do not match');
  }
  function accept(next: Account | null, closeWhenReady = false) {
    if (!next) throw Error('Could not read your account. Please sign in again.');
    onChange(next);
    if (closeWhenReady && next.loginName && next.hasPassword && next.profile?.onboarding_complete !== false)
      onClose();
  }
  async function act(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const credentials = (
    <>
      <label>
        Login name
        <input
          required
          autoComplete="username"
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9_]{3,24}"
          value={loginName}
          disabled={busy || !!account?.loginName}
          onChange={(e) => setLoginName(e.target.value)}
        />
      </label>
      {!account?.loginName && (
        <p className="muted">Use 3–24 letters, numbers or underscores. Your login name is private.</p>
      )}
      <label>
        {account ? 'New password' : 'Password'}
        <input
          required
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          value={password}
          disabled={busy}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <label>
        Confirm password
        <input
          required
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          value={repeat}
          disabled={busy}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </label>
      <p className="muted">Use at least 10 characters.</p>
    </>
  );
  return (
    <dialog
      ref={dialog}
      className="account-panel"
      aria-label={account ? 'Account settings' : 'Account access'}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      onClick={(e) => {
        if (e.target !== dialog.current || busy) return;
        const r = dialog.current.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
      }}
    >
      <div className="section-heading">
        <h2>
          {account
            ? 'Account settings'
            : pending
              ? 'Verify your email'
              : mode === 'signup'
                ? 'Create account'
                : mode === 'recovery'
                  ? 'Recover your account'
                  : 'Sign in'}
        </h2>
        <button aria-label="Close account" disabled={busy} onClick={onClose}>
          ×
        </button>
      </div>
      {settingPassword ? (
        <>
          <h3>
            {account!.hasPassword && account!.loginName
              ? 'Change password'
              : 'Finish setting up your account'}
          </h3>
          <p className="muted">{account!.email}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                matchedPassword();
                accept(await setAccountPassword(loginName, password), true);
                setPassword('');
                setRepeat('');
                setReset(false);
              });
            }}
          >
            {credentials}
            <button className="primary" disabled={busy}>
              Save login and password
            </button>
          </form>
          {account!.hasPassword && account!.loginName && (
            <button
              disabled={busy}
              onClick={() => {
                setReset(false);
                setPassword('');
                setRepeat('');
                setError('');
              }}
            >
              Cancel password change
            </button>
          )}
        </>
      ) : account ? (
        <>
          <div className="account-details">
            <p>
              <span>Login name</span>
              <b>{account.loginName}</b>
            </p>
            <p>
              <span>Email</span>
              <span>{account.email}</span>
            </p>
            <button
              disabled={busy}
              onClick={() => {
                setReset(true);
                setPassword('');
                setRepeat('');
                setError('');
              }}
            >
              Change password
            </button>
          </div>
        </>
      ) : pending ? (
        <>
          <p className="muted">
            {pending.type === 'recovery'
              ? 'If this email has an account, a recovery code has been sent.'
              : 'Enter the code sent to your email to confirm your account.'}{' '}
            Codes expire in 10 minutes.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                const recovering = pending.type === 'recovery';
                const next = await verifyCode(pending.email, code, pending.type);
                if (recovering) setReset(true);
                accept(next, !recovering);
                setCode('');
                setPending(null);
              });
            }}
          >
            <label>
              Confirmation code
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6,10}"
                maxLength={10}
                value={code}
                disabled={busy}
                onChange={(e) => setCode(e.target.value)}
              />
            </label>
            <button className="primary" disabled={busy}>
              Verify code
            </button>
          </form>
          <button
            disabled={busy}
            onClick={() =>
              void act(async () => {
                if (pending.type === 'recovery') await sendRecoveryCode(pending.email);
                else await resendConfirmationCode(pending.email);
                setCode('');
              })
            }
          >
            Resend code
          </button>
          <button disabled={busy} onClick={() => switchMode(mode)}>
            Back
          </button>
        </>
      ) : (
        <>
          {!ready && (
            <p role="status" className="account-status">
              Account email is being configured. You can continue as a guest.
            </p>
          )}
          {mode === 'signin' ? (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => {
                    accept(await signInPassword(identifier, password), true);
                    setPassword('');
                  });
                }}
              >
                <label>
                  Login name or email
                  <input
                    required
                    autoComplete="username"
                    maxLength={320}
                    value={identifier}
                    disabled={busy}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />
                </label>
                <label>
                  Password
                  <input
                    required
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    value={password}
                    disabled={busy}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
                <button className="primary" disabled={busy}>
                  Sign in
                </button>
              </form>
              <button
                className="create-account-secondary"
                disabled={busy}
                onClick={() => switchMode('signup')}
              >
                Create account
              </button>
              <button className="account-link" disabled={busy} onClick={() => switchMode('recovery')}>
                Forgot password?
              </button>
              <button className="account-link" disabled={busy} onClick={() => switchMode('recovery')}>
                Existing email-code account? Set your first password
              </button>
              <p className="muted">
                Save your champion pools and manage your player library. You can also play as a guest.
              </p>
            </>
          ) : mode === 'signup' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act(async () => {
                  matchedPassword();
                  const next = await registerAccount(email, loginName, password, name);
                  setPassword('');
                  setRepeat('');
                  if (next) accept(next, true);
                  else setPending({ email: email.trim(), type: 'email' });
                });
              }}
            >
              <label>
                Email address
                <input
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  disabled={busy}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {credentials}
              <label>
                Room display name
                <input
                  required
                  maxLength={32}
                  autoComplete="nickname"
                  value={name}
                  disabled={busy}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy || !ready}>
                Create account
              </button>
            </form>
          ) : (
            <>
              <p className="muted">
                Use the email linked to your account to reset your password or set your first one. Your
                profile and champion lists stay.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => {
                    await sendRecoveryCode(email);
                    setPending({ email: email.trim(), type: 'recovery' });
                  });
                }}
              >
                <label>
                  Email address
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    disabled={busy}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <button className="primary" disabled={busy || !ready}>
                  Send recovery code
                </button>
              </form>
              <button disabled={busy} onClick={() => switchMode('signin')}>
                Back to sign in
              </button>
            </>
          )}
          {mode === 'signup' && (
            <button className="account-link" disabled={busy} onClick={() => switchMode('signin')}>
              Back to sign in
            </button>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
      <div className="account-guide">
        <GuideLink />
      </div>
    </dialog>
  );
}
