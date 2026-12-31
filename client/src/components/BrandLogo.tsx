import { APP_NAME, APP_SUBTITLE } from '@quiz-platform/shared';

export function BrandLogo({
  showSubtitle = true,
  size = 'md',
}: {
  showSubtitle?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const markSize = size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-11 w-11' : 'h-9 w-9';
  const titleSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div
        className={`${markSize} flex shrink-0 items-center justify-center rounded-lg bg-accent text-white`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 32 32" fill="none" className="h-5 w-5">
          <rect
            x="4.5"
            y="4.5"
            width="14"
            height="14"
            rx="3"
            stroke="currentColor"
            strokeWidth="2.6"
          />
          <path
            d="M14.5 14.5L21 21"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M21 8H27.5M21 14H26"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="24.5" cy="24.5" r="2.75" fill="currentColor" />
        </svg>
      </div>
      <div className="flex flex-col leading-none">
        <span className={`${titleSize} font-extrabold tracking-tight text-ink`}>
          {APP_NAME}
        </span>
        {showSubtitle && (
          <span className="mt-0.5 text-[11px] font-medium tracking-wide text-ink-muted">
            {APP_SUBTITLE}
          </span>
        )}
      </div>
    </div>
  );
}
