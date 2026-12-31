import { AnimatePresence, motion } from 'framer-motion';
import type { LobbyActionKind } from '@quiz-platform/shared';

export interface LobbyActionMeta {
  id: LobbyActionKind;
  label: string;
  verb: string;
  hitWord: string;
  accent: string;
  badgeClass: string;
}

export const LOBBY_ACTIONS: readonly LobbyActionMeta[] = [
  {
    id: 'durian',
    label: 'Durian',
    verb: 'hurled a spiky Durian at',
    hitWord: 'SPIKY BONK!',
    accent: '#65A30D',
    badgeClass: 'border-lime-500/50 bg-lime-500/15 text-lime-700 dark:text-lime-300',
  },
  {
    id: 'fruit',
    label: 'Melon',
    verb: 'threw a Watermelon at',
    hitWord: 'JUICY SPLAT!',
    accent: '#EF4444',
    badgeClass: 'border-rose-500/50 bg-rose-500/15 text-rose-700 dark:text-rose-300',
  },
  {
    id: 'laser',
    label: 'Laser',
    verb: 'zapped',
    hitWord: 'ZAPPED!',
    accent: '#FF4D2D',
    badgeClass: 'border-accent-border bg-accent-soft text-accent-ink',
  },
  {
    id: 'claw',
    label: 'Claw',
    verb: 'claw-slashed',
    hitWord: 'SLASHED!',
    accent: '#F59E0B',
    badgeClass: 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300',
  },
  {
    id: 'pie',
    label: 'Pie',
    verb: 'tossed a Cream Pie at',
    hitWord: 'PIED!',
    accent: '#EC4899',
    badgeClass: 'border-pink-500/50 bg-pink-500/15 text-pink-700 dark:text-pink-300',
  },
  {
    id: 'splash',
    label: 'Splash',
    verb: 'soaked',
    hitWord: 'SOAKED!',
    accent: '#0284C7',
    badgeClass: 'border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300',
  },
] as const;

export function getLobbyActionMeta(action: LobbyActionKind): LobbyActionMeta {
  return LOBBY_ACTIONS.find((a) => a.id === action) ?? LOBBY_ACTIONS[0];
}

/**
 * Hand-crafted cel-shaded arcade SVG props (zero generic OS emojis).
 */
