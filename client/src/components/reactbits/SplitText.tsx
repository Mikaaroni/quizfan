import { motion } from 'framer-motion';

/**
 * React Bits — SplitText
 * Staggered kinetic word/character entrance animation with snappy spring physics.
 */
export function SplitText({
  text,
  className = '',
  mode = 'words',
  delay = 0.045,
}: {
  text: string;
  className?: string;
  mode?: 'words' | 'chars';
  delay?: number;
}) {
  const parts = mode === 'chars' ? Array.from(text) : text.split(' ');

  return (
    <span className={`inline-flex flex-wrap ${className}`} aria-label={text}>
      {parts.map((part, i) => (
        <motion.span
          key={`${part}-${i}`}
          initial={{ opacity: 0, y: 20, rotate: -2 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          transition={{
            type: 'spring',
            stiffness: 340,
            damping: 22,
            delay: i * delay,
          }}
          className={mode === 'words' ? 'mr-[0.26em] inline-block last:mr-0' : 'inline-block'}
          aria-hidden="true"
        >
          {part === ' ' ? '\u00A0' : part}
        </motion.span>
      ))}
    </span>
  );
}
