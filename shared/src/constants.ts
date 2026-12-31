export const APP_NAME = 'QUIZFAN';
export const APP_SUBTITLE = 'Quiz System by irfan';
export const APP_FULL_TITLE = 'QUIZFAN - Quiz System by irfan';

export const TIMER_PRESETS = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;

export const OPTION_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;

export interface AvatarPreset {
  id: string;
  label: string;
  tagline: string;
  bg: string;
  fg: string;
}

export const AVATAR_PRESETS: readonly AvatarPreset[] = [
  { id: 'shield', label: 'Cool Shades', tagline: 'Calm under countdown pressure', bg: '#DBEAFE', fg: '#1D4ED8' },
  { id: 'bolt', label: 'Hyper Punk', tagline: 'Fastest finger on the buzzer', bg: '#FEF3C7', fg: '#D97706' },
  { id: 'compass', label: 'Astro Kid', tagline: 'Head in the stars, eyes on #1', bg: '#E0F2FE', fg: '#0284C7' },
  { id: 'crown', label: 'Royal Boss', tagline: 'Expects nothing less than first', bg: '#FEF9C3', fg: '#CA8A04' },
  { id: 'flame', label: 'Blaze Fox', tagline: 'Clever, sneaky, streak hunter', bg: '#FFEDD5', fg: '#EA580C' },
  { id: 'gem', label: 'Chill Froggo', tagline: 'Unbothered trivia zen master', bg: '#DCFCE7', fg: '#15803D' },
  { id: 'rocket', label: 'Turbo Cat', tagline: 'Speed-bonus collector', bg: '#FFEDD5', fg: '#FF4D2D' },
  { id: 'target', label: 'Nerd Genius', tagline: 'Walking trivia encyclopedia', bg: '#FCE7F3', fg: '#DB2777' },
  { id: 'cpu', label: 'Bleep Bot', tagline: '100% logic, 0% hesitation', bg: '#E0E7FF', fg: '#4338CA' },
  { id: 'atom', label: 'Mad Scientist', tagline: 'Wild guesses that somehow work', bg: '#CCFBF1', fg: '#0D9488' },
  { id: 'feather', label: 'Cozy Bear', tagline: 'Friendly vibes, fierce scores', bg: '#FEF3C7', fg: '#B45309' },
  { id: 'anchor', label: 'Pirate Capn', tagline: 'Here to steal the podium', bg: '#FFE4E6', fg: '#E11D48' },
  { id: 'hexagon', label: 'Shadow Ninja', tagline: 'Silent climber to the top 10', bg: '#E2E8F0', fg: '#334155' },
  { id: 'star', label: 'Pop Star', tagline: 'Built for the spotlight stage', bg: '#FCE7F3', fg: '#BE185D' },
  { id: 'orbit', label: 'Alien Buddy', tagline: 'Knowledge from another galaxy', bg: '#CCFBF1', fg: '#0F766E' },
  { id: 'trophy', label: 'Dino Champ', tagline: 'Big roar, bigger combo streak', bg: '#DCFCE7', fg: '#16A34A' },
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
