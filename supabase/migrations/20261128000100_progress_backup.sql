-- Phase 3 (optional): login-based progress backup with Supabase Auth.
-- Do NOT apply until login backup is being built. Each user can only see their own rows.

create table if not exists public.user_attempts (
  id               uuid primary key,
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  set_id           text,
  mode             text not null,
  title            text not null,
  question_ids     jsonb not null,
  started_at       timestamptz not null,
  finished_at      timestamptz,
  is_first_attempt boolean not null default true,
  duration_ms      int
);

create table if not exists public.user_responses (
  attempt_id     uuid not null references public.user_attempts(id) on delete cascade,
  user_id        uuid not null default auth.uid() references auth.users(id) on delete cascade,
  question_id    text not null,
  selected_key   text,
  key_at_answer  text,
  confidence     text,
  time_spent_ms  int,
  flagged        boolean not null default false,
  error_tag      text,
  answered_at    timestamptz,
  first_exposure boolean not null default false,
  primary key (attempt_id, question_id)
);

alter table public.user_attempts  enable row level security;
alter table public.user_responses enable row level security;
grant select, insert, update, delete on public.user_attempts, public.user_responses to authenticated;

create policy "own attempts" on public.user_attempts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own responses" on public.user_responses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
