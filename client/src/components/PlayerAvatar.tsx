import {
  Anchor,
  Atom,
  Compass,
  Cpu,
  Crown,
  Feather,
  Flame,
  Gem,
  Hexagon,
  Orbit,
  Rocket,
  Shield,
  Star,
  Target,
  Trophy,
  User,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { AVATAR_PRESETS } from '@quiz-platform/shared';

const ICON_MAP: Record<string, LucideIcon> = {
  shield: Shield,
  bolt: Zap,
  compass: Compass,
  crown: Crown,
  flame: Flame,
  gem: Gem,
  rocket: Rocket,
  target: Target,
  cpu: Cpu,
  atom: Atom,
  feather: Feather,
  anchor: Anchor,
  hexagon: Hexagon,
  star: Star,
  orbit: Orbit,
  trophy: Trophy,
};

const PRESET_MAP = new Map(AVATAR_PRESETS.map((p) => [p.id, p]));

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
  const Icon = ICON_MAP[key] ?? User;

  const boxSize =
    size === 'xs'
      ? 'h-6 w-6 rounded-md'
      : size === 'sm'
        ? 'h-8 w-8 rounded-lg'
        : size === 'lg'
          ? 'h-12 w-12 rounded-xl'
          : size === 'xl'
            ? 'h-16 w-16 rounded-2xl'
            : 'h-9 w-9 rounded-lg';

  const iconSize =
    size === 'xs'
      ? 'h-3.5 w-3.5'
      : size === 'sm'
        ? 'h-4 w-4'
        : size === 'lg'
          ? 'h-6 w-6'
          : size === 'xl'
            ? 'h-8 w-8'
            : 'h-4.5 w-4.5';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center border border-black/5 dark:border-white/10 ${boxSize} ${className}`}
      style={{ backgroundColor: preset.bg, color: preset.fg }}
      aria-label={preset.label}
      title={preset.label}
    >
      <Icon className={iconSize} strokeWidth={2.2} />
    </span>
  );
}
