import { motion } from 'framer-motion';
import { Crown, Medal } from 'lucide-react';
import type { LeaderboardEntryDTO } from '@quiz-platform/shared';
import { PlayerAvatar } from './PlayerAvatar';
import { CountUp } from './reactbits/CountUp';

/**
 * Playful Top-3 Podium for Live Leaderboard & Final Standings.
 */
export function ArcadePodium({
  entries,
  selfId,
}: {
  entries: LeaderboardEntryDTO[];
  selfId?: string;
}) {
  if (entries.length === 0) return null;

  const first = entries[0];
  const second = entries[1];
  const third = entries[2];

  const slots = [
    second
      ? {
          entry: second,
          place: 2,
          heightClass: 'h-24 sm:h-28',
          barClass: 'bg-slate-200 border-slate-400 text-slate-800 dark:bg-slate-800 dark:border-slate-500 dark:text-slate-100',
          delay: 0.14,
        }
      : null,
    first
      ? {
          entry: first,
          place: 1,
          heightClass: 'h-32 sm:h-36',
          barClass: 'bg-amber-300 border-amber-500 text-amber-950 dark:bg-amber-400 dark:border-amber-200 dark:text-amber-950',
          delay: 0.04,
        }
      : null,
    third
      ? {
          entry: third,
          place: 3,
          heightClass: 'h-20 sm:h-24',
          barClass: 'bg-orange-200 border-orange-400 text-orange-950 dark:bg-orange-900/70 dark:border-orange-500 dark:text-orange-100',
          delay: 0.22,
        }
      : null,
  ].filter((s): s is NonNullable<typeof s> => Boolean(s));

  return (
    <div className="grid grid-cols-3 items-end gap-2 pt-4 sm:gap-3">
      {slots.map(({ entry, place, heightClass, barClass, delay }) => {
        const isSelf = selfId && entry.participantId === selfId;
        return (
          <motion.div
            key={entry.participantId}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 280, damping: 20, delay }}
            className="flex flex-col items-center text-center"
          >
            {place === 1 ? (
              <Crown className="mb-1 h-5 w-5 text-amber-500" />
            ) : (
              <Medal className="mb-1 h-4 w-4 text-ink-muted" />
            )}
            <PlayerAvatar
              avatarId={entry.avatar}
              size={place === 1 ? 'lg' : 'md'}
              className={isSelf ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''}
            />
            <div className="mt-1.5 max-w-full truncate px-1 text-xs font-extrabold text-ink sm:text-sm">
              {entry.nickname}
            </div>
            <div className="font-mono-pin text-[11px] font-bold text-success-ink sm:text-xs">
              <CountUp to={entry.score} suffix=" pts" />
            </div>
            <div
              className={`mt-2 flex w-full flex-col items-center justify-center rounded-t-xl border-2 border-b-0 ${heightClass} ${barClass}`}
            >
              <span className="font-display text-2xl font-black sm:text-3xl">#{place}</span>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
