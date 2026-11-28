# Deploying LawPrep

This guide takes you from the repository to a working setup: the backend running on Render and generating TG LAWCET content every day, and the Android app installed on her phone and syncing from it.

| You need                      | Used for                                 | Where                            |
| ----------------------------- | ---------------------------------------- | -------------------------------- |
| This repository on GitHub     | Render deploys from it                   | github.com                       |
| A Render account              | Backend + Postgres                       | render.com                       |
| An Anthropic API key          | Writing and checking new content         | console.anthropic.com → API keys |
| An Expo account               | Cloud Android builds, push notifications | expo.dev                         |
| A Firebase project (optional) | Android push notifications (FCM)         | console.firebase.google.com      |

Keep the Anthropic key and the admin token secret. Never commit them.

---

## 1. Deploy the backend on Render

1. In the Render dashboard choose **New → Blueprint**, connect GitHub and pick this repository. Render reads [`render.yaml`](../render.yaml) and proposes:
   - **lawprep-db**: Postgres 16 (`basic-256mb`, Singapore);
   - **lawprep-api**: the Node web service (`starter`, Singapore).
2. Render asks for the values marked `sync: false`:
   - `ANTHROPIC_API_KEY`: paste your key. You can leave it empty for now; the API still runs and serves content, but generates nothing until a key is set.
   - `EXPO_ACCESS_TOKEN`: leave empty unless you turn on "Enhanced push security" in Expo.
3. Click **Apply**. The first deploy installs, builds and starts the API. Migrations run automatically on every start.
4. Check it works. Open `https://<your-service>.onrender.com/health/ready` and you should see `{"ok":true,"database":"up"}`.
5. Open the admin page at `https://<your-service>.onrender.com/admin`. Sign in with the **ADMIN_TOKEN** shown on the service's _Environment_ tab; Render generated it.

**Plans and cost.** `starter` keeps the API awake, so its own 05:10 schedule runs every morning. To try everything for free, change the web service plan to `free`: it sleeps when idle, and the GitHub Actions workflow in step 3 wakes it and runs the plan. Use a paid database plan for real use, because Render removes free databases after a time limit. Check current prices at render.com/pricing.

### Settings you may want to change

All are environment variables on the **lawprep-api** service (documented in [`server/.env.example`](../server/.env.example)):

| Variable                              | Default                                                                                      | Meaning                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `CONTENT_AUTO_PUBLISH`                | `true`                                                                                       | Publish content that passes all checks; `false` = wait for your approval   |
| `SETS_PER_DAY`                        | `2`                                                                                          | Practice sets per day (rotation: Law, GK & MA, Law, Current affairs)       |
| `QUESTIONS_PER_SET`                   | `15`                                                                                         | Questions per practice set                                                 |
| `CARDS_PER_DAY` / `MATERIALS_PER_DAY` | `2` / `1`                                                                                    | Concept cards and study notes per day                                      |
| `WEEKLY_MOCK_DAY`                     | `SUN`                                                                                        | Day for the full 120-question TG LAWCET model paper, or `OFF`              |
| `GENERATE_TELUGU`                     | `true`                                                                                       | Write Telugu alongside English (roughly doubles output tokens)             |
| `ANTHROPIC_MODEL`                     | `claude-opus-5-5`                                                                            | Writer model; `ANTHROPIC_VERIFIER_MODEL` sets the checker (defaults to it) |
| `ANTHROPIC_EFFORT`                    | `high`                                                                                       | `low` … `max`: depth of the model's reasoning                              |
| `GENERATION_CRON`                     | `10 5 * * *`                                                                                 | When the daily plan runs, in `GENERATION_TIMEZONE` (Asia/Kolkata)          |
| `NEWS_FEEDS`                          | PIB, The Hindu (national, Telangana, international, economy, science, sport), Indian Express | Comma-separated RSS feeds for current affairs                              |

**API cost.** The admin page shows the exact tokens of every run. As a rough guide with the defaults (Opus, Telugu on), a day's plan uses on the order of 100k–150k tokens, mostly output, and the weekly model paper several times that. To spend less, reduce `SETS_PER_DAY`, turn `GENERATE_TELUGU` off, lower `ANTHROPIC_EFFORT` to `medium`, or use a cheaper model such as `claude-sonnet-5-5`. Measure quality on a few days of output before keeping a cheaper setting.

## 2. Generate the first content

1. Admin page → **Generate** → **Run today's plan**. The run page shows progress live. A plan takes a few minutes; a model paper takes longer.
2. **Review** lists recent sets. Open one to read every question with its key, explanation and source. You can change a key, approve, move a set back to draft, or retire it.
3. **Coverage** shows how much content each topic has against its share of the TG LAWCET paper.

If a run says _"No language model configured"_, set `ANTHROPIC_API_KEY` and redeploy. If a current-affairs set fails with _"Only N recent news items"_, open **Runs → Refresh news now** to see which feeds fail from Render's network, and adjust `NEWS_FEEDS`.

## 3. Daily trigger from GitHub Actions (recommended on the free plan)

The workflow [`.github/workflows/generate-content.yml`](../.github/workflows/generate-content.yml) runs at 05:15 India time. It wakes the API, starts the daily plan and waits for it to finish. Because each day's plan is idempotent, it is harmless on paid plans too.

In GitHub: **Settings → Secrets and variables → Actions → New repository secret**:

