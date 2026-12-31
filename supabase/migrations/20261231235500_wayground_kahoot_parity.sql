-- QUIZFAN Wayground & Kahoot Parity Upgrade
-- Additive columns for Self-Paced mode, Accuracy tracking, Rank Climb,
-- Server-Authoritative Power-Ups, Redemption Question, and Hands-Free Autoplay.

alter table public.game_sessions
  add column if not exists phase_ends_at timestamptz;

alter table public.participants
  add column if not exists current_question_index integer not null default 0,
  add column if not exists correct_count integer not null default 0,
  add column if not exists answered_count integer not null default 0,
  add column if not exists prev_rank integer not null default 0,
  add column if not exists powerups jsonb not null default '[]'::jsonb,
  add column if not exists active_powerup text,
  add column if not exists redemption_used boolean not null default false,
  add column if not exists finished_at timestamptz;

comment on column public.game_sessions.phase_ends_at is
  'Wall-clock deadline for hands-free Autoplay transitions (ANSWER_REVEALED -> LEADERBOARD -> next question).';
comment on column public.participants.current_question_index is
  'Per-participant question cursor used in SELF_PACED and PRACTICE modes.';
comment on column public.participants.powerups is
  'JSON array of earned PowerUpKind slugs currently in player inventory.';
