# LawPrep — Content guide

How to write, check and release questions and concept cards. **The quality of this content decides whether the app helps.**

## The pipeline

```
Google Sheet  ──export CSV──►  content/questions/*.csv ─┐
content/sets.csv  (one row per set)                     ├─► npm run content:validate
content/passages.yaml  (legal comprehension passages)   │      (shared Zod schema + QA rules)
content/cards/**/*.yaml  (one card per file)            │
content/exam-profiles.yaml                              ┘
                                                              │
                                   npm run content:build ─────┼─► assets/seed/seed.json  (starter pack in the app)
                                                              │   content/build/          (per-set JSON, manifest)
                                   npm run content:upload ────┴─► Supabase  (reviewed content only)
```

## 1. Sets — `content/sets.csv`

| Column                           | Notes                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `id`                             | Permanent, uppercase, e.g. `AP-2025-5Y-S1` or `CA-2026-12-03`                               |
| `title`                          | Shown in the app                                                                            |
| `kind`                           | `pyq_paper`, `mock`, `topic_set`, `current_affairs`, `reasoning`, `card_check`              |
| `section`                        | `GK_MA`, `CURRENT_AFFAIRS`, `LAW_APTITUDE`, or empty for mixed papers                       |
| `exam`, `year`, `level`, `shift` | For PYQs: `AP_LAWCET` / `TG_LAWCET`, year, `5Y` / `3Y`, shift number. Originals: `ORIGINAL` |
| `exam_profile_id`                | `AP_LAWCET_5Y` or `TG_LAWCET_5Y` (mocks use its duration)                                   |
| `duration_min`                   | Optional override (e.g. a short mock)                                                       |
| `release_at`                     | ISO date-time with timezone, e.g. `2026-12-14T06:00:00+05:30`. Hidden on phones until then  |
| `status`                         | `draft` (never built or uploaded), `published`, `retired` (hidden, history kept)            |
| `bundle`                         | `yes` to include in the app's starter pack                                                  |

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
| `review_status`         | `draft`, `reviewed`, or `sample` (demo only)                                                                                                                           |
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
questionIds: [AP-2025-5Y-S1-Q045] # questions that practise this concept
quickCheckIds: [AP-2025-5Y-S1-Q045] # 1–2 shown on the card
syllabus: # map to HER actual textbooks (optional)
  - { board: TGBIE, year: INTER_2, subject: CIVICS, textbookEdition: '2024', chapter: '...' }
sources: ['Constitution of India, Article 21 (India Code)']
lawVersionDate: '2024-07-01' # when the law can change
reviewStatus: draft | reviewed | sample
reviewer: '...' # required when reviewed
version: 1
```

Write from primary sources (Constitution, bare Acts on India Code) and standard textbooks, **in your own words**. Do not copy coaching sites or textbook passages. Keep AP (BIEAP) and Telangana (TGBIE) textbook mappings separate.

## 4. Topic taxonomy

> The official TG syllabus gives no topic list. The Part A reasoning tags below are provisional: tag the past TG papers first, then keep only the tags that actually appear.

- **GK_MA (Part A):** `HISTORY`, `GEOGRAPHY`, `ECONOMICS`, `POLITY`, `SCIENCE_TECH`, `ARTS_CULTURE`, `IMPORTANT_DAYS`, `LOGICAL_REASONING`, `NUMBER_SERIES`, `DIRECTION_DISTANCE`, `ARRANGEMENTS`, `ANALOGIES`, `SYLLOGISM`, `PUZZLES`, `BASIC_NUMERICAL`
- **CURRENT_AFFAIRS (Part B):** `AWARDS`, `SPORTS`, `SCIENCE_TECH_CA`, `POLITY_CA`, `ECONOMY_CA`, `SCHEMES`, `INTERNATIONAL`, `LEGAL_NEWS`, `APPOINTMENTS`, `DAYS_EVENTS`
- **LAW_APTITUDE (Part C):** `CONSTITUTION`, `LEGAL_TERMS`, `LEGAL_MAXIMS`, `CONTRACT`, `CRIMINAL_LAW`, `TORTS`, `LEGAL_REASONING`, `INTERNATIONAL_LAW`, `LABOUR_LAW`, `IPR`, `OTHER_LAWS`, `LEGAL_GK`

Defined in `src/domain/content/taxonomy.ts`; the validator rejects anything else.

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
3. Run `npm run content:upload -- --dry-run`, check the list, then `npm run content:upload`. Set `release_at` 6–8 days ahead for a buffer.
4. Open the app on a test phone and spot-check one set.
5. Commit the CSV / YAML changes.

The upload script bumps a set's version whenever its content changes, so corrections reach the phone automatically without touching her history.

## 8. Releasing a new starter pack

Change `bundle` in `sets.csv` (or the bundled content), run `npm run content:build`, commit `assets/seed/seed.json`. The seed version increases only when the content changed; CI fails if the committed seed is stale.

## 9. Copyright and privacy

- This repository is **public**. Before committing PYQ content, check the conducting bodies' terms. If in doubt, keep PYQs in `content/private/` (git-ignored) or a private repository and upload from there.
- Never commit source PDFs, keys or personal data.
- **Sample content** (`review_status: sample`) is demo material written for the skeleton. Replace it with reviewed content before relying on it; `npm run content:build -- --no-samples` leaves it out.
