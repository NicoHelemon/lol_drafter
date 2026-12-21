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
import { AccountHeader, AccountField, AccessSwitch, Glyph } from './AccountUI';
const PersonalProfile = lazy(() => import('./PersonalProfile'));
type Mode = 'signin' | 'signup' | 'recovery';
export default function AccountPanel({
  account,
  onChange,
  onClose,
  settings = false,
  library = false,
}: {
  settings?: boolean;
  library?: boolean;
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
    [ready, setReady] = useState<boolean>(),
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
    if (dialog.current?.querySelector('[role=tab]:focus')) {
      dialog.current.querySelector<HTMLButtonElement>('[aria-selected=true]')?.focus();
      return;
    }
    dialog.current?.querySelector<HTMLInputElement>('input:not(:disabled)')?.focus();
  }, [mode, pending, settingPassword]);
  useEffect(() => {
    if (error) dialog.current?.querySelector('[role=alert]')?.scrollIntoView({ block: 'nearest' });
  }, [error]);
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
  function heading() {
    if (settingPassword)
      return {
        title:
          account?.hasPassword && account.loginName ? 'Change password' : 'Finish setting up your account',
        subtitle: account?.email,
        icon: 'key' as const,
      };
    if (account) return { title: 'Account settings', icon: 'settings' as const };
    if (pending) return { title: 'Verify your email', icon: 'mail' as const };
    switch (mode) {
      case 'signup':
        return {
          title: 'Create your account',
          subtitle: 'Save your champion pools and build your player library.',
        };
      case 'recovery':
        return {
          title: 'Recover your account',
          subtitle: 'Reset your password or set your first one using your account email.',
          icon: 'lock' as const,
        };
      case 'signin':
        return {
          title: 'Welcome back',
          subtitle: location.pathname.startsWith('/library') && location.hash.startsWith('#join=')
            ? 'Sign in or create an account to review your shared library invitation.'
            : library
              ? 'Sign in or create an account to access your personal and shared libraries.'
              : 'Sign in to access your saved pools and teams.',
        };
    }
  }
  const credentials = (
    <>
      <AccountField
        caption="Login name"
        icon="person"
        required
        autoComplete="username"
        minLength={3}
        maxLength={24}
        pattern="[A-Za-z0-9_]{3,24}"
        value={loginName}
        disabled={busy || !!account?.loginName}
        onChange={(e) => setLoginName(e.target.value)}
      />
      {!account?.loginName && (
        <p className="muted">Private login. Use 3–24 letters, numbers or underscores.</p>
      )}
      <div className="access-pair">
        <AccountField
          caption={account ? 'New password' : 'Password'}
          icon="lock"
          required
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          value={password}
          disabled={busy}
          onChange={(e) => setPassword(e.target.value)}
        />
        <AccountField
          caption="Confirm password"
          icon="lock"
          required
          type="password"
          autoComplete="new-password"
          minLength={10}
          maxLength={128}
          value={repeat}
          disabled={busy}
          onChange={(e) => setRepeat(e.target.value)}
        />
      </div>
      <p className="muted">Use at least 10 characters.</p>
    </>
  );
  return (
    <dialog
      ref={dialog}
      className="account-panel"
      aria-busy={busy}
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
      <AccountHeader {...heading()} busy={busy} onClose={onClose} />
      {settingPassword ? (
        <>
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
              {account?.loginName ? 'Save password' : 'Save login and password'}
              <Glyph name="arrow" />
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
          <section className="access-section">
            <h3>Identity</h3>
            <dl>
              <div>
                <dt>
                  <Glyph name="person" />
                  Login name
                </dt>
                <dd>{account.loginName}</dd>
              </div>
              <div>
                <dt>
                  <Glyph name="mail" />
                  Email
                </dt>
                <dd>{account.email}</dd>
              </div>
            </dl>
          </section>
          <section className="access-section">
            <h3>Security</h3>
            <button
              className="access-security"
              disabled={busy}
              onClick={() => {
                setReset(true);
                setPassword('');
                setRepeat('');
                setError('');
              }}
            >
              <Glyph name="shield" />
              Change password
              <Glyph name="arrow" />
            </button>
          </section>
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
            <AccountField
              caption="Confirmation code"
              icon="shield"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6,10}"
              maxLength={10}
              value={code}
              disabled={busy}
              onChange={(e) => setCode(e.target.value)}
            />
            <button className="primary" disabled={busy}>
              Verify code
              <Glyph name="arrow" />
            </button>
          </form>
          <div className="access-links">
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
          </div>
        </>
      ) : (
        <>
          {mode !== 'recovery' && <AccessSwitch mode={mode} busy={busy} select={switchMode} />}
          <div
            className="access-body"
            {...(mode !== 'recovery'
              ? { role: 'tabpanel', id: 'access-fields', 'aria-labelledby': 'tab-' + mode }
              : {})}
          >
            {ready === false && (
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
                  <AccountField
                    caption="Login name or email"
                    icon="person"
                    required
                    autoComplete="username"
                    maxLength={320}
                    value={identifier}
                    disabled={busy}
                    onChange={(e) => setIdentifier(e.target.value)}
                  />
                  <AccountField
                    caption="Password"
                    icon="lock"
                    action={
                      <button
                        className="access-text"
                        type="button"
                        disabled={busy}
                        onClick={() => switchMode('recovery')}
                      >
                        Forgot password?
                      </button>
                    }
                    required
                    type="password"
                    autoComplete="current-password"
                    maxLength={128}
                    value={password}
                    disabled={busy}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button className="primary" disabled={busy}>
                    Sign in
                    <Glyph name="arrow" />
                  </button>
                </form>
                <button
                  className="access-text legacy-login"
                  disabled={busy}
                  onClick={() => switchMode('recovery')}
                >
                  Used email codes? Set your first password
                </button>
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
                <AccountField
                  caption="Email address"
                  icon="mail"
                  required
                  type="email"
                  autoComplete="email"
                  value={email}
                  disabled={busy}
                  onChange={(e) => setEmail(e.target.value)}
                />
                {credentials}
                <AccountField
                  caption="Room display name"
                  icon="person"
                  required
                  maxLength={32}
                  autoComplete="nickname"
                  value={name}
                  disabled={busy}
                  onChange={(e) => setName(e.target.value)}
                />
                <button className="primary" disabled={busy || !ready}>
                  Create account
                  <Glyph name="arrow" />
                </button>
              </form>
            ) : (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act(async () => {
                      await sendRecoveryCode(email);
                      setPending({ email: email.trim(), type: 'recovery' });
                    });
                  }}
                >
                  <AccountField
                    caption="Email address"
                    icon="mail"
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    disabled={busy}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                  <button className="primary" disabled={busy || !ready}>
                    Send recovery code
                    <Glyph name="arrow" />
                  </button>
                </form>
                <button disabled={busy} onClick={() => switchMode('signin')}>
                  Back to sign in
                </button>
              </>
            )}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="account-error">
          {error}
        </p>
      )}
      {!account && !pending && mode === 'signin' && (
        <div className="access-foot">
          <button
            disabled={busy}
            onClick={() => {
              if (location.pathname.startsWith('/library')) location.assign('/');
              else onClose();
            }}
          >
            Continue as a guest <Glyph name="arrow" />
          </button>
        </div>
      )}
    </dialog>
  );
}
