-- Auth security hardening columns for public.users
-- Supports per-account brute-force lockout, immediate session revocation, and login telemetry

alter table public.users
  add column if not exists failed_login_attempts integer not null default 0,
  add column if not exists locked_until timestamptz,
  add column if not exists token_version integer not null default 1,
  add column if not exists last_login_at timestamptz;
