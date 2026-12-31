import { motion } from 'framer-motion';
import { BrandMark } from './BrandLogo';

const ARCADE_DOTS = ['#DC2626', '#2563EB', '#F59E0B', '#10B981'] as const;

export function ArcadeLoader({
  title = 'Loading QUIZFAN...',
  subtitle = 'Setting up the arena',
  fullScreen = false,
}: {
  title?: string;
  subtitle?: string;
  fullScreen?: boolean;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`theme-transition flex flex-col items-center justify-center bg-page px-6 text-center text-ink ${
        fullScreen ? 'min-h-dvh' : 'min-h-[340px] py-16'
      }`}
    >
      <div className="relative flex h-24 w-24 items-center justify-center">
        {/* Outer rotating arcade ring */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
          className="absolute inset-0 rounded-3xl border-3 border-dashed border-accent/60"
        />
        {/* Soft pulse glow */}
        <motion.div
          animate={{ scale: [0.92, 1.08, 0.92], opacity: [0.25, 0.5, 0.25] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute inset-2 rounded-2xl bg-accent/20"
        />
        {/* Bouncing QF Emblem */}
        <motion.div
          animate={{ y: [0, -6, 0], rotate: [-3, 3, -3] }}
          transition={{ duration: 1.3, repeat: Infinity, ease: 'easeInOut' }}
          className="relative z-10"
        >
          <BrandMark size={54} />
        </motion.div>
      </div>

      <h2 className="font-display mt-6 text-lg font-extrabold text-ink sm:text-xl">{title}</h2>
      {subtitle && <p className="mt-1 text-xs font-semibold text-ink-muted sm:text-sm">{subtitle}</p>}

      {/* 4 Bouncing Game-Show Color Dots */}
      <div className="mt-5 flex items-center gap-2">
        {ARCADE_DOTS.map((color, idx) => (
          <motion.span
            key={color}
            animate={{ y: [0, -8, 0], scale: [1, 1.15, 1] }}
            transition={{
              duration: 0.72,
              repeat: Infinity,
              delay: idx * 0.12,
              ease: 'easeInOut',
            }}
            className="h-3 w-3 rounded-full shadow-sm"
            style={{ backgroundColor: color }}
          />
        ))}
      </div>

      {/* Smooth indeterminate bar */}
      <div className="mt-5 h-1.5 w-44 overflow-hidden rounded-full bg-surface-alt">
        <motion.div
          animate={{ x: ['-100%', '220%'] }}
          transition={{ duration: 1.25, repeat: Infinity, ease: 'easeInOut' }}
          className="h-full w-1/2 rounded-full bg-accent"
        />
      </div>
    </div>
  );
}

export function ArcadeCardSkeleton({
  count = 6,
  variant = 'grid',
}: {
  count?: number;
  variant?: 'grid' | 'rows';
}) {
  if (variant === 'rows') {
    return (
      <div role="status" aria-label="Loading records" className="mt-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-ink-muted">
          <span className="h-2 w-2 animate-ping rounded-full bg-accent" />
          Syncing live data...
        </div>
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="flex animate-pulse items-center justify-between gap-4 rounded-2xl border border-line bg-surface p-4"
          >
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-surface-alt" />
              <div className="space-y-2">
                <div className="h-3.5 w-36 rounded-md bg-surface-alt" />
                <div className="h-2.5 w-24 rounded-md bg-surface-alt/80" />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-7 w-16 rounded-lg bg-surface-alt" />
              <div className="h-7 w-20 rounded-lg bg-surface-alt" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div role="status" aria-label="Loading quizzes" className="mt-6 space-y-4">
      <div className="flex items-center gap-2 text-xs font-bold text-ink-muted">
        <span className="h-2 w-2 animate-ping rounded-full bg-accent" />
        Loading your quiz decks...
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: count }).map((_, idx) => (
          <div
            key={idx}
            className="animate-pulse rounded-2xl border-2 border-line bg-surface p-5"
          >
            <div className="flex items-center justify-between">
              <div className="h-5 w-24 rounded-full bg-surface-alt" />
              <div className="h-5 w-14 rounded-md bg-surface-alt" />
            </div>
            <div className="mt-4 h-5 w-3/4 rounded-lg bg-surface-alt" />
            <div className="mt-2 h-3.5 w-full rounded-md bg-surface-alt/80" />
            <div className="mt-5 flex gap-2 border-t border-line pt-4">
              <div className="h-9 flex-1 rounded-xl bg-surface-alt" />
              <div className="h-9 w-20 rounded-xl bg-surface-alt" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
