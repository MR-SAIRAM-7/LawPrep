# Changelog

## Unreleased

A calmer, more legible interface, and a choice of light or dark.

- **Appearance:** Settings → Appearance offers System, Light or Dark. The choice is saved and also applies to native UI (switches, alerts, keyboard, tab bar). Dark mode is graphite instead of navy.
- **New look:** grey, paper-toned neutrals with one blue-black ink accent for the action, the selection and the key figure; green and red only mean right and wrong. Weights are 400/500, with Source Serif 4 for large headlines and figures only.
- **Home:** the countdown to exam day is the headline; today's goal is a row of answer-sheet squares, one per question, and the streak week uses the same squares.
- **Concept cards:** "Remember this" is set as a margin note in the reading serif; metadata (subtopic, sample, AI-written, law date) is one quiet line instead of a row of pills.
- **Tests:** option keys are squares like the CBT paper; the bottom bar fits narrow phones (Previous is an icon button); no emoji in the "in a row" note.
- Lists in cards have hairline separators; section titles sit with the group they name; charts use the ink accent, with red only for weak areas.
- The splash screen is graphite in dark mode (needs a new build).

A clearer path through each day's study.

- **Today's plan on Home:** one ordered list (revise what is due → daily challenge → read one concept card → answer the day's questions), each step ticked off as an answer-sheet square, with the next step as the one button. Replaces the separate goal card, "Today" list and next-step button. "More practice" groups the weakest topic, wrong answers and the PYQ drill.
- **Learn:** "Continue reading" opens the next unread card in the order Learn lists them, with how far through the deck you are; each topic shows its cards as small squares; cards marked "Revisit later" are listed at the top.
- **Topic:** a mastery card says the tier and exactly what the next one still needs (new questions, accuracy, separate days, delayed retention). Reading comes first ("Read the next card"), practice second.
- **Concept card:** "Card 2 of 6" with the topic's cards as squares; the next card's full title instead of a cut-off button; "How well do you know this?" (Know it well / Revisit later / New to me) now feeds the revisit list.
- **Tests:** the answer sheet fills in under the top bar (green and red in practice, answered and marked in mocks); practice uses one button that reads Skip, Check answer, then Next; confidence is asked inline; feedback rises into view, scrolls to itself and shows the linked card's "Remember this" line. Each question opens at the top.
- **Result:** the answer sheet under the score, Review and Retry right after it; weak topics open their topic.
- **Revision:** the queue shown by box (1, 3, 7, 14 days) and the day the next questions come back.
- **Progress:** the confidence card only lists findings that exist.
- Copy: buttons say what they do ("Read the card", "Retry 3 wrong answers"), no dash asides, singular forms where they were wrong.

## 1.2.1 — 2026-11-29

Production hardening before the first public release.

- **App:** a crash while rendering now shows a "Something went wrong · Try again" screen instead of a blank screen or a stuck splash; saved progress is untouched.
- **App:** the Android build no longer asks for storage or draw-over-other-apps permissions it never used (`android.blockedPermissions`).
- **App:** with push turned on, the phone re-registers its push token on every start, so notifications keep working after Expo rotates a token or the server's device list is reset. It never prompts for permission.
- **App:** a problem report the server rejects for good (e.g. invalid) is dropped instead of being retried on every sync; offline, timed-out and rate-limited reports are still retried.
- **Backend:** an unknown time zone is rejected on the Settings tab and in `GENERATION_TIMEZONE`. Before, a typo saved fine and then stopped the scheduler and every run.
- **Backend:** `/health/ready` is exempt from rate limiting, so Render's health checks never see a 429; logs redact every model API key, the Expo token and the database URL.
- **Admin page:** validation errors name the field and the problem instead of only "Invalid request".
- Backend version 1.2.1.

## 1.2.0 — 2026-11-28

Learning that feels rewarding, without rewarding time spent.

- **Rewards after every session:** XP gained (by reason), level progress, whether today now counts toward the streak, and any achievement just unlocked. Stored with the attempt, so reopening a result shows the same card.
- **Achievements:** 16 earned only by learning (questions answered, streak length, cards read and checked, revision cleared, daily challenges, papers, PYQ papers, topics mastered), each with progress. New Achievements screen with level, streak week, rest days and "next up".
- **Home redesign:** daily-goal ring, streak week, +XP today and a single next step (revision → today's challenge → practise your weakest topic); "New for you" lists a new model paper and unread cards.
- **Learn flow:** "Next card" goes straight to the next unread card, then to the next topic; reading or passing a quick check celebrates any achievement on the spot.
- **Practice:** "N in a row" on correct answers; haptic feedback for right and wrong answers.
- The whole game layer still switches off in Settings; learning is always recorded.
- "Not available" screen when a link points at withdrawn content; `npm run web` browser preview.
- Backend version 1.2.0 (reported by `/health`).

## 1.1.0 — 2026-11-28

Nothing about the content is hard-coded any more.

- **Admin-page settings** (stored in the database, applied from the next run, no redeploy): schedule, concept cards / study notes / practice sets per day, which weekdays get full model papers and how many, auto-publish, Telugu, news feeds, writer guidance, model providers and names. Environment variables only seed them on first start.
- **New defaults:** 5 concept cards (each with 2 quick checks) and 1 study note every day; one full model paper every Sunday; daily practice sets off.
- **Exam blueprint as data:** questions per part, passage questions, duration, marking and each part's topics (tag, label, weight) live in the exam profile, editable on the admin page and synced to phones. Model papers, prompts, topic balance and app labels follow it; new topics need no app update.
- **More models:** Claude, Google Gemini, Groq and any OpenAI-compatible API. Choose the writer and checker order on the admin page; the next provider takes over if one fails, and the checker defaults to a different provider than the writer. Runs show calls and tokens per model.
- **App:** background sync every few hours even when closed; Settings link to the admin page; exam pattern text from the synced profile.
- **Admin page:** Settings and Exam blueprint tabs; installable on a phone's home screen.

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
