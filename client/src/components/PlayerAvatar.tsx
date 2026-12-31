import { AVATAR_PRESETS } from '@quiz-platform/shared';

const PRESET_MAP = new Map(AVATAR_PRESETS.map((p) => [p.id, p]));

/**
 * Hand-crafted cel-shaded Neo-Pop vector game badges (zero generic OS emojis, zero boring wireframes).
 * Every badge renders with crisp sticker outlines, vibrant layered fills, and glossy highlights.
 */
function BadgeArtwork({ id }: { id: string }) {
  switch (id) {
    case 'shield': // Blaze Fox
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M9 11L18 17L24 15L30 17L39 11L37 28L24 39L11 28L9 11Z"
            fill="#FF5A26"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M12.5 14.5L17 18L14 21L12.5 14.5Z" fill="#18181B" />
          <path d="M35.5 14.5L31 18L34 21L35.5 14.5Z" fill="#18181B" />
          <path
            d="M11.5 27.5L19 25L24 38.5L29 25L36.5 27.5L24 39L11.5 27.5Z"
            fill="#FFFBF5"
          />
          <circle cx="18.5" cy="24" r="2.3" fill="#18181B" />
          <circle cx="29.5" cy="24" r="2.3" fill="#18181B" />
          <circle cx="19.2" cy="23.2" r="0.8" fill="#FFFFFF" />
          <circle cx="30.2" cy="23.2" r="0.8" fill="#FFFFFF" />
          <path d="M21.5 30.5H26.5L24 33.8L21.5 30.5Z" fill="#18181B" />
        </svg>
      );

    case 'bolt': // Turbo Bolt
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M27.5 6L11 26.5H22.5L19.5 42L37 21H25.5L27.5 6Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />
          <path d="M25.5 11.5L16 24H23" stroke="#FEF9C3" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      );

    case 'compass': // Astro Bot
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <line x1="24" y1="7" x2="24" y2="14" stroke="#18181B" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="24" cy="7" r="3" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          <rect
            x="10"
            y="14"
            width="28"
            height="24"
            rx="8"
            fill="#3B82F6"
            stroke="#18181B"
            strokeWidth="2.6"
          />
          <rect x="14.5" y="19.5" width="19" height="10" rx="4.5" fill="#18181B" />
          <circle cx="20" cy="24.5" r="2.5" fill="#38BDF8" />
          <circle cx="28" cy="24.5" r="2.5" fill="#38BDF8" />
          <path d="M19 33H29" stroke="#FFFBF5" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );

    case 'crown': // Quiz King
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M8 34L11 16L19 23L24 12L29 23L37 16L40 34H8Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <rect x="8" y="33" width="32" height="5.5" rx="2.5" fill="#F59E0B" stroke="#18181B" strokeWidth="2.4" />
          <circle cx="24" cy="26" r="2.8" fill="#FF4D2D" stroke="#18181B" strokeWidth="1.8" />
          <circle cx="15.5" cy="28" r="2" fill="#14B8A6" stroke="#18181B" strokeWidth="1.6" />
          <circle cx="32.5" cy="28" r="2" fill="#14B8A6" stroke="#18181B" strokeWidth="1.6" />
        </svg>
      );

    case 'flame': // Hot Streak
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M25.5 7C25.5 7 36 14.5 36 26C36 33.5 30.8 39.5 24 39.5C17.2 39.5 12 34 12 27C12 21 16 16.5 18 14.5C18 18 20.2 19.5 20.2 19.5C20.2 19.5 21 12 25.5 7Z"
            fill="#FF4D2D"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path
            d="M24.5 20C24.5 20 30 24.5 30 30C30 34 27.3 37 24 37C20.7 37 18 34 18 30.5C18 27 21 24.5 24.5 20Z"
            fill="#FDE047"
          />
          <circle cx="21.5" cy="30" r="1.7" fill="#18181B" />
          <circle cx="26.5" cy="30" r="1.7" fill="#18181B" />
          <path d="M22.2 33.5C23.3 34.6 24.7 34.6 25.8 33.5" stroke="#18181B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'gem': // Prism Gem
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M14 11H34L41 21L24 40L7 21L14 11Z"
            fill="#22D3EE"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M14 11L18.5 21L24 40L29.5 21L34 11" stroke="#18181B" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M7 21H41" stroke="#18181B" strokeWidth="2.2" />
          <path d="M15.5 13.5H24L21 19H12.5L15.5 13.5Z" fill="#ECFEFF" opacity="0.7" />
        </svg>
      );

    case 'rocket': // Turbo Rocket
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path d="M13 31L9 39L17 35" fill="#FACC15" stroke="#18181B" strokeWidth="2.4" strokeLinejoin="round" />
          <path
            d="M36 12C27 12 19 18 14 27L21 34C30 29 36 21 36 12Z"
            fill="#FFFBF5"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M29 14L34 19C35.5 16.5 36 14 36 12C34 12 31.5 12.5 29 14Z" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="25.5" cy="22.5" r="3.5" fill="#38BDF8" stroke="#18181B" strokeWidth="2.2" />
        </svg>
      );

    case 'target': // Bullseye
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <circle cx="24" cy="24" r="16" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.6" />
          <circle cx="24" cy="24" r="10.5" fill="#FFFBF5" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="24" cy="24" r="5" fill="#FACC15" stroke="#18181B" strokeWidth="2.2" />
          <path d="M24 24L37 11" stroke="#18181B" strokeWidth="3" strokeLinecap="round" />
          <path d="M33 10L38 10L38 15" stroke="#14B8A6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'cpu': // Pixel Cat
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M11 11L19 16H29L37 11V28C37 34.5 31.5 39 24 39C16.5 39 11 34.5 11 28V11Z"
            fill="#F59E0B"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="25" r="2.4" fill="#18181B" />
          <circle cx="29.5" cy="25" r="2.4" fill="#18181B" />
          <circle cx="19.2" cy="24.2" r="0.8" fill="#FFFFFF" />
          <circle cx="30.2" cy="24.2" r="0.8" fill="#FFFFFF" />
          <path d="M22 29.5H26L24 32L22 29.5Z" fill="#FF4D2D" />
          <path d="M8 26H13M8 30H13M35 26H40M35 30H40" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'atom': // Cosmic Orb
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <ellipse cx="24" cy="24" rx="17" ry="7.5" transform="rotate(35 24 24)" stroke="#18181B" strokeWidth="2.6" />
          <ellipse cx="24" cy="24" rx="17" ry="7.5" transform="rotate(-35 24 24)" stroke="#14B8A6" strokeWidth="2.6" />
          <circle cx="24" cy="24" r="6" fill="#FF4D2D" stroke="#18181B" strokeWidth="2.4" />
          <circle cx="36.5" cy="17.5" r="3" fill="#FACC15" stroke="#18181B" strokeWidth="2" />
        </svg>
      );

    case 'feather': // Night Owl
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M12 12L18 16H30L36 12V29C36 35 30.5 39 24 39C17.5 39 12 35 12 29V12Z"
            fill="#6366F1"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="24.5" r="5" fill="#FFFBF5" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="29.5" cy="24.5" r="5" fill="#FFFBF5" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="18.5" cy="24.5" r="2.2" fill="#18181B" />
          <circle cx="29.5" cy="24.5" r="2.2" fill="#18181B" />
          <path d="M21.5 29.5H26.5L24 34L21.5 29.5Z" fill="#FACC15" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    case 'anchor': // Octo Pop
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M12 24C12 16 17 10 24 10C31 10 36 16 36 24V30C36 33 34 36 31.5 36C29.5 36 28.5 34 27.5 32C26.5 34.5 25.5 37 24 37C22.5 37 21.5 34.5 20.5 32C19.5 34 18.5 36 16.5 36C14 36 12 33 12 30V24Z"
            fill="#FB7185"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="23" r="2.6" fill="#18181B" />
          <circle cx="29" cy="23" r="2.6" fill="#18181B" />
          <circle cx="19.8" cy="22.2" r="0.9" fill="#FFFFFF" />
          <circle cx="29.8" cy="22.2" r="0.9" fill="#FFFFFF" />
          <path d="M21.5 27.5C22.8 29 25.2 29 26.5 27.5" stroke="#18181B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'hexagon': // Mini Dino
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M18 11H31C35 11 38 14 38 18V23C38 26 35.5 28 32.5 28H27V38H15V26L10 29V22L15 18V14C15 12.2 16.3 11 18 11Z"
            fill="#22C55E"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="29.5" cy="18" r="2.2" fill="#18181B" />
          <circle cx="30.2" cy="17.3" r="0.7" fill="#FFFFFF" />
          <path d="M18 11L15 8M22 11L20 7.5" stroke="#FACC15" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );

    case 'star': // Super Star
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M24 7L29.1 17.4L40.5 19.1L32.2 27.2L34.2 38.6L24 33.2L13.8 38.6L15.8 27.2L7.5 19.1L18.9 17.4L24 7Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="20.5" cy="23.5" r="1.9" fill="#18181B" />
          <circle cx="27.5" cy="23.5" r="1.9" fill="#18181B" />
          <path d="M21.5 27.5C23 28.8 25 28.8 26.5 27.5" stroke="#18181B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'orbit': // Ringed Planet
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <circle cx="24" cy="24" r="11.5" fill="#0EA5E9" stroke="#18181B" strokeWidth="2.6" />
          <path
            d="M7 29.5C9.5 33.5 19 32.5 28.5 28.5C38 24.5 43.5 18.5 41 14.5"
            stroke="#FACC15"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M7 29.5C9.5 33.5 19 32.5 28.5 28.5C38 24.5 43.5 18.5 41 14.5"
            stroke="#18181B"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="20" cy="20" r="2.2" fill="#BAE6FD" />
        </svg>
      );

    case 'trophy': // Gold Cup
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path d="M14 14H9C9 20.5 11.5 24 15.5 24" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M34 14H39C39 20.5 36.5 24 32.5 24" stroke="#18181B" strokeWidth="2.6" strokeLinecap="round" />
          <path
            d="M14 11H34V22C34 27.5 29.5 31 24 31C18.5 31 14 27.5 14 22V11Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M24 31V37" stroke="#18181B" strokeWidth="3.2" />
          <rect x="16" y="36" width="16" height="4.5" rx="2" fill="#F59E0B" stroke="#18181B" strokeWidth="2.4" />
        </svg>
      );

    default:
      return (
        <svg viewBox="0 0 48 48" fill="none" className="h-full w-full">
          <path
            d="M24 7L29.1 17.4L40.5 19.1L32.2 27.2L34.2 38.6L24 33.2L13.8 38.6L15.8 27.2L7.5 19.1L18.9 17.4L24 7Z"
            fill="#FACC15"
            stroke="#18181B"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function PlayerAvatar({
  avatarId,
  size = 'md',
  className = '',
}: {
  avatarId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const key = (avatarId || 'shield').trim().toLowerCase();
  const preset = PRESET_MAP.get(key) ?? AVATAR_PRESETS[0];

  const boxSize =
    size === 'xs'
      ? 'h-7 w-7 rounded-lg p-0.5'
      : size === 'sm'
        ? 'h-9 w-9 rounded-xl p-1'
        : size === 'lg'
          ? 'h-13 w-13 rounded-2xl p-1.5'
          : size === 'xl'
            ? 'h-20 w-20 rounded-2xl p-2'
            : 'h-10 w-10 rounded-xl p-1';

  return (
    <span
      className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden border-2 border-ink/20 shadow-[0_2px_0_0_rgba(24,24,27,0.18)] dark:border-white/20 ${boxSize} ${className}`}
      style={{ backgroundColor: preset.bg }}
      aria-label={preset.label}
      title={preset.label}
    >
      {/* Subtle glossy arcade highlight */}
      <span
        className="pointer-events-none absolute top-0.5 left-1.5 h-1.5 w-1/2 rounded-full bg-white/55"
        aria-hidden="true"
      />
      <BadgeArtwork id={preset.id} />
    </span>
  );
}