export function LobbyActionIcon({
  action,
  size = 24,
  className = '',
}: {
  action: LobbyActionKind;
  size?: number;
  className?: string;
}) {
  switch (action) {
    case 'durian':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          {/* Curved brown stem */}
          <path
            d="M24 10C24 6 26.5 4 29.5 4.5"
            stroke="#78350F"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Spiky spiky durian shell */}
          <path
            d="M24 8L28 12L34 10L35 16L41 18L38 24L42 30L36 33L36 39L30 39L26 44L22 40L16 42L14 36L8 34L11 28L6 23L11 18L10 12L16 13L19 8L24 11Z"
            fill="#84CC16"
            stroke="#365314"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Inner golden-green body */}
          <ellipse cx="24" cy="26" rx="11" ry="12" fill="#A3E635" />
          {/* Spiky ridges */}
          <path
            d="M19 20L21 23L18 25M28 19L26 22L29 24M23 27L25 30L22 32M17 29L19 31M30 29L28 32"
            stroke="#4D7C0F"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* Cartoon gloss */}
          <ellipse cx="19" cy="19" rx="2.5" ry="4" transform="rotate(-18 19 19)" fill="#ECFCCB" opacity="0.85" />
        </svg>
      );

    case 'fruit':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          {/* Outer green watermelon rind */}
          <path
            d="M7 18C7 31 15 41 26 41C35.5 41 42 34 42 24L7 18Z"
            fill="#16A34A"
            stroke="#14532D"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Crisp white pith */}
          <path d="M10 19.5C10.5 29.5 17 37.5 26 37.5C33.5 37.5 38.5 32 39 24.5L10 19.5Z" fill="#ECFDF5" />
          {/* Juicy red flesh */}
          <path d="M12.5 20.5C13.2 28.2 18.5 34.5 25.8 34.5C31.8 34.5 36 30.2 36.6 24.8L12.5 20.5Z" fill="#EF4444" />
          {/* Gloss highlight */}
          <path d="M16 23L31 25.5" stroke="#FCA5A5" strokeWidth="2.2" strokeLinecap="round" />
          {/* Watermelon seeds */}
          <ellipse cx="20" cy="27" rx="1.4" ry="2.2" transform="rotate(20 20 27)" fill="#1F2937" />
          <ellipse cx="26" cy="30" rx="1.4" ry="2.2" transform="rotate(-10 26 30)" fill="#1F2937" />
          <ellipse cx="31" cy="27.5" rx="1.4" ry="2.2" transform="rotate(-30 31 27.5)" fill="#1F2937" />
        </svg>
      );

    case 'laser':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          {/* Glow ring */}
          <circle cx="34" cy="14" r="10" fill="#FF4D2D" opacity="0.25" />
          {/* Diagonal plasma bolt */}
          <path
            d="M8 40L32 16"
            stroke="#FF4D2D"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M11 37L33 15"
            stroke="#FDE047"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Spark tip */}
          <path
            d="M34 6L36 12L42 14L36 16L34 22L32 16L26 14L32 12L34 6Z"
            fill="#FEF08A"
            stroke="#EA580C"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'claw':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          {/* Triple diagonal slash marks */}
          <path
            d="M10 15C16 18 22 25 27 36"
            stroke="#DC2626"
            strokeWidth="5"
            strokeLinecap="round"
          />
          <path
            d="M19 9C25 14 31 22 36 34"
            stroke="#FF4D2D"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M28 8C33 13 38 19 41 28"
            stroke="#F59E0B"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          {/* Inner bright claw cores */}
          <path d="M12 16.5C17 19.5 22 25.5 26 34" stroke="#FEF08A" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M21 11C26 15.5 31 22.5 35 32" stroke="#FEF08A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'pie':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          {/* Metal pie tin */}
          <path
            d="M8 29H40L36 39H12L8 29Z"
            fill="#94A3B8"
            stroke="#334155"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M6 27H42V30H6V27Z" fill="#CBD5E1" stroke="#334155" strokeWidth="2" />
          {/* Fluffy whipped cream mound */}
          <path
            d="M10 27C10 20 15 16 19 16C20 12 28 12 29 16C34 16 38 20 38 27H10Z"
            fill="#FFFBEB"
            stroke="#D97706"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Cherry on top */}
          <circle cx="24" cy="11" r="4" fill="#E11D48" stroke="#881337" strokeWidth="1.8" />
          <path d="M25 8C26.5 5.5 29 5 30.5 6" stroke="#15803D" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'splash':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 48 48"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          {/* Balloon knot */}
          <path d="M21 9L24 13L27 9H21Z" fill="#0369A1" />
          {/* Plump water balloon */}
          <path
            d="M24 12C15.5 14 10 21 10 29C10 36.7 16.3 42 24 42C31.7 42 38 36.7 38 29C38 21 32.5 14 24 12Z"
            fill="#38BDF8"
            stroke="#0369A1"
            strokeWidth="2.4"
          />
          {/* Water gloss */}
          <path
            d="M16 25C16 21 18.5 18 21.5 16.5"
            stroke="#E0F2FE"
            strokeWidth="3"
            strokeLinecap="round"
          />
          {/* Splash droplets */}
          <circle cx="38" cy="15" r="2.2" fill="#7DD3FC" />
          <circle cx="10" cy="16" r="1.8" fill="#7DD3FC" />
        </svg>
      );
  }
}

/**
 * Dramatic cartoon impact graphic overlaid on the target avatar card when hit!
 */
