import { Monitor, Moon, Sun, Check } from 'lucide-react';
import { useTheme, type ThemePreference } from '../context/ThemeContext';

const THEME_OPTIONS: Array<{
  id: ThemePreference;
  label: string;
  shortLabel: string;
  description: string;
  icon: typeof Sun;
}> = [
  {
    id: 'light',
    label: 'Light Mode',
    shortLabel: 'Light',
    description: 'Bright interface with soft off-white surfaces and dark text.',
    icon: Sun,
  },
  {
    id: 'dark',
    label: 'Dark Mode',
    shortLabel: 'Dark',
    description: 'Low-glare dark navy surfaces with soft white text.',
    icon: Moon,
  },
  {
    id: 'system',
    label: 'System Default',
    shortLabel: 'System',
    description: 'Automatically matches your device operating system theme.',
    icon: Monitor,
  },
];

export function ThemeSelector({
  variant = 'compact',
}: {
  variant?: 'compact' | 'cards';
}) {
  const { theme, resolvedTheme, setTheme } = useTheme();

  if (variant === 'cards') {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        {THEME_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isSelected = theme === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setTheme(opt.id)}
              aria-pressed={isSelected}
              className={`theme-transition relative flex flex-col items-start rounded-2xl border p-4 text-left ${
                isSelected
                  ? 'border-accent bg-accent-soft ring-2 ring-accent/25'
                  : 'border-line bg-surface-alt hover:border-line-strong hover:bg-surface-hover'
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-xl ${
                    isSelected
                      ? 'bg-accent text-white'
                      : 'border border-line bg-surface text-ink-muted'
                  }`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                {isSelected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold text-white">
                    <Check className="h-3 w-3" />
                    Active
                  </span>
                )}
              </div>
              <div className="mt-3 text-sm font-bold text-ink">{opt.label}</div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                {opt.description}
              </p>
              {opt.id === 'system' && (
                <span className="mt-2 inline-block rounded-md border border-line bg-surface px-2 py-0.5 text-[11px] font-semibold text-ink-subtle">
                  Currently: {resolvedTheme === 'dark' ? 'Dark' : 'Light'}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="theme-transition inline-flex items-center rounded-xl border border-line bg-surface-alt p-1"
    >
      {THEME_OPTIONS.map((opt) => {
        const Icon = opt.icon;
        const isSelected = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            aria-label={opt.label}
            aria-pressed={isSelected}
            title={`${opt.label}${opt.id === 'system' ? ` (${resolvedTheme})` : ''}`}
            className={`theme-transition inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
              isSelected
                ? 'bg-surface text-accent-ink shadow-sm ring-1 ring-line'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{opt.shortLabel}</span>
          </button>
        );
      })}
    </div>
  );
}
