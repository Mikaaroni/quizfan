export const TIMER_PRESETS = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;

export const AVATAR_OPTIONS = [
  '🦊', '🐼', '🦁', '🐸', '🐙', '🦄', '🐝', '🦉',
  '🐯', '🐧', '🐨', '🦋', '🐬', '🦖', '🚀', '⚡',
] as const;

export const OPTION_COLORS = [
  '#E21B3C', // Red
  '#1368CE', // Blue
  '#D89E00', // Amber/Yellow
  '#26890C', // Green
  '#8B5CF6', // Purple
  '#EC4899', // Pink
] as const;

export const DEFAULT_TEAMS = [
  { name: 'Crimson Titans', color: '#E21B3C' },
  { name: 'Cobalt Wolves', color: '#1368CE' },
  { name: 'Emerald Hawks', color: '#26890C' },
  { name: 'Solar Phoenix', color: '#D89E00' },
] as const;

export const QUIZ_CATEGORIES = [
  'General Knowledge',
  'Science & Tech',
  'History',
  'Geography',
  'Pop Culture',
  'Sports',
  'Mathematics',
  'Literature',
  'Custom',
] as const;

/**
 * Calculate score for a correct answer.
 * When speedScoring is true, awards between 50% and 100% of basePoints based on response speed.
 * Includes a modest streak bonus (+50 per consecutive correct answer, capped at +250).
 */
export function calculateScore(params: {
  basePoints: number;
  isCorrect: boolean;
  speedScoring: boolean;
  timeLimitMs: number | null;
  responseTimeMs: number;
  streak: number;
}): number {
  if (!params.isCorrect) return 0;

  let points = params.basePoints;
  if (params.speedScoring && params.timeLimitMs && params.timeLimitMs > 0) {
    const clampedResponse = Math.max(0, Math.min(params.responseTimeMs, params.timeLimitMs));
    const timeRatio = 1 - clampedResponse / params.timeLimitMs;
    // 50% base for correctness + up to 50% for speed
    points = Math.round(params.basePoints * (0.5 + 0.5 * timeRatio));
  }

  const streakBonus = Math.min(params.streak, 5) * 50;
  return points + streakBonus;
}
