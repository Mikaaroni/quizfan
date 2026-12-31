export const APP_NAME = 'QUIZFAN';
export const APP_SUBTITLE = 'Quiz System by irfan';
export const APP_FULL_TITLE = 'QUIZFAN - Quiz System by irfan';

export const TIMER_PRESETS = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;

export const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export interface AvatarPreset {
  id: string;
  label: string;
  bg: string;
  fg: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'shield', label: 'Shield', bg: '#DBEAFE', fg: '#1D4ED8' },
  { id: 'bolt', label: 'Bolt', bg: '#FEF3C7', fg: '#B45309' },
  { id: 'compass', label: 'Compass', bg: '#CCFBF1', fg: '#0F766E' },
  { id: 'crown', label: 'Crown', bg: '#FEF9C3', fg: '#A16207' },
  { id: 'flame', label: 'Flame', bg: '#FEE2E2', fg: '#B91C1C' },
  { id: 'gem', label: 'Gem', bg: '#E0F2FE', fg: '#0369A1' },
  { id: 'rocket', label: 'Rocket', bg: '#FFEDD5', fg: '#C2410C' },
  { id: 'target', label: 'Target', bg: '#FCE7F3', fg: '#BE185D' },
  { id: 'cpu', label: 'Processor', bg: '#E2E8F0', fg: '#334155' },
  { id: 'atom', label: 'Atom', bg: '#CFFAFE', fg: '#0E7490' },
  { id: 'feather', label: 'Feather', bg: '#DCFCE7', fg: '#15803D' },
  { id: 'anchor', label: 'Anchor', bg: '#E0E7FF', fg: '#3730A3' },
  { id: 'hexagon', label: 'Hexagon', bg: '#F3F4F6', fg: '#1F2937' },
  { id: 'star', label: 'Star', bg: '#FEF3C7', fg: '#92400E' },
  { id: 'orbit', label: 'Orbit', bg: '#D1FAE5', fg: '#047857' },
  { id: 'trophy', label: 'Trophy', bg: '#FEE2E2', fg: '#991B1B' },
] as const;

export const AVATAR_OPTIONS = AVATAR_PRESETS.map((p) => p.id) as readonly string[];

export const OPTION_COLORS = [
  '#DC2626', // Crimson
  '#1D4ED8', // Cobalt
  '#B45309', // Amber
  '#047857', // Emerald
  '#0F766E', // Teal
  '#4338CA', // Indigo
] as const;

export const DEFAULT_TEAMS = [
  { name: 'Crimson Squad', color: '#DC2626' },
  { name: 'Cobalt Unit', color: '#1D4ED8' },
  { name: 'Emerald Division', color: '#047857' },
  { name: 'Amber Crew', color: '#B45309' },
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
    points = Math.round(params.basePoints * (0.5 + 0.5 * timeRatio));
  }

  const streakBonus = Math.min(params.streak, 5) * 50;
  return points + streakBonus;
}
