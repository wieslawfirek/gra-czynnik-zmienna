-- Dedicated tables; no changes to existing applications. All access is through
-- the Edge Function, which validates separate hashed teacher and pupil tokens.
create table public.czynnik_sessions (
 id uuid primary key default gen_random_uuid(),
 code text not null unique,
 class_name text not null check (length(class_name) between 1 and 80),
 teacher_hash text not null,
 closed boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.czynnik_players (
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references public.czynnik_sessions(id) on delete cascade,
 name text not null check(length(name) between 1 and 60),
 token_hash text not null,
 created_at timestamptz not null default now()
);
create index czynnik_players_session_idx on public.czynnik_players(session_id);
create table public.czynnik_attempts (
 player_id uuid not null references public.czynnik_players(id) on delete cascade,
 run_id uuid not null,
 result jsonb not null,
 updated_at timestamptz not null default now(),
 primary key(player_id,run_id)
);
alter table public.czynnik_sessions enable row level security;
alter table public.czynnik_players enable row level security;
alter table public.czynnik_attempts enable row level security;
revoke all on public.czynnik_sessions,public.czynnik_players,public.czynnik_attempts from anon,authenticated;
grant all on public.czynnik_sessions,public.czynnik_players,public.czynnik_attempts to service_role;
