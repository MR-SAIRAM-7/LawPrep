-- LawPrep content schema (Phase 2). Apply in the Supabase SQL editor or with the Supabase CLI.
-- Content is read-only for the app (anon key) and written only by tools/content (service-role key).

-- ===== CONTENT =====
create table if not exists public.exam_profiles (
  id         text primary key,
  version    int  not null default 1,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.question_sets (
  id              text primary key,
  title           text not null,
  kind            text not null check (kind in ('pyq_paper','mock','topic_set','current_affairs','reasoning','card_check')),
  section         text check (section in ('GK_MA','CURRENT_AFFAIRS','LAW_APTITUDE')),
  exam            text,
  year            int,
  level           text check (level in ('5Y','3Y')),
  shift           int,
  exam_profile_id text references public.exam_profiles(id),
  duration_min    int,
  question_count  int  not null,
  version         int  not null default 1,
  content_hash    text,
  status          text not null default 'draft' check (status in ('draft','published','retired')),
  release_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table if not exists public.questions (
  id               text primary key,               -- e.g. AP-2025-5Y-S1-Q045 (permanent, never reused)
  set_id           text not null references public.question_sets(id),
  position         int  not null,
  section          text not null,
  topic            text not null,
  subtopic         text,
  difficulty       text,
  question         jsonb not null,                 -- {"en": "...", "te": "..."}
  passage          jsonb,                          -- {"id": "...", "title": "...", "text": {"en": "...", "te": "..."}}
  match            jsonb,                          -- {"left": [{"en": ...}], "right": [{"en": ...}]}
  options          jsonb not null,                 -- [{"key":"A","text":{"en":"...","te":"..."}}, ...] (shown as 1-4)
  correct_key      text not null,
  explanation      jsonb,                          -- {"en": "...", "te": "..."}
  source           text,
  law_version_note text,
  review_status    text not null default 'draft',
  version          int  not null default 1,
  updated_at       timestamptz not null default now()
);
create index if not exists questions_set_position_idx on public.questions (set_id, position);

create table if not exists public.concept_cards (
  id           text primary key,
  version      int  not null default 1,
  content_hash text,
  status       text not null default 'published' check (status in ('draft','published','retired')),
  data         jsonb not null,                     -- full card, validated by src/domain/content/schema.ts
  updated_at   timestamptz not null default now()
);

create table if not exists public.announcements (
  id         bigint generated always as identity primary key,
  title      text not null,
  body       text,
  link       text,
  publish_at timestamptz not null default now(),
  expires_at timestamptz
);

-- "Report a problem" from the app (Phase 2): insert-only, small, no personal data.
create table if not exists public.content_reports (
  id          bigint generated always as identity primary key,
  question_id text not null check (char_length(question_id) <= 64),
  reason      text not null check (reason in ('wrong_answer','typo','unclear','outdated','telugu','other')),
  note        text check (char_length(note) <= 500),
  app_version text check (char_length(app_version) <= 32),
  created_at  timestamptz not null default now()
);

-- Keep updated_at fresh.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_touch on public.exam_profiles;
create trigger trg_profiles_touch before update on public.exam_profiles for each row execute function public.touch_updated_at();
drop trigger if exists trg_sets_touch on public.question_sets;
create trigger trg_sets_touch before update on public.question_sets for each row execute function public.touch_updated_at();
drop trigger if exists trg_questions_touch on public.questions;
create trigger trg_questions_touch before update on public.questions for each row execute function public.touch_updated_at();
drop trigger if exists trg_cards_touch on public.concept_cards;
create trigger trg_cards_touch before update on public.concept_cards for each row execute function public.touch_updated_at();

-- ===== ROW LEVEL SECURITY =====
alter table public.exam_profiles   enable row level security;
alter table public.question_sets   enable row level security;
alter table public.questions       enable row level security;
alter table public.concept_cards   enable row level security;
alter table public.announcements   enable row level security;
alter table public.content_reports enable row level security;

grant select on public.exam_profiles, public.question_sets, public.questions, public.concept_cards, public.announcements
  to anon, authenticated;
grant insert on public.content_reports to anon, authenticated;

drop policy if exists "read profiles" on public.exam_profiles;
create policy "read profiles" on public.exam_profiles for select to anon, authenticated using (true);

-- Drafts and future-dated sets stay invisible until release.
drop policy if exists "read released sets" on public.question_sets;
create policy "read released sets" on public.question_sets for select to anon, authenticated
  using (status in ('published','retired') and release_at <= now());

drop policy if exists "read questions of released sets" on public.questions;
create policy "read questions of released sets" on public.questions for select to anon, authenticated
  using (exists (
    select 1 from public.question_sets s
    where s.id = questions.set_id and s.status in ('published','retired') and s.release_at <= now()
  ));

drop policy if exists "read published cards" on public.concept_cards;
create policy "read published cards" on public.concept_cards for select to anon, authenticated
  using (status in ('published','retired'));

drop policy if exists "read live announcements" on public.announcements;
create policy "read live announcements" on public.announcements for select to anon, authenticated
  using (publish_at <= now() and (expires_at is null or expires_at > now()));

drop policy if exists "submit reports" on public.content_reports;
create policy "submit reports" on public.content_reports for insert to anon, authenticated with check (true);
-- No select policy: reports are readable only with the service-role key (dashboard).

-- Test before relying on it: with the anon key, drafts, future sets and reports must NOT be returned.
