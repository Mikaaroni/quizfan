import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Crown, Flame, Medal } from 'lucide-react';
import type { LeaderboardEntryDTO } from '@quiz-platform/shared';
import { PlayerAvatar } from './PlayerAvatar';
import { CountUp } from './reactbits/CountUp';
import { soundEngine } from '../lib/sound';

/**
 * Playful Top-3 Podium for Live Leaderboard & Suspenseful Final Podium Ceremony.
 * When `ceremony` is true, reveals 3rd -> 2nd -> Drumroll -> 1st Champion step-by-step!
 */
export function ArcadePodium({
  entries,
  selfId,
  ceremony = false,
  sfxEnabled = false,
}: {
  entries: LeaderboardEntryDTO[];
  selfId?: string;
  ceremony?: boolean;
  sfxEnabled?: boolean;
}) {
  // ceremonyStage: 0 = none, 1 = 3rd revealed, 2 = 2nd revealed, 3 = 1st Champion revealed!
  const [stage, setStage] = useState(ceremony ? 0 : 3);

  useEffect(() => {
    if (!ceremony) {
      setStage(3);
      return;
    }
    setStage(0);
    const t1 = window.setTimeout(() => {
      setStage(1);
      soundEngine.playSubmit(sfxEnabled);
    }, 350);
    const t2 = window.setTimeout(() => {
      setStage(2);
      soundEngine.playDrumroll(sfxEnabled);
    }, 1150);
    const t3 = window.setTimeout(() => {
      setStage(3);
      soundEngine.playCheer(sfxEnabled);
    }, 2350);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [ceremony, sfxEnabled, entries.length]);

  if (entries.length === 0) return null;

  const first = entries[0];
  const second = entries[1];
  const third = entries[2];

  const slots = [
    second
      ? {
          entry: second,
          place: 2,
          revealAtStage: 2,
          heightClass: 'h-24 sm:h-28',
          barClass:
            'bg-slate-200 border-slate-400 text-slate-800 dark:bg-slate-800 dark:border-slate-500 dark:text-slate-100',
          delay: 0.12,
        }
      : null,
    first
      ? {
          entry: first,
          place: 1,
          revealAtStage: 3,
          heightClass: 'h-32 sm:h-36',
          barClass:
            'bg-amber-300 border-amber-500 text-amber-950 dark:bg-amber-400 dark:border-amber-200 dark:text-amber-950',
          delay: 0.04,
        }
      : null,
    third
      ? {
          entry: third,
          place: 3,
          revealAtStage: 1,
          heightClass: 'h-20 sm:h-24',
          barClass:
            'bg-orange-200 border-orange-400 text-orange-950 dark:bg-orange-900/70 dark:border-orange-500 dark:text-orange-100',
          delay: 0.2,
        }
      : null,
  ].filter((s): s is NonNullable<typeof s> => Boolean(s));

  return (
    <div className="space-y-2">
      {ceremony && stage < 3 && (
        <div className="text-center">
          <span className="font-mono-pin inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-extrabold tracking-widest text-accent-ink uppercase">
            <span className="h-2 w-2 animate-ping rounded-full bg-accent" />
            {stage === 0
              ? 'Podium Ceremony Starting...'
              : stage === 1
                ? 'Revealing 2nd Place...'
                : 'Drumroll for the Champion...'}
          </span>
        </div>
      )}

      <div className="grid grid-cols-3 items-end gap-2 pt-4 sm:gap-3">
        {slots.map(({ entry, place, revealAtStage, heightClass, barClass, delay }) => {
          const visible = !ceremony || stage >= revealAtStage;
          const isSelf = selfId && entry.participantId === selfId;
          const isOnFire = entry.streak >= 3;

          return (
            <div key={entry.participantId} className="flex min-h-[210px] flex-col justify-end">
              <AnimatePresence>
                {visible ? (
                  <motion.div
                    initial={{ opacity: 0, y: 36, scale: 0.8 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{
                      type: 'spring',
                      stiffness: place === 1 ? 320 : 260,
                      damping: place === 1 ? 16 : 20,
                      delay: ceremony ? 0 : delay,
                    }}
                    className="flex flex-col items-center text-center"
                  >
                    {place === 1 ? (
                      <motion.div
                        animate={{ y: [0, -4, 0], rotate: [-4, 4, -4] }}
                        transition={{ duration: 1.8, repeat: Infinity }}
                      >
                        <Crown className="mb-1 h-6 w-6 text-amber-500" />
                      </motion.div>
                    ) : (
                      <Medal className="mb-1 h-4 w-4 text-ink-muted" />
                    )}

                    <div className="relative">
                      <PlayerAvatar
                        avatarId={entry.avatar}
                        size={place === 1 ? 'lg' : 'md'}
                        className={
                          isOnFire
                            ? 'ring-3 ring-orange-500 ring-offset-2 ring-offset-surface'
                            : isSelf
                              ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface'
                              : ''
                        }
                      />
                      {isOnFire && (
                        <span
                          className="absolute -right-1 -bottom-1 flex h-5 w-5 items-center justify-center rounded-full bg-orange-500 text-white shadow"
                          title={`${entry.streak} streak!`}
                        >
                          <Flame className="h-3 w-3 fill-current" />
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 max-w-full truncate px-1 text-xs font-extrabold text-ink sm:text-sm">
                      {entry.nickname}
                    </div>
                    <div className="font-mono-pin text-[11px] font-bold text-success-ink sm:text-xs">
                      <CountUp to={entry.score} suffix=" pts" />
                    </div>
                    {entry.answeredCount > 0 && (
                      <div className="font-mono-pin text-[10px] font-semibold text-ink-muted">
                        {entry.accuracyPct}% acc
                      </div>
                    )}
                    <div
                      className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-xl border-2 border-b-0 ${heightClass} ${barClass}`}
                    >
                      <span className="font-display text-2xl font-black sm:text-3xl">#{place}</span>
                    </div>
                  </motion.div>
                ) : (
                  <div className="flex flex-col items-center opacity-35">
                    <div
                      className={`flex w-full items-center justify-center rounded-t-xl border-2 border-dashed border-line-strong bg-surface-alt ${heightClass}`}
                    >
                      <span className="font-display text-xl font-black text-ink-subtle">?</span>
                    </div>
                  </div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );
}
