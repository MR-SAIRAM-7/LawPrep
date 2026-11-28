# Changelog

## 1.0.0 — 2026-11-28

TG LAWCET only, with content that arrives automatically.

- **Backend (`server/`)** for Render: Fastify + Postgres API that the app syncs from, an admin page at `/admin`, problem reports, push-token registration, and `render.yaml` for one-click deployment. Replaces Supabase.
- **Automatic content:** every morning the backend writes TG LAWCET practice sets, concept cards with quick checks, and study notes, plus a full 120-question model paper on Sundays (30 + 30 + 60, 10 passage questions, 90 minutes). Every question passes the shared schema, QA rules, a duplicate check and a blind second-pass answer check. Current affairs are written from news feeds (PIB, The Hindu national and Telangana, Indian Express) and cite their source. Runs are idempotent and logged.
- **Previous-year papers first:** PYQ CSV import on the admin page (official key), AI-written explanations against the official key, PYQ papers first on Mocks, PYQ-only practice and a Home PYQ drill. The generator follows the PYQ topic mix (a TG blueprint estimate until papers are uploaded) and uses PYQs as style examples.
- **App:** syncs from the backend (`EXPO_PUBLIC_API_URL`); study notes (new screen and SQLite table); "AI-written · auto-checked" and "Previous-year question" labels; Report a problem (queued offline); "new content" push notifications.
- **TG only:** the AP profile and exam picker were removed; new `TELANGANA` (Telangana GK) topic.
- Content tooling: study notes in `content/materials/`; `content:upload` now uploads to the backend.
- CI: backend tests against Postgres; scheduled GitHub Actions workflow that triggers the daily plan.

## 0.2.0 — 2026-11-28

Matched the app to the official TG LAWCET-2026 documents.

- Options are shown numbered 1–4 (from the exam profile); content tools accept official keys written as 1–4.
- Passage-based questions (`content/passages.yaml`, `passage_id`) with a collapsible passage card.
- Matching-items questions (List I / List II) with a two-column table.
- "English + Telugu together" content mode, like the printed paper; the in-test language button cycles EN → తె → both.
- TG confirmed as the target exam; plan and content guide updated with the official facts. Part A reasoning tags marked provisional until past papers are tagged.
- SQLite migration `0001_passages_and_matching`; Supabase `questions` gains `passage` and `match` columns.

## 0.1.0 — 2026-11-28

Project setup (Phase 0).

- Plan v2 (`docs/PLAN.md`), architecture and content guides.
- Expo SDK 58 app with native tabs: Home, Learn, Practice, Mocks, Progress; plus test, result, review, topic, concept card, revision and settings screens.
- Offline SQLite database (Drizzle migrations), bundled starter pack, autosaving test engine with deadline-based timer and resume.
- Pure, unit-tested domain logic: scoring, timer, palette, pacing, analytics, Leitner revision, XP ledger, streaks, levels, badges, mastery tiers, question selection.
- Supabase content sync and SQL schema with Row Level Security.
- Content tooling: validate, build seed, upload; sample content (33 questions, 6 cards).
- CI: type check, lint, tests, content validation, seed freshness.
