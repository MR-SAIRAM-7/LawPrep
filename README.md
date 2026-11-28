# LawPrep — TG LAWCET preparation

An offline-first Android app that coaches one learner through **TG LAWCET (5-year LL.B.)**, the Telangana law entrance test conducted by TGCHE. Learn concepts, practise, take timed mocks on **previous-year papers** and **TG-pattern model papers**, review every answer, revise on a spaced schedule, and track honest progress.

New practice arrives automatically: a backend on **Render** writes concept cards and study notes every day and a full TG LAWCET model paper every week. It checks every item before publishing, and the app picks it up by itself (on opening, in the background, or on a push notification), with no app update. How much is written, on which days, by which models, and the exam pattern itself are all settings on the admin page, not code.

- **App:** React Native + Expo SDK 58 (TypeScript). It works fully offline from a bundled starter pack and syncs new content when online. Builds run in the cloud on **EAS**, so no Android Studio is needed.
- **Backend (`server/`):** Node 22, Fastify and Postgres. It serves content to the app, generates new content with any mix of **Claude, Gemini, Groq and OpenAI-compatible** models (one writes, another checks, others take over if one fails), and has an admin page at `/admin`.
- **Android:** the app is built as an Android APK with EAS (iOS is possible later from the same code).

> 🚀 **Deploying:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) covers Render, API keys, EAS builds, push notifications and adding past papers, step by step.
> 📄 Also: [docs/PLAN.md](docs/PLAN.md) (product plan) · [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (code) · [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) (writing and uploading content).

## Built around TG LAWCET

| Exam fact (official TG LAWCET-2026 documents)                         | In the app                                                                                      |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 120 questions, 90 minutes, no negative marking                        | Timed mocks; the submit screen reminds her that blanks score nothing                            |
| Part A GK & Mental Ability 30 · Part B Current Affairs 30 · Part C 60 | Model papers are built in this pattern, read from the exam blueprint (editable, synced)         |
| 10 Part C questions on legal comprehension passages                   | Every model paper has that many passage questions                                               |
| Multiple choice and matching items, options numbered 1–4              | Options shown as 1–4; List I / List II tables                                                   |
| Printed in English and Telugu together                                | English, Telugu or both-together display; content is written in both                            |
| Topic mix (not published)                                             | Taken from the **previous-year papers you upload**; the blueprint's estimate is used until then |
| Telangana focus                                                       | Telangana GK topic; current affairs from Telangana and national news feeds                      |

## Previous-year questions (PYQs) come first

- **Mocks tab:** previous-year TG LAWCET papers, newest year first, then the weekly model papers.
- **Practice:** a "previous-year papers only" filter, a PYQ drill on Home aimed at the weakest topic, and PYQ practice on each topic page.
- **Generator:** new questions follow the PYQ topic mix and use real PYQs as style examples, so practice looks like the real paper. It never copies them.
- **Adding papers:** paste the official paper and **official final key** as CSV on the admin page (_PYQ papers_). If the paper has no explanations, the generator can write them against the official key.

The repository ships no past papers. Add them from the official sources yourself (see [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md#9-copyright-and-privacy)).

## What the app does

| Area                                                                                                                            | Status |
| ------------------------------------------------------------------------------------------------------------------------------- | ------ |
| Home: daily-goal ring, streak week and one clear next step; "New for you" (new model paper, unread cards); countdown, PYQ drill | ✅     |
| Learn: concept cards and study notes by topic, quick checks, "Next card" reading flow across topics, "have you studied this?"   | ✅     |
| Practice: section / topic / size, all questions or previous-year only, instant feedback, confidence, wrong & bookmarked sets    | ✅     |
| Mocks: PYQ papers by year and TG-pattern model papers; CBT palette, mark for review, auto-submit, resume after a crash          | ✅     |
| Result and review: sections, pacing, explanations, "Learn this concept", error tags, notes, "answer corrected", report          | ✅     |
| Progress: first-exposure vs all, trend, section and topic accuracy, mastery tiers, error-tag mix, confidence check              | ✅     |
| Revision queue (1 / 3 / 7 / 14 days), streaks with rest tokens, board-exam mode                                                 | ✅     |
| Rewards: XP and levels, 16 achievements with progress, a rewards card after every session, "N in a row", haptics                | ✅     |
| Content sync from the backend; push notification when new content is published                                                  | ✅     |
| Labels: "AI-written · auto-checked" on generated content, "Previous-year question" on PYQs                                      | ✅     |

## How automatic content works

```
daily plan (default 05:10 India time; all counts and days are admin-page settings)
  ├─ 5 concept cards + 2 quick checks each   draft with the writer model (TG style, PYQ examples, Telugu)
  ├─ 1 study note                         ─► QA rules + the app's own content schema + duplicate check
  ├─ optional topic practice sets         ─► independent blind check by the checker model: it answers
  └─ Sunday: full model paper (120 Q)        each question without the key; disagreements are dropped
                                          ─► shuffle options, publish (or hold for review), push to phones
writer / checker: Claude, Gemini, Groq or OpenAI-compatible, in the order you choose; next one takes over on failure
```

Current-affairs questions are written only from recent headlines (PIB, The Hindu national and Telangana, Indian Express) and cite their source, because a model's own knowledge stops at its training date. Each day's plan is idempotent, so triggering it twice never duplicates content. The admin page shows every run and its log, lets you approve, edit or retire anything, and fix an answer key; phones re-download the corrected set without losing history.

## Quick start

Requirements: Node 22+, and the **Expo Go** app on an Android phone (same Wi-Fi as your computer).

```bash
git clone https://github.com/MR-SAIRAM-7/LawPrep.git
cd LawPrep
npm install
npm start          # scan the QR code with Expo Go
```

The app runs on the bundled starter pack without a backend. To connect it to your backend, set `EXPO_PUBLIC_API_URL` in `.env` (see `.env.example`).

No phone handy? `npm run web` opens a browser preview of the same app (handy for checking screens; the real app is Android).

Run the backend locally (needs Postgres):

```bash
cd server
npm install
export DATABASE_URL=postgres://postgres@localhost:5432/lawprep ADMIN_TOKEN=local-admin-token-change-me-123 LLM_PROVIDER=mock
npm run build && npm start          # http://localhost:8080/admin
```

`LLM_PROVIDER=mock` writes clearly labelled arithmetic questions offline, so the pipeline can be tried without an API key. For real content set one or more of `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`.

| Command (repository root)                         | What it does                                      |
| ------------------------------------------------- | ------------------------------------------------- |
| `npm start`                                       | Start the dev server (Expo Go)                    |
| `npm test` · `npm run typecheck` · `npm run lint` | App unit tests, TypeScript, ESLint                |
| `npm run content:validate` / `:build`             | Check content; rebuild the starter pack           |
| `npm run content:upload -- --dry-run`             | Preview uploading reviewed content to the backend |
| `npm run build:apk`                               | Android APK in the cloud (EAS `preview` profile)  |

| Command (`server/`)           | What it does                                          |
| ----------------------------- | ----------------------------------------------------- |
| `npm test`                    | Backend tests against Postgres (`TEST_DATABASE_URL`)  |
| `npm run build` · `npm start` | Bundle and run the API                                |
| `npm run generate:daily`      | Run today's content plan once (idempotent)            |
| `npm run db:generate`         | New migration after editing `server/src/db/schema.ts` |

## Project structure

```
src/app/          routes (expo-router)          src/domain/       pure logic + tests (shared content schema)
src/features/     screens                       src/db/           SQLite schema, migrations
src/ui/           design system                 src/repositories/ data access
src/services/     use cases (submit, sync…)     src/config/       exam, thresholds, XP rules
server/           backend: API, admin page, content generator, Postgres migrations
content/          starter questions (CSV), cards and notes (YAML), exam profile
tools/content/    validate / build / upload scripts
render.yaml       Render Blueprint (database + API)
docs/             deployment, plan, architecture, content guide
```

## Admin

The admin page is a website on your backend (`https://<your-service>.onrender.com/admin`), opened in any browser and installable on your phone's home screen. It is deliberately not inside the student's app, so the admin token never lives on her phone; the app's Settings has a link that opens it. Tabs: Overview, Generate, Review, PYQ papers, Coverage, Reports, Announcements, Runs, **Settings** (schedule, counts, papers, models, guidance) and **Exam blueprint** (pattern and topics).

## Important notes

- **Check what she reads.** Generated content passes automatic checks and is labelled, but automatic checks are not a person. Spot-check new sets on the admin page, and set `CONTENT_AUTO_PUBLISH=false` if you want to approve everything first. Problem reports from the app show up on the admin page.
- **Confirm exam facts** (pattern, dates, which criminal-law codes apply) against the official notification at [lawcet.tgche.ac.in](https://lawcet.tgche.ac.in) each year.
- **This repository is public.** Never commit API keys, the admin token, personal data, source PDFs, or PYQ material you aren't allowed to share.
- The app supports her preparation; it does not replace books, teachers or official mock tests.