export function LobbyImpactOverlay({
  action,
  fromName,
}: {
  action: LobbyActionKind;
  fromName: string;
}) {
  const meta = getLobbyActionMeta(action);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 1.15 }}
      transition={{ type: 'spring', stiffness: 460, damping: 20 }}
      className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center overflow-hidden rounded-2xl"
    >
      {/* Action-specific graphic splash */}
      {action === 'claw' && (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <motion.path
            d="M18 28 L92 98"
            stroke="#DC2626"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray="115"
            initial={{ strokeDashoffset: 115, opacity: 0.9 }}
            animate={{ strokeDashoffset: 0, opacity: 1 }}
            transition={{ duration: 0.18 }}
          />
          <motion.path
            d="M36 16 L106 84"
            stroke="#FF4D2D"
            strokeWidth="9"
            strokeLinecap="round"
            strokeDasharray="115"
            initial={{ strokeDashoffset: 115, opacity: 0.9 }}
            animate={{ strokeDashoffset: 0, opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.04 }}
          />
          <motion.path
            d="M54 12 L112 68"
            stroke="#F59E0B"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray="100"
            initial={{ strokeDashoffset: 100, opacity: 0.9 }}
            animate={{ strokeDashoffset: 0, opacity: 1 }}
            transition={{ duration: 0.2, delay: 0.08 }}
          />
        </svg>
      )}

      {action === 'durian' && (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="60" cy="60" r="44" fill="#84CC16" opacity="0.24" />
          <path
            d="M60 12L66 26L82 18L78 34L96 34L84 48L102 58L86 66L94 82L78 80L76 98L64 86L52 100L48 84L30 88L38 72L20 66L36 56L24 40L42 42L44 24L56 32Z"
            fill="#A3E635"
            opacity="0.35"
          />
          {/* Stink/bonk comic lines */}
          <path d="M38 24C34 18 40 12 36 6" stroke="#65A30D" strokeWidth="3" strokeLinecap="round" fill="none" />
          <path d="M84 22C88 16 82 10 86 4" stroke="#65A30D" strokeWidth="3" strokeLinecap="round" fill="none" />
        </svg>
      )}

      {action === 'fruit' && (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="60" cy="60" r="36" fill="#EF4444" opacity="0.28" />
          <circle cx="28" cy="34" r="8" fill="#EF4444" opacity="0.55" />
          <circle cx="94" cy="36" r="7" fill="#F87171" opacity="0.55" />
          <circle cx="90" cy="88" r="9" fill="#EF4444" opacity="0.5" />
          <circle cx="26" cy="84" r="6" fill="#16A34A" opacity="0.5" />
        </svg>
      )}

      {action === 'laser' && (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="60" cy="60" r="42" fill="#FF4D2D" opacity="0.22" />
          <path
            d="M60 14L67 44L98 34L76 58L104 78L72 74L74 106L56 80L28 96L44 68L16 56L48 48Z"
            fill="#FDE047"
            opacity="0.55"
          />
        </svg>
      )}

      {action === 'pie' && (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <path
            d="M32 54C26 42 40 30 52 34C60 22 80 26 82 38C96 42 98 60 88 68C92 82 76 92 64 86C52 96 34 88 36 74C24 72 22 58 32 54Z"
            fill="#FFFBEB"
            opacity="0.82"
          />
          <circle cx="60" cy="56" r="6" fill="#E11D48" />
        </svg>
      )}

      {action === 'splash' && (
        <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <circle cx="60" cy="60" r="42" stroke="#38BDF8" strokeWidth="6" strokeDasharray="12 10" fill="#38BDF8" fillOpacity="0.2" />
          <circle cx="24" cy="28" r="6" fill="#0EA5E9" opacity="0.7" />
          <circle cx="96" cy="30" r="5" fill="#38BDF8" opacity="0.75" />
          <circle cx="92" cy="92" r="7" fill="#0284C7" opacity="0.65" />
          <circle cx="28" cy="90" r="5" fill="#7DD3FC" opacity="0.8" />
        </svg>
      )}

      {/* Crisp comic impact badge */}
      <div
        className="relative z-10 rounded-xl border-2 border-white px-2.5 py-1 text-center shadow-lg"
        style={{ backgroundColor: meta.accent }}
      >
        <div className="text-[11px] font-black tracking-wider text-white uppercase">
          {meta.hitWord}
        </div>
        <div className="max-w-[110px] truncate text-[9px] font-bold text-white/90">
          by {fromName}
        </div>
      </div>
    </motion.div>
  );
}

export interface ActiveFlight {
  id: string;
  action: LobbyActionKind;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

/**
 * Animates projectiles flying across the Arena container from attacker card -> target card!
 */
export function FlyingProjectileLayer({ flights }: { flights: ActiveFlight[] }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 overflow-visible" aria-hidden="true">
      <AnimatePresence>
        {flights.map((f) => {
          const isLaser = f.action === 'laser';
          const isClaw = f.action === 'claw';
          const midX = (f.fromX + f.toX) / 2;
          const arcLift = isLaser ? 0 : isClaw ? 24 : 84;
          const midY = Math.min(f.fromY, f.toY) - arcLift;
          const duration = isLaser ? 0.34 : isClaw ? 0.38 : 0.56;

          return (
            <div key={f.id}>
              {/* Glowing laser beam line */}
              {isLaser && (
                <svg className="absolute inset-0 h-full w-full overflow-visible">
                  <motion.line
                    x1={f.fromX}
                    y1={f.fromY}
                    x2={f.toX}
                    y2={f.toY}
                    stroke="#FF4D2D"
                    strokeWidth="6"
                    strokeLinecap="round"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [0.95, 1, 0] }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                  />
                  <motion.line
                    x1={f.fromX}
                    y1={f.fromY}
                    x2={f.toX}
                    y2={f.toY}
                    stroke="#FEF08A"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: [1, 1, 0] }}
                    transition={{ duration: 0.4, ease: 'easeOut' }}
                  />
                </svg>
              )}

              {/* Flying projectile prop */}
              <motion.div
                initial={{
                  x: f.fromX - 22,
                  y: f.fromY - 22,
                  scale: 0.75,
                  rotate: 0,
                  opacity: 1,
                }}
                animate={{
                  x: [f.fromX - 22, midX - 22, f.toX - 22],
                  y: [f.fromY - 22, midY - 22, f.toY - 22],
                  scale: isLaser ? [0.9, 1.2, 1.0] : [0.85, 1.4, 1.1],
                  rotate: isLaser || isClaw ? [0, 20, -15] : [0, 320, 680],
                  opacity: [1, 1, 0.9],
                }}
                exit={{ opacity: 0, scale: 1.5 }}
                transition={{ duration, ease: isLaser ? 'linear' : 'easeInOut' }}
                className="absolute top-0 left-0 drop-shadow-xl"
              >
                <LobbyActionIcon action={f.action} size={44} />
              </motion.div>
            </div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
