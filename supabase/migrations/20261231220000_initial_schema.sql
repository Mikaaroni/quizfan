-- QuizFun Initial PostgreSQL Schema & Storage Setup for Supabase
-- Replaces Firebase Cloud Firestore + local disk uploads

create extension if not exists "pgcrypto";

-- ============================================================================
-- 1. USERS
-- ============================================================================
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  display_name text not null,
  role text not null default 'HOST' check (role in ('HOST', 'ADMIN')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists users_email_lower_uidx on public.users (lower(email));

-- ============================================================================
-- 2. QUIZZES
-- ============================================================================
create table if not exists public.quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  description text not null default '',
  category text not null default 'General Knowledge',
  cover_image_url text,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists quizzes_owner_id_idx on public.quizzes (owner_id);
create index if not exists quizzes_updated_at_idx on public.quizzes (updated_at desc);

-- ============================================================================
-- 3. QUESTIONS
-- ============================================================================
create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  order_index integer not null default 0,
  type text not null check (type in ('MCQ_SINGLE', 'MCQ_MULTI', 'TRUE_FALSE', 'SHORT_ANSWER', 'IMAGE', 'VIDEO')),
  title text not null,
  media_url text,
  media_type text not null default 'NONE' check (media_type in ('NONE', 'IMAGE', 'VIDEO')),
  time_limit_sec integer,
  points integer not null default 1000,
  explanation text,
  accepted_answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_quiz_order_idx on public.questions (quiz_id, order_index);

-- ============================================================================
-- 4. ANSWER OPTIONS
-- ============================================================================
create table if not exists public.answer_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions(id) on delete cascade,
  order_index integer not null default 0,
  text text not null,
  color text not null,
  is_correct boolean not null default false
);

create index if not exists answer_options_question_order_idx on public.answer_options (question_id, order_index);

-- ============================================================================
-- 5. GAME SESSIONS (Serverless Authoritative State & Timer)
-- ============================================================================
create table if not exists public.game_sessions (
  id uuid primary key default gen_random_uuid(),
  game_pin text not null unique,
  quiz_id uuid not null references public.quizzes(id) on delete cascade,
  host_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'LOBBY' check (status in ('LOBBY', 'ACTIVE', 'PAUSED', 'FINISHED', 'CANCELLED')),
  phase text not null default 'LOBBY' check (
    phase in (
      'LOBBY',
      'COUNTDOWN',
      'QUESTION_ACTIVE',
      'PAUSED',
      'QUESTION_ENDED',
      'ANSWER_REVEALED',
      'LEADERBOARD',
      'FINISHED'
    )
  ),
  current_question_index integer not null default 0,
  is_lobby_locked boolean not null default false,
  is_review_mode boolean not null default false,
  settings jsonb not null default '{}'::jsonb,
  question_order jsonb not null default '[]'::jsonb,
  option_order_map jsonb not null default '{}'::jsonb,
  timer_enabled boolean not null default true,
  timer_duration_ms integer not null default 20000,
  timer_remaining_ms integer not null default 20000,
  timer_is_running boolean not null default false,
  timer_is_paused boolean not null default false,
  timer_started_at timestamptz,
  timer_ends_at timestamptz,
  countdown_ends_at timestamptz,
  history jsonb,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_sessions_host_id_idx on public.game_sessions (host_id);
create index if not exists game_sessions_quiz_id_idx on public.game_sessions (quiz_id);
create index if not exists game_sessions_created_at_idx on public.game_sessions (created_at desc);

-- ============================================================================
-- 6. TEAMS
-- ============================================================================
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  name text not null,
  color text not null,
  total_score integer not null default 0
);

create index if not exists teams_session_id_idx on public.teams (session_id);

-- ============================================================================
-- 7. PARTICIPANTS
-- ============================================================================
create table if not exists public.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  team_id uuid references public.teams(id) on delete set null,
  nickname text not null,
  avatar text not null,
  reconnect_token text not null unique,
  approval_status text not null default 'APPROVED' check (approval_status in ('PENDING', 'APPROVED', 'REJECTED')),
  connection_status text not null default 'CONNECTED' check (connection_status in ('CONNECTED', 'DISCONNECTED')),
  is_blocked boolean not null default false,
  is_muted boolean not null default false,
  is_disqualified boolean not null default false,
  score integer not null default 0,
  streak integer not null default 0,
  last_delta integer not null default 0,
  joined_at timestamptz not null default now()
);

create unique index if not exists participants_session_nickname_lower_uidx
  on public.participants (session_id, lower(nickname));
create index if not exists participants_session_id_idx on public.participants (session_id);

-- ============================================================================
-- 8. PARTICIPANT ANSWERS
-- ============================================================================
create table if not exists public.participant_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.game_sessions(id) on delete cascade,
  participant_id uuid not null references public.participants(id) on delete cascade,
  question_id uuid not null references public.questions(id) on delete cascade,
  selected_option_ids jsonb not null default '[]'::jsonb,
  text_answer text,
  is_correct boolean not null default false,
  points_awarded integer not null default 0,
  response_time_ms integer not null default 0,
  submitted_at timestamptz not null default now(),
  constraint participant_answers_unique_submission unique (session_id, participant_id, question_id)
);

create index if not exists participant_answers_session_question_idx
  on public.participant_answers (session_id, question_id);
create index if not exists participant_answers_participant_idx
  on public.participant_answers (participant_id);

-- ============================================================================
-- 9. UPDATED_AT TRIGGER
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_quizzes_updated_at on public.quizzes;
create trigger trg_quizzes_updated_at before update on public.quizzes
  for each row execute function public.set_updated_at();

drop trigger if exists trg_questions_updated_at on public.questions;
create trigger trg_questions_updated_at before update on public.questions
  for each row execute function public.set_updated_at();

drop trigger if exists trg_game_sessions_updated_at on public.game_sessions;
create trigger trg_game_sessions_updated_at before update on public.game_sessions
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 10. ROW LEVEL SECURITY (Deny direct anon/authenticated PostgREST access)
-- All application reads/writes go through the authoritative Vercel API using
-- the service_role key so password hashes & answer_options.is_correct never leak.
-- ============================================================================
alter table public.users enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.answer_options enable row level security;
alter table public.game_sessions enable row level security;
alter table public.teams enable row level security;
alter table public.participants enable row level security;
alter table public.participant_answers enable row level security;

-- ============================================================================
-- 11. SUPABASE STORAGE BUCKET FOR QUIZ MEDIA
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'quiz-media',
  'quiz-media',
  true,
  26214400,
  array['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public read quiz media" on storage.objects;
create policy "Public read quiz media"
  on storage.objects
  for select
  to public
  using (bucket_id = 'quiz-media');
