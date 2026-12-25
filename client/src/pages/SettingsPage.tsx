import { ArrowLeft, Palette, User, Shield } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { ThemeSelector } from '../components/ThemeSelector';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export function SettingsPage() {
  const { user } = useAuth();
  const { theme, resolvedTheme } = useTheme();
  const navigate = useNavigate();

  return (
    <div className="theme-transition min-h-screen bg-page text-ink">
      <Navbar />

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="theme-transition rounded-xl border border-line bg-surface p-2 text-ink-muted hover:border-line-strong hover:text-ink"
            title="Go back"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-extrabold text-ink">Application Settings</h1>
            <p className="text-sm text-ink-muted">
              Manage your appearance preferences and account details.
            </p>
          </div>
        </div>

        {/* Appearance & Theme */}
        <section className="card-shadow theme-transition mt-8 rounded-3xl border border-line bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-ink">Appearance &amp; Theme</h2>
                <p className="text-xs text-ink-muted">
                  Choose Light Mode, Dark Mode, or sync automatically with your system.
                </p>
              </div>
            </div>
            <span className="rounded-full border border-line bg-surface-alt px-3 py-1 text-xs font-semibold text-ink-muted">
              Preference: <span className="text-ink capitalize">{theme}</span> (
              {resolvedTheme === 'dark' ? 'Dark' : 'Light'} active)
            </span>
          </div>

          <div className="mt-5">
            <ThemeSelector variant="cards" />
          </div>
        </section>

        {/* User Profile Info */}
        <section className="card-shadow theme-transition mt-6 rounded-3xl border border-line bg-surface p-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft text-accent-ink">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">User Profile</h2>
              <p className="text-xs text-ink-muted">Your current session identity on QuizFun.</p>
            </div>
          </div>

          {user ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-line bg-surface-alt p-4">
                <div className="text-xs font-semibold text-ink-subtle uppercase">Display Name</div>
                <div className="mt-1 font-bold text-ink">{user.displayName}</div>
              </div>
              <div className="rounded-2xl border border-line bg-surface-alt p-4">
                <div className="text-xs font-semibold text-ink-subtle uppercase">Email</div>
                <div className="mt-1 truncate font-semibold text-ink">{user.email}</div>
              </div>
              <div className="rounded-2xl border border-line bg-surface-alt p-4">
                <div className="text-xs font-semibold text-ink-subtle uppercase">Role</div>
                <div className="mt-1 inline-flex items-center gap-1.5 font-bold text-accent-ink">
                  <Shield className="h-3.5 w-3.5" />
                  {user.role}
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-surface-alt p-4">
              <p className="text-sm text-ink-muted">
                You are not signed in as a Host. Your theme preference is still saved locally on
                this device.
              </p>
              <button
                type="button"
                onClick={() => navigate('/auth')}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-bold text-white transition hover:bg-accent-hover"
              >
                Host Login
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