- `LAWPREP_API_URL`: e.g. `https://lawprep-api.onrender.com`
- `LAWPREP_ADMIN_TOKEN`: the ADMIN_TOKEN from Render

Test it once from the **Actions** tab → _Generate daily content_ → **Run workflow**.

## 4. Build the app and connect it

1. One-time EAS setup from the repository root:
   ```bash
   npx eas-cli@latest login
   npx eas-cli@latest init          # creates the EAS project and writes its id into app.json
   ```
2. Tell the app where the backend is. Use a public value, never the admin token:
   ```bash
   npx eas-cli@latest env:create --environment preview --name EXPO_PUBLIC_API_URL --value https://lawprep-api.onrender.com --visibility plaintext
   npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_API_URL --value https://lawprep-api.onrender.com --visibility plaintext
   ```
   For local development, put the same line in `.env` (copy `.env.example`).
3. Build an installable APK:
   ```bash
   npm run build:apk               # eas build --platform android --profile preview
   ```
   Open the link EAS prints on the phone and install.
4. In the app: **Settings → Content updates → Check for new sets**. New sets appear on Home, Practice and Mocks.

The app syncs on start, when it returns to the foreground (at most hourly), on pull-to-refresh on Home, and when a "new content" notification arrives.

## 5. Push notifications ("new practice is ready")

Push needs an installed EAS build (not Expo Go) and Android push credentials:

1. In Firebase, create a project, add an Android app with package `com.lawprep.app`, and download `google-services.json` to the repository root. Add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`.
2. In Firebase → Project settings → Service accounts, generate a private key (JSON). Upload it to EAS: `npx eas-cli@latest credentials` → Android → _production/preview_ → **Push Notifications: FCM V1 service account key**.
3. Rebuild the APK. In the app, turn on **Settings → Notify me when new practice is added**.
4. Admin page → **Runs → Send a test notification**.

After every run that publishes content, the backend notifies registered phones. Uninstalled apps are switched off automatically.

## 6. Add previous-year TG LAWCET papers

Previous-year papers drive the app's mocks and PYQ practice, and they steer the generator: topic mix and style.

1. Get the question paper and the **official final key** (for the right shift) from the official TG LAWCET site.
2. Enter it in a sheet with these columns and export as CSV:
   `section, topic, q_en, q_te, opt_1_en, opt_2_en, opt_3_en, opt_4_en, opt_1_te … opt_4_te, correct`, plus optional `expl_en, expl_te, subtopic, difficulty, list1_en, list2_en, passage_id, passage_en, passage_te, law_version_note`.
   - `correct` is 1–4 as printed in the official key.
   - Topics are the exact tags in [CONTENT_GUIDE.md §4](CONTENT_GUIDE.md#4-topic-taxonomy).
   - For a passage, give `passage_id` on every question that uses it and the passage text (`passage_en`) on the first of them.
3. Admin page → **PYQ papers** → year, shift → paste the CSV → **Check** (validates without saving) → **Import paper**.
4. If explanations were missing, open the paper and choose **Write missing explanations with AI**. Where the model disagrees with the official key it changes nothing and logs the question for you to check.

The IDs are permanent: `TG-2025-5Y-S1` for the paper and `TG-2025-5Y-S1-Q001` for its questions. Re-importing the same year and shift updates the paper; phones re-download it, and her history is kept.

## 7. Upload reviewed content from the repository (optional)

Questions, cards and notes you write and review in `content/` can be uploaded with:

```bash
export LAWPREP_API_URL=https://lawprep-api.onrender.com LAWPREP_ADMIN_TOKEN=…
npm run content:upload -- --dry-run     # what would change
npm run content:upload
```

Only `reviewed` content is sent; samples and drafts never leave your computer.

## Security checklist

- [ ] `ADMIN_TOKEN` is the generated value (or any random string of 32+ characters) and lives only in Render and GitHub secrets.
- [ ] `ANTHROPIC_API_KEY` is only in Render. Set a monthly spend limit in the Anthropic console.
- [ ] Two-factor authentication is on for GitHub, Render, Expo and Anthropic.
- [ ] The app contains only `EXPO_PUBLIC_API_URL`. The public API serves released content and accepts only problem reports and push tokens; both are rate-limited, and no personal data is collected.

## Troubleshooting

| Symptom                                             | Fix                                                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Admin page: "Invalid or missing admin token"        | Copy ADMIN_TOKEN again from Render → lawprep-api → Environment                                                            |
| Admin API: "Admin API is disabled"                  | `ADMIN_TOKEN` is empty on the server                                                                                      |
| Run skipped: "No language model configured"         | Set `ANTHROPIC_API_KEY` and redeploy                                                                                      |
| Run stopped: "Anthropic rejected the API key"       | Wrong or revoked key, or no credit; check console.anthropic.com                                                           |
| Current-affairs task failed: few news items         | Runs → Refresh news now; adjust `NEWS_FEEDS`                                                                              |
| App: "Could not reach the server" / "(502)"         | A free instance is waking up: wait a minute and pull to refresh. Check `EXPO_PUBLIC_API_URL`                              |
| App: "Content updates are not set up in this build" | The build was made without `EXPO_PUBLIC_API_URL`; set it in EAS and rebuild                                               |
| Push toggle: "no EAS project id"                    | Run `eas init`, then rebuild                                                                                              |
| Deploy fails on database connection                 | Use the internal connection string (`fromDatabase` in render.yaml does this); set `DATABASE_SSL=true` for an external URL |
