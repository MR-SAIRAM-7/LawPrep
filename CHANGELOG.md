# Changelog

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
