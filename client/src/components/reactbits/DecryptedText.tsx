import { useEffect, useState } from 'react';

const DEFAULT_CHARS = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * React Bits — DecryptedText
 * Scramble-to-reveal display for live Game PINs and high-energy labels.
 */
export function DecryptedText({
  text,
  className = '',
  characters = DEFAULT_CHARS,
  speed = 35,
}: {
  text: string;
  className?: string;
  characters?: string;
  speed?: number;
}) {
  const [display, setDisplay] = useState(text);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(text);
      return;
    }

    let step = 0;
    const totalSteps = text.length * 3;
    const interval = window.setInterval(() => {
      step++;
      const lockedCount = Math.floor(step / 3);
      const next = text
        .split('')
        .map((ch, idx) => {
          if (ch === ' ' || idx < lockedCount) return ch;
          return characters[Math.floor(Math.random() * characters.length)];
        })
        .join('');
      setDisplay(next);

      if (step >= totalSteps) {
        setDisplay(text);
        window.clearInterval(interval);
      }
    }, speed);

    return () => window.clearInterval(interval);
  }, [text, characters, speed]);

  return <span className={className}>{display}</span>;
}
