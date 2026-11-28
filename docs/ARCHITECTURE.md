# LawPrep — Architecture and conventions

How the code is organised and the rules that keep it maintainable. Product decisions live in [PLAN.md](PLAN.md); content authoring in [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

## Stack at a glance

**App:** Expo SDK 58 · React Native 0.88 · React 19 (React Compiler on) · TypeScript strict · expo-router (native tabs) · expo-sqlite + Drizzle ORM · Zod · Zustand · react-native-svg · Jest (`jest-expo`) · EAS Build.

**Backend (`server/`):** Node 22 · Fastify 5 · Postgres 16 + Drizzle ORM · Zod · Anthropic SDK (Claude) · pino · croner · esbuild · Vitest. Deployed on Render from `render.yaml`.

LawPrep is for one exam, TG LAWCET (5-year LL.B.). Its pattern **and its topic list** are data: the exam profile (`content/exam-profiles.yaml` → seed and backend; editable on the admin page → synced to phones). `domain/content/taxonomy.ts` keeps a registry that `configureTaxonomy` fills from the profile — strict on the server and in the content tools (unknown tags rejected), lenient in the app (new tags from the server always display).

Everything runs in **Expo Go**, so day-to-day testing needs no build: `npm start`, scan the QR code with Expo Go on the phone.

## Layers

```
src/app/             Routes (expo-router). One-line files that re-export a feature screen.
src/features/<name>/ Screens and screen-specific components/hooks.
src/ui/              Design system: theme tokens, Text, Button, Card, Chip, charts…
src/services/        Use cases that coordinate repositories + domain (start/submit a test, sync, seed import).
src/repositories/    The only code that queries SQLite. Returns domain-shaped objects.
src/db/              Drizzle schema, client, generated migrations, row mappers, useQuery hook.
src/domain/          Pure TypeScript business logic. No React, Expo or database imports.
src/config/          Tunable numbers (thresholds, XP rules, levels) and public env.
src/stores/          Zustand stores for app-wide state (settings).
src/i18n/            UI strings (English first; Telugu falls back to English).
src/lib/             Tiny pure helpers (day keys, ids).
tools/content/       Node scripts for validating, building and uploading content.
server/              The backend (its own package; see "Backend" below).
```

### Dependency rules

1. `domain/` imports only `domain/` and `lib/`. ESLint enforces this (see `eslint.config.js`).
2. Screens never import `db/` directly; they call repositories (via `useQuery`) or services.
3. Only repositories build SQL. Only services combine several repositories or write in transactions.
4. The content shape is defined once, in `src/domain/content/schema.ts`, and reused by the seed importer, the sync parser, `tools/content` and the backend (esbuild inlines `src/domain/content` into the server bundle).

## Data flow

```
assets/seed/seed.json ──► seedService ──┐
LawPrep backend /v1 ────► syncService ──┼──► SQLite (content tables)
                                        │
Test screen ─► useTestSession ─► attemptRepo (autosave every change)
            └► submitService (one transaction):
                 fill responses → mark first exposures → Leitner revision → mark submitted
                 → gamificationService (XP ledger, daily activity, badges)
               then: snapshot before/after → SessionReward saved for the result screen

Screens ─► useQuery(() => repo.query()) ─► re-runs after notifyDataChanged()
```

- **Background sync** (`services/backgroundSync.ts`, registered from `index.js` before the router): Android runs it every few hours even when the app is closed.
- **Sync** (`services/syncService.ts`): `GET /v1/manifest` lists every released set, card and study note with its version; `domain/content/sync.ts` diffs it against local versions; changed items come from `POST /v1/{sets,cards,materials}/batch` and are validated with the shared schema before one upsert transaction. A "new content" push triggers a sync.
- **SQLite is synchronous** (expo-sqlite). Repository functions return values directly. Keep queries cheap; the dataset is thousands of rows, not millions.
- **`useQuery`** (`src/db/useQuery.ts`) memoises a query and re-runs it when a dependency changes or any service calls `notifyDataChanged()`.
- **Correctness is never stored.** Responses store the selected option and the key at answer time; scores use the current key. Fixing a key corrects every old result and shows "Answer corrected" in review.
- **Derived data is recomputable.** XP totals, streaks, achievements and mastery tiers come from history through pure domain functions.
- **Rewards never block learning.** The reward snapshot runs after the submit transaction and any failure is swallowed; the Settings toggle hides the game layer but learning is always recorded.

## Key modules

| Module                                | Responsibility                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `domain/exam/scoring.ts`              | Tally correct / wrong / unanswered overall, by section and by topic                      |
| `domain/exam/timer.ts`                | Remaining time from the stored deadline, clamped to `[0, duration]`                      |
| `domain/exam/palette.ts`              | CBT palette states and the submit summary                                                |
| `domain/exam/pacing.ts`               | Questions answered at 30 / 60 minutes vs an even pace                                    |
| `domain/analytics/metrics.ts`         | Topic / section stats, weak topics, slow-and-wrong, error tags, confidence matrix, trend |
| `domain/revision/leitner.ts`          | 1 / 3 / 7 / 14-day boxes                                                                 |
| `domain/gamification/xp.ts`           | Idempotent XP ledger with daily cap and rules version                                    |
| `domain/gamification/streak.ts`       | Streaks with rest tokens and board-exam pauses                                           |
| `domain/gamification/achievements.ts` | Achievements as data (metric + target), progress and "newly earned" between snapshots    |
| `domain/mastery/tiers.ts`             | Bronze / Silver / Gold from fresh-question evidence                                      |
| `domain/practice/selection.ts`        | Seeded question picking for practice and the daily challenge                             |
| `services/submitService.ts`           | The submit transaction                                                                   |
| `services/syncService.ts`             | List → diff → download → upsert                                                          |
| `features/test/useTestSession.ts`     | In-memory test state, autosaved to SQLite                                                |

## How to…

### Add a screen

1. Create `src/features/<area>/<Name>Screen.tsx` and export the component.
2. Add a route file in `src/app/`, e.g. `src/app/planner.tsx`:
   `export { PlannerScreen as default } from '@/features/planner/PlannerScreen';`
3. Put strings in `src/i18n/en.ts` and use `t('key')`.
4. Read data with `useQuery(() => repo.something(), [deps])`; write through a service and call `notifyDataChanged()`.

### Change the database

1. Edit `src/db/schema.ts`.
2. Run `npm run db:generate` (creates a new SQL migration in `src/db/migrations`).
3. Commit the migration. Never edit a migration that has shipped in a build — add a new one.
4. Migrations run automatically on app start (`useMigrations` in `src/app/_layout.tsx`).

### Change a learning threshold or XP number

Edit `src/config/learning.ts` or `src/config/gamification.ts`. For XP, bump `xpRules.version`. Domain tests use these configs, so run `npm test`.

### Add a domain rule

Write a pure function in `src/domain/…` with a sibling `*.test.ts`. Keep inputs explicit (pass "today" and config in; don't read the clock or settings inside).

## Testing

- `npm test` — Jest unit tests for all domain logic and for the bundled seed.
- `npm run typecheck`, `npm run lint`, `npm run content:validate` — run in CI on every push (`.github/workflows/ci.yml`).
- `npm run check` — everything CI runs, locally.
- Manual checks before a release are listed in [PLAN.md §20](PLAN.md#20-testing-and-qa).

## Code style

- Prettier (`.prettierrc.json`), ESLint (`eslint-config-expo` + the domain purity rule).
- Strict TypeScript; no `any` in new code.
- Comments explain _why_, not _what_.
- Colours and spacing only from `src/ui/theme.ts`.
- Touch targets ≥ 48 dp; every icon-only button has an `accessibilityLabel`.

## Backend (`server/`)

```
server/src/
  index.ts / cli.ts      entry points (HTTP server; migrate / generate / news commands)
  app.ts                 Fastify: helmet, CORS, rate limits, compression, JSON errors
  config.ts              environment variables, validated with Zod
  routes/public.ts       /health, /v1/manifest, /v1/*/batch, /v1/reports, /v1/devices
  routes/admin.ts        /admin/api/* (Bearer ADMIN_TOKEN): overview, coverage, generate, runs,
                         review/approve/retire, fix a question, reports, announcements, imports, push
  admin/page.ts          the admin page served at /admin (no build step)
  content/               repo.ts (all content SQL, versioning), importBundle.ts, pyqImport.ts, bootstrap.ts
  generation/            planner → generator → assemble (QA) → verify; prompts, drafts (output schemas),
                         blueprint (TG paper + topic mix), news (RSS), runs, service (lock + idempotency)
  generation/llm/        anthropic.ts (Claude: SDK, structured outputs, streaming, fallbacks), gemini.ts,
                         openaiCompatible.ts (Groq, OpenAI, OpenRouter…), chain.ts, registry.ts, mock.ts
  settings.ts            runtime settings (admin page) with env-var defaults
  push/expo.ts           Expo push notifications
  db/                    Postgres schema; migrations in server/drizzle (run on startup)
```

**Rules that keep content trustworthy**

1. **Versioned, never deleted.** Any change to a set (content, status or release time) bumps its version, so phones re-download it. Published questions are never removed from a set; retire the set instead.
2. **Visibility.** The public API returns only published or retired content whose `release_at` has passed. Drafts and future sets never leave the server.
3. **Idempotent generation.** Every planned task has a slot key (`2026-11-28:set:0`). A slot that already produced content is skipped, and a Postgres advisory lock allows one run at a time. The scheduler, the Render instance waking up, GitHub Actions and the admin page can all trigger the daily plan safely.
4. **Every generated question** passes the shared `QuestionSchema`, the QA rules in `generation/assemble.ts`, a duplicate check, and a blind check in which a second model call must reach the same answer without seeing the key. Current affairs must cite a fetched news item.
5. **Nothing about the content is hard-coded.** `settings.ts` stores what to generate and when (cards, notes, practice sets, model-paper weekdays, Telugu, feeds, writer guidance, providers and models) in the `app_settings` table, edited on the admin page; environment variables only seed it. `generation/blueprint.ts` reads part sizes, passage questions, duration and topic weights from the exam profile; `topicWeights` switches to the mix of uploaded previous-year papers once there are enough; `generation/planner.ts` fills the topics furthest below their share. Prompts take their exam facts from the profile.
6. **Models.** `generation/llm/registry.ts` builds a writer chain and a checker chain from the settings and the API keys present (Claude via the Anthropic SDK; Gemini; Groq and any OpenAI-compatible API over REST). `chain.ts` falls through to the next provider on failure and disables one whose key is rejected; the checker defaults to a different provider than the writer.

**Tests:** `cd server && npm test` runs unit tests and end-to-end API tests against a real Postgres (`TEST_DATABASE_URL`) with the offline mock model. CI runs them with a Postgres service container.
