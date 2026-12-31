import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Palette,
  Shield,
  User,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { APP_FULL_TITLE, evaluatePasswordStrength } from '@quiz-platform/shared';
import { Navbar } from '../components/Navbar';
import { ThemeSelector } from '../components/ThemeSelector';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function SettingsPage() {
  const { user, changePassword, logoutAllDevices } = useAuth();
  const { theme, resolvedTheme } = useTheme();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [securityMsg, setSecurityMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const strength = useMemo(
    () => evaluatePasswordStrength(newPassword, user?.email ?? ''),
    [newPassword, user?.email]
  );

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setSecurityMsg(null);
    if (!strength.isValid) {
      setSecurityMsg({ type: 'err', text: 'New password does not meet all security requirements.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setSecurityMsg({ type: 'err', text: 'New passwords do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setSecurityMsg({
        type: 'ok',
        text: 'Password updated. All other active sessions have been signed out.',
      });
    } catch (err) {
      setSecurityMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to update password',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogoutAll = async () => {
    if (!window.confirm('Sign out of all devices including this browser?')) return;
    setRevoking(true);
    try {
      await logoutAllDevices();
      navigate('/auth');
    } catch (err) {
      setSecurityMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to revoke sessions',
      });
      setRevoking(false);
    }
  };

  return (
    <div className="theme-transition min-h-dvh bg-page text-ink">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="theme-transition flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-2xl">
              Settings &amp; Security
            </h1>
            <p className="text-xs text-ink-muted sm:text-sm">
              Appearance preferences, profile details, and account security for {APP_FULL_TITLE}.
            </p>
          </div>
        </div>

        {/* Appearance & Theme */}
        <section className="card-shadow theme-transition mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                <Palette className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">Appearance</h2>
                <p className="text-xs text-ink-muted">
                  Choose Light, Dark, or follow your operating system setting.
                </p>
              </div>
            </div>
            <span className="rounded-md border border-line bg-surface-alt px-2.5 py-1 text-xs font-semibold text-ink-muted">
              <span className="text-ink capitalize">{theme}</span> ({resolvedTheme})
            </span>
          </div>

          <div className="mt-5">
            <ThemeSelector variant="cards" />
          </div>
        </section>

        {/* User Profile */}
        <section className="card-shadow theme-transition mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
              <User className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">Account Profile</h2>
              <p className="text-xs text-ink-muted">
                Your authenticated identity on {APP_FULL_TITLE}.
              </p>
            </div>
          </div>

          {user ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-xl border border-line bg-surface-alt p-3.5">
                <div className="text-[11px] font-semibold text-ink-subtle uppercase">
                  Display Name
                </div>
                <div className="mt-1 truncate font-bold text-ink">{user.displayName}</div>
              </div>
              <div className="rounded-xl border border-line bg-surface-alt p-3.5">
                <div className="text-[11px] font-semibold text-ink-subtle uppercase">Email</div>
                <div className="mt-1 truncate text-sm font-semibold text-ink">{user.email}</div>
              </div>
              <div className="rounded-xl border border-line bg-surface-alt p-3.5">
                <div className="text-[11px] font-semibold text-ink-subtle uppercase">Role</div>
                <div className="mt-1 inline-flex items-center gap-1.5 font-bold text-accent-ink">
                  <Shield className="h-3.5 w-3.5" />
                  {user.role}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-line bg-surface-alt p-4">
              <p className="text-sm text-ink-muted">
                You are not signed in as a Host. Theme preferences remain saved on this device.
              </p>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="min-h-[40px] rounded-lg bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
              >
                Host Sign In
              </button>
            </div>
          )}
        </section>

        {/* Account Security Controls (Password Change + Session Revocation) */}
        {user && (
          <section className="card-shadow theme-transition mt-6 rounded-2xl border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                  <KeyRound className="h-4.5 w-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-ink">Account Security</h2>
                  <p className="text-xs text-ink-muted">
                    Update your password or revoke all active sessions across devices.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={revoking}
                onClick={handleLogoutAll}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2 text-xs font-bold text-danger-ink hover:opacity-90 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                {revoking ? 'Revoking...' : 'Sign Out All Devices'}
              </button>
            </div>

            {securityMsg && (
              <div
                className={`mt-4 rounded-lg border px-3.5 py-2.5 text-xs font-semibold sm:text-sm ${
                  securityMsg.type === 'ok'
                    ? 'border-success-border bg-success-bg text-success-ink'
                    : 'border-danger-border bg-danger-bg text-danger-ink'
                }`}
              >
                {securityMsg.text}
              </div>
            )}

            <form onSubmit={handlePasswordChange} className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Current Password
                </label>
                <div className="relative">
                  <input
                    type={showCurrent ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-lg border border-line-strong bg-surface-alt py-2.5 pr-11 pl-3.5 text-sm text-ink focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-muted hover:text-ink"
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="10+ chars, upper, lower, number, symbol"
                    className="w-full rounded-lg border border-line-strong bg-surface-alt py-2.5 pr-11 pl-3.5 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-ink-muted hover:text-ink"
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-muted uppercase">
                  Confirm New Password
                </label>
                <input
                  type={showNew ? 'text' : 'password'}
                  required
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full rounded-lg border border-line-strong bg-surface-alt px-3.5 py-2.5 text-sm text-ink focus:border-accent focus:outline-none"
                />
              </div>

              {newPassword.length > 0 && (
                <div className="sm:col-span-2">
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                    {[
                      { ok: strength.minLength, label: '10+ chars' },
                      { ok: strength.hasUpper, label: 'Uppercase' },
                      { ok: strength.hasLower, label: 'Lowercase' },
                      { ok: strength.hasNumber, label: 'Number' },
                      { ok: strength.hasSymbol, label: 'Symbol' },
                    ].map((req) => (
                      <span
                        key={req.label}
                        className={`inline-flex items-center gap-1 ${
                          req.ok ? 'text-success-ink' : 'text-ink-subtle'
                        }`}
                      >
                        {req.ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3 opacity-60" />}
                        {req.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="min-h-[42px] rounded-lg bg-accent px-5 py-2.5 text-xs font-bold text-white transition hover:bg-accent-hover disabled:opacity-50 sm:text-sm"
                >
                  {savingPassword ? 'Updating Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}
