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
  { id: 'shield', label: 'Blaze Fox', bg: '#FFEDD5', fg: '#EA580C' },
  { id: 'bolt', label: 'Turbo Bolt', bg: '#FEF3C7', fg: '#D97706' },
  { id: 'compass', label: 'Astro Bot', bg: '#DBEAFE', fg: '#2563EB' },
  { id: 'crown', label: 'Quiz King', bg: '#FEF9C3', fg: '#CA8A04' },
  { id: 'flame', label: 'Hot Streak', bg: '#FEE2E2', fg: '#DC2626' },
  { id: 'gem', label: 'Prism Gem', bg: '#CFFAFE', fg: '#0891B2' },
  { id: 'rocket', label: 'Turbo Rocket', bg: '#FFEDD5', fg: '#FF4D2D' },
  { id: 'target', label: 'Bullseye', bg: '#FCE7F3', fg: '#DB2777' },
  { id: 'cpu', label: 'Pixel Cat', bg: '#F3E8FF', fg: '#7E22CE' },
  { id: 'atom', label: 'Cosmic Orb', bg: '#CCFBF1', fg: '#0D9488' },
  { id: 'feather', label: 'Night Owl', bg: '#E0E7FF', fg: '#4338CA' },
  { id: 'anchor', label: 'Octo Pop', bg: '#FFE4E6', fg: '#E11D48' },
  { id: 'hexagon', label: 'Mini Dino', bg: '#DCFCE7', fg: '#16A34A' },
  { id: 'star', label: 'Super Star', bg: '#FEF3C7', fg: '#EA580C' },
  { id: 'orbit', label: 'Ring Planet', bg: '#E0F2FE', fg: '#0284C7' },
  { id: 'trophy', label: 'Gold Cup', bg: '#FEF9C3', fg: '#B45309' },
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
