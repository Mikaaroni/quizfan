import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Shield,
  Sparkles,
  LayoutDashboard,
  Gamepad2,
  Settings,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ThemeSelector } from './ThemeSelector';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Close mobile menu automatically when navigating
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  return (
    <header className="theme-transition pt-safe sticky top-0 z-40 border-b border-line bg-header backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 font-extrabold tracking-tight text-ink"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-600 shadow-md shadow-violet-500/20">
            <Sparkles className="h-5 w-5 text-white" />
          </div>
          <span className="text-xl">
            Quiz<span className="text-accent-ink">Fun</span>
          </span>
        </Link>

        {/* Desktop Navigation */}
        <nav className="hidden items-center gap-2.5 md:flex">
          <ThemeSelector variant="compact" />

          <Link
            to="/settings"
            className="theme-transition flex items-center justify-center rounded-xl border border-line bg-surface p-2 text-ink-muted hover:border-line-strong hover:text-ink"
            title="Settings & Appearance"
            aria-label="Settings & Appearance"
          >
            <Settings className="h-4 w-4" />
          </Link>

          <Link
            to="/join"
            className="theme-transition flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3.5 py-2 text-sm font-semibold text-ink hover:border-accent-border hover:bg-surface-hover"
          >
            <Gamepad2 className="h-4 w-4 text-accent-ink" />
            Join Game
          </Link>

          {user ? (
            <>
              <Link
                to="/host"
                className="flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover"
              >
                <LayoutDashboard className="h-4 w-4" />
                Host Studio
              </Link>
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="flex items-center gap-1.5 rounded-xl border border-warning-border bg-warning-bg px-3.5 py-2 text-sm font-semibold text-warning-ink transition hover:opacity-90"
                >
                  <Shield className="h-4 w-4" />
                  Admin
                </Link>
              )}
              <button
                onClick={() => {
                  logout();
                  navigate('/');
                }}
                className="theme-transition flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-sm font-medium text-ink-muted hover:bg-surface-hover hover:text-ink"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Host Login
            </Link>
          )}
        </nav>

        {/* Mobile Quick Actions + Hamburger */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            to="/join"
            className="flex min-h-[40px] items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-bold text-ink"
          >
            <Gamepad2 className="h-4 w-4 text-accent-ink" />
            Join
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-11 w-11 items-center justify-center rounded-xl border border-line bg-surface text-ink"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="theme-transition border-t border-line bg-surface px-4 py-4 shadow-xl md:hidden">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between rounded-2xl border border-line bg-surface-alt px-3.5 py-2.5">
              <span className="text-xs font-bold text-ink-muted uppercase">Theme</span>
              <ThemeSelector variant="compact" />
            </div>

            <Link
              to="/join"
              className="flex min-h-[44px] items-center gap-3 rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm font-semibold text-ink"
            >
              <Gamepad2 className="h-4 w-4 text-accent-ink" />
              Join Live Game
            </Link>

            <Link
              to="/settings"
              className="flex min-h-[44px] items-center gap-3 rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm font-semibold text-ink"
            >
              <Settings className="h-4 w-4 text-accent-ink" />
              Settings &amp; Appearance
            </Link>

            {user ? (
              <>
                <Link
                  to="/host"
                  className="flex min-h-[44px] items-center gap-3 rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Host Studio
                </Link>
                {user.role === 'ADMIN' && (
                  <Link
                    to="/admin"
                    className="flex min-h-[44px] items-center gap-3 rounded-xl border border-warning-border bg-warning-bg px-4 py-2.5 text-sm font-bold text-warning-ink"
                  >
                    <Shield className="h-4 w-4" />
                    Admin Dashboard
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                    navigate('/');
                  }}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-xl border border-danger-border bg-danger-bg px-4 py-2.5 text-sm font-semibold text-danger-ink"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out ({user.displayName})
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="flex min-h-[44px] items-center justify-center rounded-xl bg-accent px-4 py-2.5 text-sm font-bold text-white"
              >
                Host Login / Register
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
