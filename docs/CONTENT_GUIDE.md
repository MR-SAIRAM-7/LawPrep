# LawPrep — Content guide

How to write, check and release TG LAWCET questions, concept cards and study notes. **The quality of this content decides whether the app helps.**

Content reaches the app in three ways:

1. **Automatic:** the backend writes and checks new practice sets, cards, study notes and a weekly model paper every day ([DEPLOYMENT.md](DEPLOYMENT.md)). It follows the TG LAWCET topic mix from the previous-year papers you upload.
2. **Previous-year papers:** paste them on the admin page (**PYQ papers**). This is the fastest route for official papers; see [§10](#10-previous-year-papers-on-the-admin-page).
3. **Authored in this repository:** the pipeline below (CSV / YAML → validate → starter pack or upload).

## The pipeline

```
Google Sheet  ──export CSV──►  content/questions/*.csv ─┐
content/sets.csv  (one row per set)                     ├─► npm run content:validate
content/passages.yaml  (legal comprehension passages)   │      (shared Zod schema + QA rules)
content/cards/**/*.yaml  (one card per file)            │
content/materials/**/*.yaml  (one study note per file)  │
content/exam-profiles.yaml                              ┘
                                                              │
                                   npm run content:build ─────┼─► assets/seed/seed.json  (starter pack in the app)
                                                              │   content/build/          (per-set JSON, manifest)
                                   npm run content:upload ────┴─► LawPrep backend  (reviewed content only)
```

## 1. Sets — `content/sets.csv`

| Column                           | Notes                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------ |
| `id`                             | Permanent, uppercase, e.g. `TG-2025-5Y-S1` or `CA-2026-12-03`                              |
| `title`                          | Shown in the app                                                                           |
| `kind`                           | `pyq_paper`, `mock`, `topic_set`, `current_affairs`, `reasoning`, `card_check`             |
| `section`                        | `GK_MA`, `CURRENT_AFFAIRS`, `LAW_APTITUDE`, or empty for mixed papers                      |
| `exam`, `year`, `level`, `shift` | For PYQs: `TG_LAWCET`, year, `5Y`, shift number. Originals: `ORIGINAL`                     |
| `exam_profile_id`                | `TG_LAWCET_5Y` (mocks use its duration)                                                    |
| `duration_min`                   | Optional override (e.g. a short mock)                                                      |
| `release_at`                     | ISO date-time with timezone, e.g. `2026-12-14T06:00:00+05:30`. Hidden on phones until then |
| `status`                         | `draft` (never built or uploaded), `published`, `retired` (hidden, history kept)           |
| `bundle`                         | `yes` to include in the app's starter pack                                                 |

## 2. Questions — Google Sheet → `content/questions/*.csv`

Keep the Google Sheet as the editing tool. Export each tab as CSV into `content/questions/` (any file name) and commit it.

| Column                  | Notes                                                                                                                                                                  |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                    | Permanent: `{EXAM}-{YEAR}-{LEVEL}-S{SHIFT}-Q{NNN}` (e.g. `TG-2025-5Y-S1-Q045`), originals `CA-2026-12-03-Q05`. **Never reuse or delete an id**; retire the set instead |
| `set_id`                | Must exist in `sets.csv`                                                                                                                                               |
| `position`              | Order in the set (unique within the set)                                                                                                                               |
| `section`, `topic`      | Exact tags from the taxonomy below                                                                                                                                     |
| `subtopic`              | Free text (optional)                                                                                                                                                   |
| `difficulty`            | `easy`, `medium`, `hard`                                                                                                                                               |
| `passage_id`            | For passage-based questions: the id of a passage in `content/passages.yaml` (optional)                                                                                 |
| `q_en`, `q_te`          | Question text                                                                                                                                                          |
| `list1_en`, `list1_te`  | Matching questions only: List I items separated by `\|`, e.g. `Res judicata \| Caveat emptor \| …` (shown as a, b, c…)                                                 |
| `list2_en`, `list2_te`  | Matching questions only: List II items separated by `\|` (shown as i, ii, iii…)                                                                                        |
| `opt_1_en` … `opt_4_en` | Options, numbered as in the exam (`opt_a_en` … `opt_d_en` also work)                                                                                                   |
| `opt_1_te` … `opt_4_te` | Telugu options                                                                                                                                                         |
| `correct`               | `1`–`4` as in the official key (letters `A`–`D` also accepted)                                                                                                         |
| `expl_en`, `expl_te`    | Explanation. **Required for Part C** — cite the Article, section or case                                                                                               |
| `source`                | e.g. `TG LAWCET 2025 5Y, official final key`                                                                                                                           |
| `law_version_note`      | When the answer depends on a law that changed (IPC → BNS, etc.)                                                                                                        |
| `review_status`         | `draft`, `reviewed`, or `sample` (demo only). `ai_verified` is reserved for the backend's generator                                                                    |
| `author`, `reviewer`    | Reviewer must be a different person; required when `reviewed`                                                                                                          |

### Passage-based questions

TG LAWCET Part C has 10 questions on legal comprehension passages. Write each passage once in `content/passages.yaml`:

```yaml
- id: TG-2025-5Y-PASSAGE-1
  title: Consent as a defence # optional
  text:
    en: >-
      The passage text…
    te: >-
      Telugu text…
```

Then put its id in the `passage_id` column of every question that uses it. The app shows the passage above each of those questions.

### Matching-items questions

Fill `list1_en` and `list2_en` (and the Telugu versions), then write the options as codes, e.g. `a-iii, b-i, c-iv, d-ii`. See `SAMPLE-LAW-01-Q014` in `content/questions/sample.csv`.

## 3. Concept cards — `content/cards/<topic>/<slug>.yaml`

One file per card. Copy an existing card as a template. Fields:

```yaml
id: CARD-CONST-ART21 # permanent
section: LAW_APTITUDE
topic: CONSTITUTION
subtopic: Fundamental Rights
title: { en: '...', te: '...' }
explanation: { en: '...', te: '...' } # plain language, original wording
example: { en: '...' } # optional
keyReferences: # Articles, sections, maxims, cases
  - { label: Article 21, detail: Life and personal liberty }
remember: { en: '...', te: '...' } # one-line takeaway
trap: { en: '...' } # common misconception (optional)
questionIds: [TG-2025-5Y-S1-Q045] # questions that practise this concept
quickCheckIds: [TG-2025-5Y-S1-Q045] # 1–2 shown on the card
syllabus: # map to HER actual Telangana Intermediate textbooks (optional)
  - { board: TGBIE, year: INTER_2, subject: CIVICS, textbookEdition: '2024', chapter: '...' }
sources: ['Constitution of India, Article 21 (India Code)']
lawVersionDate: '2024-07-01' # when the law can change
reviewStatus: draft | reviewed | sample
reviewer: '...' # required when reviewed
version: 1
```

Write from primary sources (Constitution, bare Acts on India Code) and standard textbooks, **in your own words**. Do not copy coaching sites or textbook passages. Map cards to the Telangana (TGBIE) textbooks she uses.

## 3a. Study notes — `content/materials/<topic>/<slug>.yaml`

A study note is a few minutes of structured reading on one sub-area, linked to cards and questions. Copy `content/materials/constitution/fundamental-rights-overview.yaml` as a template:

```yaml
id: MAT-CONST-FR-OVERVIEW # permanent
section: LAW_APTITUDE
topic: CONSTITUTION
title: { en: '...', te: '...' }
summary: { en: '...' } # two or three sentences
readMinutes: 6
sections: # 1–12 parts: heading, paragraph, optional bullets
  - heading: { en: '...' }
    body: { en: '...' }
    bullets: [{ en: '...' }]
keyPoints: [{ en: '...' }]
keyReferences: [{ label: Article 32, detail: Right to constitutional remedies }]
cardIds: [CARD-CONST-ART21] # must exist
questionIds: [SAMPLE-LAW-01-Q001] # must exist
sources: ['Constitution of India, Part III (India Code)']
reviewStatus: draft | reviewed | sample
version: 1
```

## 4. Topic taxonomy

Topics are data, not code. The exam profile (`content/exam-profiles.yaml`, and the admin page's **Exam blueprint** tab on the server) lists each part's topics with a tag, a label and a weight (expected questions per paper). The validator, the backend's generator and the app all read that list; the app receives changes through sync, so a new topic needs no app update. The three parts themselves (Part A `GK_MA`, Part B `CURRENT_AFFAIRS`, Part C `LAW_APTITUDE`) are the official TG LAWCET structure.

Current tags:

- **GK_MA (Part A):** `HISTORY`, `GEOGRAPHY`, `ECONOMICS`, `POLITY`, `SCIENCE_TECH`, `ARTS_CULTURE`, `IMPORTANT_DAYS`, `TELANGANA` (Telangana GK), `LOGICAL_REASONING`, `NUMBER_SERIES`, `DIRECTION_DISTANCE`, `ARRANGEMENTS`, `ANALOGIES`, `SYLLOGISM`, `PUZZLES`, `BASIC_NUMERICAL`
- **CURRENT_AFFAIRS (Part B):** `AWARDS`, `SPORTS`, `SCIENCE_TECH_CA`, `POLITY_CA`, `ECONOMY_CA`, `SCHEMES`, `INTERNATIONAL`, `LEGAL_NEWS`, `APPOINTMENTS`, `DAYS_EVENTS`
- **LAW_APTITUDE (Part C):** `CONSTITUTION`, `LEGAL_TERMS`, `LEGAL_MAXIMS`, `CONTRACT`, `CRIMINAL_LAW`, `TORTS`, `LEGAL_REASONING`, `INTERNATIONAL_LAW`, `LABOUR_LAW`, `IPR`, `OTHER_LAWS`, `LEGAL_GK`

> The Part A reasoning tags and all weights are estimates: tag past TG papers first, then adjust the profile. Once previous-year papers are uploaded, their real mix steers generation automatically. Tags use capital letters, digits and underscores; the validator rejects tags that are not in the profile.

## 5. What the validator checks

**Errors (block build and upload):** schema problems · duplicate ids · correct key not among options · duplicate option keys or texts · topic not in its section · missing explanation for Part C · set not listed in `sets.csv` · duplicate positions · unknown exam profile · card linking to an unknown question · `reviewed` without a reviewer · reviewer = author.

**Warnings:** duplicate question text · missing Telugu · option count differs from the exam profile · one answer letter correct in more than 40% of an original set (12+ questions).

Use `--strict` to fail on warnings and `--verbose` to list every warning.

## 6. Quality checklist (per question)

- [ ] Wording matches the official paper (PYQs)
- [ ] Answer matches the **official final key** for the correct shift
- [ ] Exactly one correct option
- [ ] Telugu proofread (extracted PDF Telugu is often garbled — retype if needed). The TG paper prints English and Telugu together, so Telugu matters
- [ ] Explanation verified against a primary source
- [ ] Law-version note added where the law changed
- [ ] Reviewed by someone other than the author

## 7. Weekly routine

1. Write and review three sets in one sitting.
2. Export the sheet to `content/questions/`, run `npm run content:validate`, fix errors.
3. Run `npm run content:upload -- --dry-run`, check the list, then `npm run content:upload` (needs `LAWPREP_API_URL` and `LAWPREP_ADMIN_TOKEN`). Set `release_at` 6–8 days ahead for a buffer.
4. Open the app on a test phone and spot-check one set.
5. Commit the CSV / YAML changes.

The backend bumps a set's version whenever its content changes, so corrections reach the phone automatically without touching her history. A quicker way to fix a single key is the admin page: open the set and change its correct option.

## 8. Releasing a new starter pack

Change `bundle` in `sets.csv` (or the bundled content), run `npm run content:build`, commit `assets/seed/seed.json`. The seed version increases only when the content changed; CI fails if the committed seed is stale.

## 9. Copyright and privacy

- This repository is **public**. Before committing PYQ content, check the conducting bodies' terms. If in doubt, keep PYQs in `content/private/` (git-ignored) or a private repository and upload from there.
- Never commit source PDFs, keys or personal data.
- **Sample content** (`review_status: sample`) is demo material written for the skeleton. Replace it with reviewed content before relying on it; `npm run content:build -- --no-samples` leaves it out.

## 10. Previous-year papers on the admin page

Admin page → **PYQ papers**: enter the year and shift, paste the CSV (columns as in §2, without `id`, `set_id` or `position` — they are generated), tick _"The answers are from the official final key"_, then **Check** and **Import paper**.

- Passages can be given inline: `passage_id` on every question that uses the passage, and `passage_en` (plus `passage_te`, `passage_title`) on the first one.
- Explanations are optional. After importing, open the paper and choose **Write missing explanations with AI**: the generator explains the official answer and flags any question where it disagrees with the key instead of changing it.
- The paper becomes a timed mock in the app (Mocks → _Previous-year TG LAWCET papers_), feeds "previous-year papers only" practice, and from about 30 tagged questions per part it sets the topic mix that automatic generation follows (admin page → **Coverage**).

## 11. Automatic content and its checks

Generated items are labelled **AI-written · auto-checked** in the app and stored with `review_status: ai_verified`. Each question passed: the shared schema, the QA rules in §5, a duplicate check against everything on the server, and an independent check in which a second model call answers it without seeing the key; disagreement, low confidence or a reported problem drops it. Cards and notes are reviewed for accuracy before they are kept. Current-affairs questions are written only from recent news headlines and cite their source.

Automatic checks reduce errors; they do not replace a person. Read a few new questions each week on the admin page (**Review**), approve what you have checked (it becomes `reviewed`), and act on problem reports from the app.
