import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Gamepad2,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Shield,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';
import { ThemeSelector } from './ThemeSelector';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const isActive = (path: string) => location.pathname === path;

  return (
    <header className="theme-transition pt-safe sticky top-0 z-40 border-b border-line bg-header backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link to="/" className="shrink-0 focus:outline-none">
          <BrandLogo showSubtitle size="sm" />
        </Link>

        {/* Desktop & Landscape Tablet Navigation */}
        <nav className="hidden items-center gap-2 md:flex">
          <ThemeSelector variant="compact" />

          <Link
            to="/settings"
            className={`theme-transition flex h-9 w-9 items-center justify-center rounded-lg border ${
              isActive('/settings')
                ? 'border-accent-border bg-accent-soft text-accent-ink'
                : 'border-line bg-surface text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
            title="Settings & Security"
            aria-label="Settings & Security"
          >
            <Settings className="h-4 w-4" />
          </Link>

          <Link
            to="/join"
            className={`theme-transition inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-semibold ${
              isActive('/join')
                ? 'border-accent-border bg-accent-soft text-accent-ink'
                : 'border-line bg-surface text-ink hover:border-line-strong hover:bg-surface-alt'
            }`}
          >
            <Gamepad2 className="h-4 w-4 text-accent-ink" />
            Join Game
          </Link>

          {user ? (
            <>
              <Link
                to="/host"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3.5 text-sm font-semibold text-white transition hover:bg-accent-hover"
              >
                <LayoutDashboard className="h-4 w-4" />
                Host Studio
              </Link>
              {user.role === 'ADMIN' && (
                <Link
                  to="/admin"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-warning-border bg-warning-bg px-3 text-sm font-semibold text-warning-ink transition hover:opacity-90"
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
                className="theme-transition inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-surface text-ink-muted hover:bg-surface-alt hover:text-ink"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <Link
              to="/auth"
              className="inline-flex h-9 items-center rounded-lg bg-accent px-3.5 text-sm font-semibold text-white transition hover:bg-accent-hover"
            >
              Host Sign In
            </Link>
          )}
        </nav>

        {/* Mobile & Portrait Tablet Quick Actions */}
        <div className="flex items-center gap-2 md:hidden">
          <Link
            to="/join"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink"
          >
            <Gamepad2 className="h-4 w-4 text-accent-ink" />
            Join
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-ink"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="theme-transition border-t border-line bg-surface px-4 py-4 shadow-lg md:hidden">
          <div className="space-y-2">
            <div className="flex items-center justify-between rounded-lg border border-line bg-surface-alt px-3.5 py-2.5">
              <span className="text-xs font-semibold text-ink-muted uppercase">Appearance</span>
              <ThemeSelector variant="compact" />
            </div>

            <Link
              to="/join"
              className="flex min-h-[44px] items-center gap-3 rounded-lg border border-line bg-surface-alt px-3.5 py-2.5 text-sm font-semibold text-ink"
            >
              <Gamepad2 className="h-4 w-4 text-accent-ink" />
              Join Live Game
            </Link>

            <Link
              to="/settings"
              className="flex min-h-[44px] items-center gap-3 rounded-lg border border-line bg-surface-alt px-3.5 py-2.5 text-sm font-semibold text-ink"
            >
              <Settings className="h-4 w-4 text-accent-ink" />
              Settings &amp; Security
            </Link>

            {user ? (
              <>
                <Link
                  to="/host"
                  className="flex min-h-[44px] items-center gap-3 rounded-lg bg-accent px-3.5 py-2.5 text-sm font-semibold text-white"
                >
                  <LayoutDashboard className="h-4 w-4" />
                  Host Studio
                </Link>
                {user.role === 'ADMIN' && (
                  <Link
                    to="/admin"
                    className="flex min-h-[44px] items-center gap-3 rounded-lg border border-warning-border bg-warning-bg px-3.5 py-2.5 text-sm font-semibold text-warning-ink"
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
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-lg border border-danger-border bg-danger-bg px-3.5 py-2.5 text-sm font-semibold text-danger-ink"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out ({user.displayName})
                </button>
              </>
            ) : (
              <Link
                to="/auth"
                className="flex min-h-[44px] items-center justify-center rounded-lg bg-accent px-3.5 py-2.5 text-sm font-semibold text-white"
              >
                Host Sign In / Register
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
