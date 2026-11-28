# Changelog

## 0.1.0 — 2026-11-28

Project setup (Phase 0).

- Plan v2 (`docs/PLAN.md`), architecture and content guides.
- Expo SDK 58 app with native tabs: Home, Learn, Practice, Mocks, Progress; plus test, result, review, topic, concept card, revision and settings screens.
- Offline SQLite database (Drizzle migrations), bundled starter pack, autosaving test engine with deadline-based timer and resume.
- Pure, unit-tested domain logic: scoring, timer, palette, pacing, analytics, Leitner revision, XP ledger, streaks, levels, badges, mastery tiers, question selection.
- Supabase content sync and SQL schema with Row Level Security.
- Content tooling: validate, build seed, upload; sample content (33 questions, 6 cards).
- CI: type check, lint, tests, content validation, seed freshness.
