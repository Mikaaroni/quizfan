import { APP_NAME, APP_SUBTITLE } from '@quiz-platform/shared';

export function BrandLogo({
  showSubtitle = true,
  size = 'md',
}: {
  showSubtitle?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const markSize = size === 'sm' ? 'h-10 w-10' : size === 'lg' ? 'h-14 w-14' : 'h-11 w-11';
  const titleSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="group inline-flex items-center gap-2.5 select-none">
      <div
        className={`${markSize} relative shrink-0 transition-transform duration-200 group-hover:-rotate-6 group-hover:scale-105`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 64 64" fill="none" className="h-full w-full drop-shadow-xs">
          {/* Arcade 3D Sticker Lip */}
          <rect x="4" y="7" width="56" height="54" rx="15" fill="#18181B" />
          {/* Tangerine Badge Body */}
          <rect
            x="4"
            y="3"
            width="56"
            height="54"
            rx="15"
            fill="#FF4D2D"
            stroke="#18181B"
            strokeWidth="2.8"
          />
          {/* Glossy Shine Pill */}
          <rect x="11" y="8" width="16" height="3.8" rx="1.9" fill="#FFFFFF" opacity="0.4" />
          <circle cx="30.5" cy="9.9" r="1.9" fill="#FFFFFF" opacity="0.4" />
          {/* Teal Pop Accent Dot */}
          <circle cx="51" cy="13" r="3.4" fill="#14B8A6" stroke="#18181B" strokeWidth="1.6" />

          {/* Bold 'Q' Ring */}
          <circle cx="22.5" cy="30.5" r="10.5" stroke="#18181B" strokeWidth="6.5" />
          <circle cx="22" cy="29.5" r="10.5" stroke="#FFFBF5" strokeWidth="4.8" />
          {/* Playful Gold Lightning Q-Tail */}
          <path
            d="M25.5 33.5L32.5 40.5L29.5 42.5L34.5 47.5"
            stroke="#18181B"
            strokeWidth="5.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M25.5 33.5L32.5 40.5L29.5 42.5L34.5 47.5"
            stroke="#FDE047"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Bold 'F' Monogram */}
          <path
            d="M41.5 42.5V20H53M41.5 30.5H50.5"
            stroke="#18181B"
            strokeWidth="6.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M41 41.5V19H52.5M41 29.5H50"
            stroke="#FDE047"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`font-display ${titleSize} font-extrabold tracking-tight text-ink`}>
          {APP_NAME}
        </span>
        {showSubtitle && (
          <span className="mt-0.5 text-[11px] font-semibold tracking-wide text-ink-muted">
            {APP_SUBTITLE}
          </span>
        )}
      </div>
    </div>
  );
}
