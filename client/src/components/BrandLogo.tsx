import { APP_NAME, APP_SUBTITLE } from '@quiz-platform/shared';

export function BrandLogo({
  showSubtitle = true,
  size = 'md',
}: {
  showSubtitle?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const markSize = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-12 w-12' : 'h-10 w-10';
  const titleSize = size === 'sm' ? 'text-lg' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <div className="group inline-flex items-center gap-2.5 select-none">
      <div
        className={`${markSize} btn-arcade flex shrink-0 items-center justify-center rounded-xl border-2 border-ink/15 bg-accent text-white transition-transform group-hover:-rotate-6 dark:border-white/15`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" fill="none" className="h-5 w-5">
          <rect
            x="4.5"
            y="4.5"
            width="14"
            height="14"
            rx="3.5"
            stroke="currentColor"
            strokeWidth="2.8"
          />
          <path
            d="M14.5 14.5L21 21"
            stroke="currentColor"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M21 8H27.5M21 14H26"
            stroke="#FDE047"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="24.5" cy="24.5" r="2.9" fill="#FDE047" />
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
