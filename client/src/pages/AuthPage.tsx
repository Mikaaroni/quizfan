import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Eye, EyeOff, KeyRound, Lock, ShieldCheck, X } from 'lucide-react';
import { APP_FULL_TITLE, evaluatePasswordStrength } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { BrandLogo } from '../components/BrandLogo';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { Squares } from '../components/reactbits/Squares';
import { SplitText } from '../components/reactbits/SplitText';

const STRENGTH_LABELS = ['', 'Weak', 'Fair', 'Good', 'Strong'] as const;

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [website, setWebsite] = useState(''); // Hidden honeypot field
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [inviteRequired, setInviteRequired] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    apiFetch<{ inviteRequired: boolean }>('/api/auth/config')
      .then((res) => setInviteRequired(Boolean(res.inviteRequired)))
      .catch(() => {});
  }, []);

  const strength = useMemo(
    () => evaluatePasswordStrength(password, email),
    [password, email]
  );

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword;

  const handleModeSwitch = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError(null);
    setPassword('');
    setConfirmPassword('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'register') {
      if (!strength.isValid) {
        setError('Please meet all password security requirements before creating an account.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (inviteRequired && !inviteCode.trim()) {
        setError('A valid Host invite code is required to register.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const user =
        mode === 'login'
          ? await login(email.trim(), password)
          : await register({
              email: email.trim(),
              password,
              displayName: displayName.trim(),
              inviteCode: inviteCode.trim() || undefined,
              website,
            });
      navigate(user.role === 'ADMIN' ? '/admin' : '/host');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const strengthBarColor =
    strength.score <= 1
      ? 'bg-danger-solid'
      : strength.score === 2
        ? 'bg-warning-solid'
        : strength.score === 3
          ? 'bg-pop-cobalt'
          : 'bg-success-solid';

  return (
    <div className="theme-transition relative flex min-h-dvh flex-col overflow-hidden bg-page text-ink">
      <Navbar />

      <div className="relative flex flex-1 flex-col justify-center overflow-hidden">
        <Squares
          direction="diagonal"
          speed={0.22}
          squareSize={52}
          borderColor="rgba(120, 113, 108, 0.12)"
          hoverFillColor="rgba(255, 77, 45, 0.14)"
        />

        <main className="relative z-10 mx-auto w-full max-w-md px-4 py-8 sm:py-12">
          <div className="mb-5 flex flex-col items-center text-center">
            <BrandLogo showSubtitle size="md" />
            <h1 className="font-display mt-3 text-xl font-extrabold text-ink sm:text-2xl">
              <SplitText
                key={mode}
                text={mode === 'login' ? 'Welcome back, Host!' : 'Step into the Host Booth'}
              />
            </h1>
          </div>

          <div className="card-pop theme-transition rounded-2xl border-2 border-ink bg-surface p-5 sm:p-7 dark:border-line-strong">
            {/* Segmented Mode Switch */}
            <div className="grid grid-cols-2 rounded-xl border-2 border-line bg-surface-alt p-1">
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className={`min-h-[40px] rounded-lg text-xs font-extrabold transition sm:text-sm ${
                  mode === 'login'
                    ? 'bg-surface text-ink shadow-xs ring-1 ring-line'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('register')}
                className={`min-h-[40px] rounded-lg text-xs font-extrabold transition sm:text-sm ${
                  mode === 'register'
                    ? 'bg-surface text-ink shadow-xs ring-1 ring-line'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {/* Hidden bot honeypot */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="auth-website">Website</label>
                <input
                  id="auth-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-name"
                    className="mb-1.5 block text-xs font-bold text-ink-muted uppercase"
                  >
                    Display Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={50}
                    autoComplete="name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Irfan"
                    className="w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="mb-1.5 block text-xs font-bold text-ink-muted uppercase"
                >
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm font-medium text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="mb-1.5 block text-xs font-bold text-ink-muted uppercase"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Minimum 10 characters' : 'Enter password'}
                    className="w-full rounded-xl border-2 border-line-strong bg-surface-alt py-2.5 pr-11 pl-3.5 text-sm font-medium text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-muted hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>

                {mode === 'register' && (
                  <div className="mt-3 rounded-xl border border-line bg-surface-alt p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-ink-muted">Password Strength</span>
                      <span
                        className={`font-extrabold ${
                          strength.score === 4
                            ? 'text-success-ink'
                            : strength.score === 3
                              ? 'text-pop-cobalt'
                              : strength.score === 2
                                ? 'text-warning-ink'
                                : 'text-danger-ink'
                        }`}
                      >
                        {STRENGTH_LABELS[strength.score] || 'Enter password'}
                      </span>
                    </div>
                    <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1.5 rounded-full transition-colors ${
                            strength.score >= seg ? strengthBarColor : 'bg-line-strong'
                          }`}
                        />
                      ))}
                    </div>
                    <ul className="mt-2.5 grid grid-cols-1 gap-1 text-[11px] sm:grid-cols-2">
                      {[
                        { ok: strength.minLength, label: '10+ characters' },
                        { ok: strength.hasUpper, label: 'Uppercase (A-Z)' },
                        { ok: strength.hasLower, label: 'Lowercase (a-z)' },
                        { ok: strength.hasNumber, label: 'Number (0-9)' },
                        { ok: strength.hasSymbol, label: 'Special symbol (!@#$)' },
                        {
                          ok: strength.notContainsEmail && strength.notCommon,
                          label: 'Unique & non-common',
                        },
                      ].map((req) => (
                        <li
                          key={req.label}
                          className={`flex items-center gap-1.5 font-medium ${
                            req.ok ? 'text-success-ink' : 'text-ink-subtle'
                          }`}
                        >
                          {req.ok ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : (
                            <X className="h-3.5 w-3.5 shrink-0 opacity-60" />
                          )}
                          <span>{req.label}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {mode === 'register' && (
                <div>
                  <label
                    htmlFor="auth-confirm"
                    className="mb-1.5 block text-xs font-bold text-ink-muted uppercase"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full rounded-xl border-2 border-line-strong bg-surface-alt py-2.5 pr-11 pl-3.5 text-sm font-medium text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={
                        showConfirm ? 'Hide confirmation password' : 'Show confirmation password'
                      }
                      className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-muted hover:text-ink"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {confirmPassword.length > 0 && (
                    <p
                      className={`mt-1 text-xs font-semibold ${
                        passwordsMatch ? 'text-success-ink' : 'text-danger-ink'
                      }`}
                    >
                      {passwordsMatch ? 'Passwords match' : 'Passwords do not match'}
                    </p>
                  )}
                </div>
              )}

              {mode === 'register' && inviteRequired && (
                <div>
                  <label
                    htmlFor="auth-invite"
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink-muted uppercase"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-accent-ink" />
                    Host Invite Code
                  </label>
                  <input
                    id="auth-invite"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value)}
                    placeholder="Enter invite code from administrator"
                    className="font-mono-pin w-full rounded-xl border-2 border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm text-ink placeholder:font-sans placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-danger-border bg-danger-bg px-3.5 py-2.5 text-xs font-bold text-danger-ink sm:text-sm"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="btn-arcade flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-black/15 bg-accent py-3 text-sm font-extrabold text-white hover:bg-accent-hover disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                {submitting
                  ? 'Verifying...'
                  : mode === 'login'
                    ? 'Sign In to Host Studio'
                    : 'Create Secure Host Account'}
              </button>
            </form>

            <div className="mt-5 flex items-start gap-2 border-t border-line pt-4 text-[11px] leading-relaxed text-ink-subtle">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-pop-teal" />
              <span>
                Secured with bcrypt-12 hashing, 5-attempt lockout, and server-verified session
                tokens on {APP_FULL_TITLE}.
              </span>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
