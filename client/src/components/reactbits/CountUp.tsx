import { useEffect, useRef, useState } from 'react';

/**
 * React Bits — CountUp
 * Smooth ease-out animated counter for live scores, telemetry, and point rewards.
 */
export function CountUp({
  to,
  from = 0,
  duration = 650,
  prefix = '',
  suffix = '',
  className = '',
}: {
  to: number;
  from?: number;
  duration?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}) {
  const [value, setValue] = useState(from);
  const prevTargetRef = useRef(from);

  useEffect(() => {
    const startVal = prevTargetRef.current;
    prevTargetRef.current = to;

    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || duration <= 0) {
      setValue(to);
      return;
    }

    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(startVal + (to - startVal) * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [to, duration]);

  return (
    <span className={`tabular-nums ${className}`}>
      {prefix}
      {value.toLocaleString()}
      {suffix}
    </span>
  );
}
