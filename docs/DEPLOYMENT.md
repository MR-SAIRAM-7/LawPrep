# Deploying LawPrep

This guide takes you from the repository to a working setup: the backend running on Render and adding TG LAWCET content automatically, and the Android app installed on her phone and syncing from it.

| You need                      | Used for                                 | Where                       |
| ----------------------------- | ---------------------------------------- | --------------------------- |
| This repository on GitHub     | Render deploys from it                   | github.com                  |
| A Render account              | Backend (free web service)               | render.com                  |
| A Neon account (or Supabase)  | Free Postgres database                   | neon.com (or supabase.com)  |
| At least one model API key    | Writing and checking new content         | see the table in step 1     |
| An Expo account               | Cloud Android builds, push notifications | expo.dev                    |
| A Firebase project (optional) | Android push notifications (FCM)         | console.firebase.google.com |

Keep API keys and the admin token secret. Never commit them.

---

## 1. Deploy the backend on Render

1. **Create the database.** Render's free Postgres is deleted 30 days after it is created, so use a free Postgres from another provider:
   - **Neon (recommended):** create a project in the Singapore region (closest to Render's Singapore service). The repository is already set up for the Neon CLI ([`neon.ts`](../neon.ts)): `npm i -g neon`, `neon login`, `neon link`, then `neon env pull` writes both connection strings to `.env.local`. Use the **pooled** string (host with `-pooler`) as `DATABASE_URL` and the **direct** string as `DATABASE_URL_UNPOOLED`. The server holds Postgres advisory locks during migrations and generation, and those need the direct connection. If you set only one, use the direct string as `DATABASE_URL`.
   - **Supabase:** create a project, then copy the **Session pooler** connection string (port 5432) from _Connect_. Not the transaction pooler (port 6543).
2. In the Render dashboard choose **New → Blueprint**, connect GitHub and pick this repository. Render reads [`render.yaml`](../render.yaml) and proposes **lawprep-api**, the Node web service (`free`, Singapore).
3. Render asks for the secret values (`sync: false`). Paste the database strings from step 1 and the keys you have, and leave the rest empty; you can add them later under the service's _Environment_ tab:

   | Key                     | Provider                                                     | Get it at                     |
   | ----------------------- | ------------------------------------------------------------ | ----------------------------- |
   | `DATABASE_URL`          | Neon pooled string or Supabase Session pooler; required      | that provider's dashboard     |
   | `DATABASE_URL_UNPOOLED` | Neon direct string (leave empty for Supabase)                | `neon env pull`               |
   | `GEMINI_API_KEY`        | Google Gemini (free tier)                                    | aistudio.google.com → API key |
   | `GROQ_API_KEY`          | Groq (free tier)                                             | console.groq.com → API keys   |
   | `ANTHROPIC_API_KEY`     | Claude (paid)                                                | console.anthropic.com         |
   | `OPENAI_API_KEY`        | OpenAI, or any OpenAI-compatible API (OpenRouter, DeepSeek…) | that provider's console       |
   | `EXPO_ACCESS_TOKEN`     | Only if "Enhanced push security" is on in Expo               | expo.dev                      |

   With no model key at all, the API still runs and serves content, but nothing new is generated.

4. Click **Apply**. The first deploy installs, builds and starts the API. Migrations run automatically on every start, and the exam profile is loaded from `content/exam-profiles.yaml`.
5. Check it works. Open `https://<your-service>.onrender.com/health/ready` and you should see `{"ok":true,"database":"up"}`.
6. Open the admin page at `https://<your-service>.onrender.com/admin` and sign in with the **ADMIN_TOKEN** from the service's _Environment_ tab (Render generated it).

**Plans and cost.** The Blueprint uses free plans throughout. The free web service sleeps after 15 minutes without requests, so its own morning schedule may not fire; set up the GitHub Actions workflow in step 5, which wakes it and runs the plan. The first app sync after it has slept can time out while it wakes; the next sync works. For an always-on API, change the web service plan to `starter` in `render.yaml`. Free tiers change often: check render.com/pricing, your database provider's pricing page, and each model provider's rate limits.

## 2. Choose what is generated (admin page → Settings)

Nothing about the content is fixed in code or needs a redeploy. Everything is saved in the database and applies from the next run:

| Setting                     | Starts as                                        | What it does                                                          |
| --------------------------- | ------------------------------------------------ | --------------------------------------------------------------------- |
| Schedule                    | on, 05:10, Asia/Kolkata                          | When the daily plan runs (manual runs work anyway)                    |
| Concept cards per day       | 5                                                | Each card has two quick-check questions that also join practice       |
| Study notes per day         | 1                                                | Set 0 to stop notes                                                   |
| Topic practice sets per day | 0                                                | Optional daily sets, rotating through the parts by their size         |
| Full model papers           | 1 on SUN                                         | Pick any weekdays and how many papers on each                         |
| Auto-publish                | on                                               | Off = everything waits for your approval on the Review tab            |
| Telugu                      | on                                               | Off roughly halves output tokens                                      |
| Questions per model call    | 5 (render.yaml; 0 = no limit elsewhere)          | Smaller calls fit free-tier token limits; 0 suits paid plans          |
| News feeds                  | PIB, The Hindu (incl. Telangana), Indian Express | RSS feeds that current-affairs questions are written from             |
| Writer guidance             | TG focus, BNS/IPC note                           | Free text sent to every model: style, focus areas, recent law changes |
| Writers / checkers          | every provider with a key                        | Order of providers; the next takes over if one fails                  |
| Model names                 | see below                                        | One per provider, plus Claude's effort level                          |

**Models.** The writer drafts content; the checker answers every question without seeing the key, and anything it disagrees with is dropped. A checker from a different provider than the writer is the stronger check, and that is the default. Starting model names: Claude `claude-opus-5-5`, Gemini `gemini-2.5-flash`, Groq `openai/gpt-oss-120b`, OpenAI `gpt-5-mini`. **Check each provider's current model list** and change the names on the Settings tab if a model is renamed or retired. A wrong name shows up as "model not found" in the run log, and the chain moves to the next provider. The run page shows which model wrote and checked each item, with calls and tokens per model.

**Free model tiers (Gemini and Groq).** Free tiers limit tokens per minute and requests per day, and those limits change often, so check each provider's console. The backend works within them:

- **Small calls.** "Questions per model call" (Settings → Content) drafts, checks and explains at most that many questions per request. The free Blueprint starts at 5. If the run log says a request is "too large", lower it to 3 or 4, or turn Telugu off.
- **Groq's per-minute token limit.** Groq's free tier allows about 8,000 tokens per minute and counts the requested output budget against it. When Groq refuses a request as too large, the backend learns the limit, resends the request with an output budget that fits, and sizes later requests to fit from the start. When the minute's tokens are used, the backend waits as long as Groq asks before the next call, so expect roughly one Groq call a minute and a slow Sunday paper.
- **Daily quotas.** When a provider's daily quota runs out, it is skipped for the rest of the run and the next provider takes over. If every provider is out, the run stops, and the unfinished tasks run on the next day's plan.
- **Plan size.** Free quotas run out fast on a 120-question paper. Start with 2–3 cards a day and no practice sets, and watch a few runs on the Runs tab before raising the counts.

**API cost.** The run page shows exact tokens. As a rough guide, five cards and a note use far fewer tokens than a model paper (120 questions plus checks). To spend less: lower the counts, turn Telugu off, lower Claude's effort, or put a cheaper provider first. Look at a few days of output before keeping a cheaper setting.

## 3. Change the exam pattern or topics (admin page → Exam blueprint)

The paper pattern (questions per part, passage questions, duration, negative marking) and each part's topics with labels and weights are data. Model papers, prompts, the topic balance and the app's labels all follow them. Saving bumps the profile's version, so phones pick up the change on their next sync, with no app update. Add a topic by giving it a tag (e.g. `TELANGANA_MOVEMENT`), a label and a weight (expected questions per paper). Once previous-year papers are uploaded (step 8), their real topic mix takes over from the weights.

## 4. Generate the first content

1. Admin page → **Generate** → **Run today's plan**. The run page shows progress live. A plan takes a few minutes; a model paper takes longer.
2. **Review** lists recent sets. Open one to read every question with its key, explanation and source. You can change a key, approve, move a set back to draft, or retire it.
3. **Coverage** shows how much content each topic has against its share of the TG LAWCET paper.

If a run says _"No language model configured"_, add at least one API key on Render and redeploy. If a model paper fails with _"needs at least N recent news items"_, open **Runs → Refresh news now** to see which feeds fail from Render's network, and adjust the feeds on the Settings tab.

## 5. Daily trigger from GitHub Actions (recommended on the free plan)

The workflow [`.github/workflows/generate-content.yml`](../.github/workflows/generate-content.yml) runs at 05:15 India time. It wakes the API, starts the daily plan and waits for it to finish. Because each day's plan is idempotent, it is harmless on paid plans too.

In GitHub: **Settings → Secrets and variables → Actions → New repository secret**:

- `LAWPREP_API_URL`: e.g. `https://lawprep-api.onrender.com`
- `LAWPREP_ADMIN_TOKEN`: the ADMIN_TOKEN from Render

Test it once from the **Actions** tab → _Generate daily content_ → **Run workflow**.

## 6. Build the app and connect it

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

New content needs **no app update**: the app syncs on start, when it returns to the foreground (at most hourly), on pull-to-refresh on Home, when a "new content" notification arrives, and in the background every few hours even when the app is closed (Android decides the exact time; installed builds only, not Expo Go). Exam-pattern and topic changes arrive the same way.

**Code changes without reinstalling (optional).** New screens or fixes to the app's own code need a new build, unless you set up over-the-air updates once: `npx expo install expo-updates`, then `npx eas-cli@latest update:configure`, rebuild the APK, and after that ship JavaScript changes with `npm run update:preview`.

## 7. Push notifications ("new practice is ready")

Push needs an installed EAS build (not Expo Go) and Android push credentials:

1. In Firebase, create a project, add an Android app with package `com.lawprep.app`, and download `google-services.json` to the repository root. Add `"googleServicesFile": "./google-services.json"` under `expo.android` in `app.json`.
2. In Firebase → Project settings → Service accounts, generate a private key (JSON). Upload it to EAS: `npx eas-cli@latest credentials` → Android → _production/preview_ → **Push Notifications: FCM V1 service account key**.
3. Rebuild the APK. In the app, turn on **Settings → Notify me when new practice is added**.
4. Admin page → **Runs → Send a test notification**.

After every run that publishes content, the backend notifies registered phones. Uninstalled apps are switched off automatically.

## 8. Add previous-year TG LAWCET papers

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

## 9. Upload reviewed content from the repository (optional)

Questions, cards and notes you write and review in `content/` can be uploaded with:

```bash
export LAWPREP_API_URL=https://lawprep-api.onrender.com LAWPREP_ADMIN_TOKEN=…
npm run content:upload -- --dry-run     # what would change
npm run content:upload
```

Only `reviewed` content is sent; samples and drafts never leave your computer.

## Before the first release

- [ ] `npx eas-cli@latest init` has run and `app.json` has `expo.extra.eas.projectId` (and `expo.owner`). Commit that change. Without it, push notifications cannot be turned on in the app.
- [ ] `EXPO_PUBLIC_API_URL` is set in the EAS **production** environment (and **preview** if you build APKs). A build made without it never syncs; check with `npx eas-cli@latest env:list --environment production`.
- [ ] `https://<your-service>.onrender.com/health/ready` returns `{"ok":true,"database":"up"}` and `/health` reports the version you just deployed.
- [ ] The database is on a paid plan (free Render databases are deleted after a time limit) and backups are on.
- [ ] Admin page → Settings: the time zone, schedule and models are what you want; run today's plan once and read a few items on the Review tab.
- [ ] For Google Play: `npm run build:aab`, then `npx eas-cli@latest submit --platform android --profile production` (the first upload to a new Play app must be done by hand in the Play Console). The store listing needs a privacy policy URL: the app collects no personal data; it sends only anonymous problem reports and, if enabled, an Expo push token.
- [ ] CI is green on `main` (the backend tests run there against Postgres).

## Security checklist

- [ ] `ADMIN_TOKEN` is the generated value (or any random string of 32+ characters) and lives only in Render and GitHub secrets.
- [ ] Model API keys are only in Render. Set a monthly spend limit in each provider's console.
- [ ] Two-factor authentication is on for GitHub, Render, Expo and Anthropic.
- [ ] The app contains only `EXPO_PUBLIC_API_URL`. The public API serves released content and accepts only problem reports and push tokens; both are rate-limited, and no personal data is collected.

## Troubleshooting

| Symptom                                             | Fix                                                                                                                       |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Admin page: "Invalid or missing admin token"        | Copy ADMIN_TOKEN again from Render → lawprep-api → Environment                                                            |
| Admin API: "Admin API is disabled"                  | `ADMIN_TOKEN` is empty on the server                                                                                      |
| Run skipped: "No language model configured"         | Add at least one model API key on Render and redeploy                                                                     |
| Run stopped: "Anthropic rejected the API key"       | Wrong or revoked key, or no credit; check console.anthropic.com                                                           |
| Current-affairs task failed: few news items         | Runs → Refresh news now; adjust `NEWS_FEEDS`                                                                              |
| App: "Could not reach the server" / "(502)"         | A free instance is waking up: wait a minute and pull to refresh. Check `EXPO_PUBLIC_API_URL`                              |
| App: "Content updates are not set up in this build" | The build was made without `EXPO_PUBLIC_API_URL`; set it in EAS and rebuild                                               |
| Push toggle: "no EAS project id"                    | Run `eas init`, then rebuild                                                                                              |
| Deploy fails on database connection                 | Use the internal connection string (`fromDatabase` in render.yaml does this); set `DATABASE_SSL=true` for an external URL |

## Using the admin page

The admin page is a website served by your backend, not part of the student's app. That keeps the admin token off her phone.

- **From a laptop or phone browser:** open `https://<your-service>.onrender.com/admin`.
- **As an app on your phone:** open that address in Chrome, then menu → **Add to Home screen** (or **Install app**). It opens full-screen like an app.
- **From the LawPrep app:** Settings → About → **Content admin** opens the same page in the browser. It still asks for the admin token, so the button is harmless on her phone.
