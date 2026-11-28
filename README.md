# LawPrep

An offline-first Android app that coaches one learner through the **5-year LLB LAWCET** (Telangana; an AP profile is included but unverified): learn concepts, practise, take realistic timed mocks, review every answer, revise on a spaced schedule, and track honest progress.

Built with **React Native + Expo (TypeScript)**, so Android builds run in the cloud on **EAS** — no Android Studio needed.

> 📄 **Start with the plan:** [docs/PLAN.md](docs/PLAN.md) — goals, exam facts, features by phase, analytics, gamification rules, content workflow, architecture, risks and next steps.
> Also: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) (code conventions) · [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) (writing questions and cards).

## What's in the app today

| Area                                                                                                                         | Status                                      |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Home: exam countdown, resume, today's revision, daily challenge, practice target, focus topic, maxim of the day              | ✅                                          |
| Learn: concept cards by topic, quick checks, "have you studied this?" diagnostic                                             | ✅                                          |
| Practice: by section / topic / size, unseen first, instant feedback, confidence rating, wrong & bookmarked sets              | ✅                                          |
| Mocks: instructions, timed test, CBT palette, mark for review, auto-submit, resume after the app is killed                   | ✅                                          |
| TG exam formats: options numbered 1–4, passage-based questions, matching items (List I / List II), English + Telugu together | ✅                                          |
| Result: score, sections, pacing checkpoints, weakest topics, retry wrong answers                                             | ✅                                          |
| Review: filters, correct vs chosen, explanations, "Learn this concept", error tags, bookmarks, notes, "answer corrected"     | ✅                                          |
| Progress: first-exposure vs all toggle, trend, section and topic accuracy, mastery tiers, error-tag mix, confidence check    | ✅                                          |
| Revision queue (1 / 3 / 7 / 14 days), XP ledger, streaks, rest tokens, board-exam mode                                       | ✅                                          |
| Settings: exam profile (AP / TG), exam date, English / Telugu content, reminders, gamification toggle                        | ✅                                          |
| Supabase content sync (list → diff → download)                                                                               | ✅ code ready — needs your Supabase project |
| Content tooling: validate, build seed, upload to Supabase                                                                    | ✅                                          |
| Sample content: 36 questions, 6 concept cards, 1 passage (clearly marked **sample**)                                         | ⚠️ replace with reviewed content            |

## Quick start (no build needed)

Requirements: Node 20+ and the **Expo Go** app on an Android phone (same Wi-Fi as your computer).

```bash
git clone https://github.com/MR-SAIRAM-7/LawPrep.git
cd LawPrep
npm install
npm start          # scan the QR code with Expo Go
```

Useful scripts:

| Command                               | What it does                                               |
| ------------------------------------- | ---------------------------------------------------------- |
| `npm start`                           | Start the dev server (Expo Go)                             |
| `npm test`                            | Unit tests (domain logic + bundled seed)                   |
| `npm run typecheck` / `npm run lint`  | TypeScript and ESLint                                      |
| `npm run check`                       | Everything CI runs                                         |
| `npm run content:validate`            | Check CSV / YAML content                                   |
| `npm run content:build`               | Rebuild `assets/seed/seed.json` (starter pack)             |
| `npm run content:upload -- --dry-run` | Preview a Supabase upload                                  |
| `npm run db:generate`                 | Create a SQLite migration after editing `src/db/schema.ts` |

## Build an APK in the cloud (EAS)

One-time setup:

```bash
npm install -g eas-cli
eas login                 # free Expo account
eas init                  # creates the EAS project and writes its id into app.json
```

Build and install:

```bash
npm run build:apk         # = eas build --platform android --profile preview
```

EAS prints a link and QR code — open it on the phone to install the APK. The free plan has a limited number of builds per month, so use Expo Go for everyday testing and build only real releases (check current limits at expo.dev/pricing).

**Optional — over-the-air fixes:** run `npx expo install expo-updates` and `eas update:configure` once, rebuild, then ship JavaScript-only fixes with `npm run update:preview` without reinstalling.

`eas.json` profiles: `preview` → installable APK, `production` → AAB for the Play Store (if ever needed). Change `android.package` in `app.json` before a Play Store release, and replace the placeholder icons in `assets/images/`.

## Connect Supabase (Phase 2: live content)

1. Create a free project at supabase.com.
2. In the SQL editor, run [`supabase/migrations/20261128000000_content.sql`](supabase/migrations/20261128000000_content.sql). (The `…_progress_backup.sql` file is for Phase 3 only.)
3. App keys (public): copy `.env.example` to `.env` and fill `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. For EAS builds, add the same two as EAS environment variables:
   ```bash
   eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_URL --value https://YOUR.supabase.co --visibility plaintext
   eas env:create --environment preview --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value YOUR_ANON_KEY --visibility plaintext
   ```
4. Uploading content (your computer only): set `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in your shell, then `npm run content:upload`. **The service-role key is a secret** — never put it in the app, `.env` that you commit, or GitHub.
5. Check RLS with the anon key: drafts and future-dated sets must not be returned.

The app syncs on start, when it returns to the foreground (at most every 3 hours), on pull-to-refresh on Home, and from Settings → _Check for new sets_.

## Project structure

```
src/app/          routes (expo-router)          src/domain/       pure logic + tests
src/features/     screens                       src/db/           SQLite schema, migrations
src/ui/           design system                 src/repositories/ data access
src/services/     use cases (submit, sync…)     src/config/       thresholds, XP rules
content/          questions (CSV), cards (YAML), exam profiles
tools/content/    validate / build / upload scripts
supabase/         SQL schema and RLS policies
docs/             plan, architecture, content guide
```

## Important notes

- **Sample content is for trying the app.** It was written for this skeleton and has not had a second legal review. Replace it with reviewed questions before relying on it.
- **Confirm exam facts** (pattern, dates, syllabus, which criminal-law codes apply) against the official AP / TG LAWCET bulletin. The app models both states as exam profiles; pick the right one in Settings.
- **This repository is public.** Don't commit API keys, personal data, source PDFs, or PYQ material you aren't allowed to share — see [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md#9-copyright-and-privacy).
- The app supports her preparation; it does not replace books, teachers or official mock tests.
