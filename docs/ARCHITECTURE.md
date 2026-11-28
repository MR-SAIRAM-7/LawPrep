# LawPrep — Architecture and conventions

How the code is organised and the rules that keep it maintainable. Product decisions live in [PLAN.md](PLAN.md); content authoring in [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

## Stack at a glance

Expo SDK 58 · React Native 0.88 · React 19 (React Compiler on) · TypeScript strict · expo-router (native tabs) · expo-sqlite + Drizzle ORM · Zod · Zustand · react-native-svg · Jest (`jest-expo`) · EAS Build.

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
```

### Dependency rules

1. `domain/` imports only `domain/` and `lib/`. ESLint enforces this (see `eslint.config.js`).
2. Screens never import `db/` directly; they call repositories (via `useQuery`) or services.
3. Only repositories build SQL. Only services combine several repositories or write in transactions.
4. The content shape is defined once, in `src/domain/content/schema.ts`, and reused by the seed importer, the sync parser and `tools/content`.

## Data flow

```
assets/seed/seed.json ──► seedService ──┐
Supabase REST ──────────► syncService ──┼──► SQLite (content tables)
                                        │
Test screen ─► useTestSession ─► attemptRepo (autosave every change)
            └► submitService (one transaction):
                 fill responses → mark first exposures → Leitner revision → mark submitted
                 → gamificationService (XP ledger, daily activity, badges)

Screens ─► useQuery(() => repo.query()) ─► re-runs after notifyDataChanged()
```

- **SQLite is synchronous** (expo-sqlite). Repository functions return values directly. Keep queries cheap; the dataset is thousands of rows, not millions.
- **`useQuery`** (`src/db/useQuery.ts`) memoises a query and re-runs it when a dependency changes or any service calls `notifyDataChanged()`.
- **Correctness is never stored.** Responses store the selected option and the key at answer time; scores use the current key. Fixing a key corrects every old result and shows "Answer corrected" in review.
- **Derived data is recomputable.** XP totals, streaks and mastery tiers come from history through pure domain functions.

## Key modules

| Module                            | Responsibility                                                                           |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| `domain/exam/scoring.ts`          | Tally correct / wrong / unanswered overall, by section and by topic                      |
| `domain/exam/timer.ts`            | Remaining time from the stored deadline, clamped to `[0, duration]`                      |
| `domain/exam/palette.ts`          | CBT palette states and the submit summary                                                |
| `domain/exam/pacing.ts`           | Questions answered at 30 / 60 minutes vs an even pace                                    |
| `domain/analytics/metrics.ts`     | Topic / section stats, weak topics, slow-and-wrong, error tags, confidence matrix, trend |
| `domain/revision/leitner.ts`      | 1 / 3 / 7 / 14-day boxes                                                                 |
| `domain/gamification/xp.ts`       | Idempotent XP ledger with daily cap and rules version                                    |
| `domain/gamification/streak.ts`   | Streaks with rest tokens and board-exam pauses                                           |
| `domain/mastery/tiers.ts`         | Bronze / Silver / Gold from fresh-question evidence                                      |
| `domain/practice/selection.ts`    | Seeded question picking for practice and the daily challenge                             |
| `services/submitService.ts`       | The submit transaction                                                                   |
| `services/syncService.ts`         | List → diff → download → upsert                                                          |
| `features/test/useTestSession.ts` | In-memory test state, autosaved to SQLite                                                |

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
