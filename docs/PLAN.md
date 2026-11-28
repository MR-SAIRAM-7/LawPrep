# LawPrep — Product and Engineering Plan (v2)

> **What:** an offline-first Android app that coaches one learner through the **5-year LLB TG LAWCET** (Telangana): learn concepts, practise, take realistic mocks, review mistakes, remember through spaced revision, and see honest progress.
>
> **Who:** first user is an Intermediate 2nd-year (CEC) student. Version 1 is for one learner, not a public launch.
>
> **When:** plan v2 written **28 Nov 2026**. The exam is expected around **May 2027** (about 24 weeks away). Feature freeze **21 Feb 2027**.
>
> **How:** React Native + Expo (TypeScript), built in the cloud with **EAS Build**, content served from **Supabase**, authored in Google Sheets / YAML and validated by scripts in this repo.

This document merges the original plan and the _Learning and Gamification Addendum_, moves the stack from native Kotlin to React Native + Expo, and adds a set of improvements (summarised in [section 3](#3-what-changed-from-v1)). Engineering conventions live in [ARCHITECTURE.md](ARCHITECTURE.md); content authoring lives in [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

---

## Contents

1. [Goals, non-goals and success](#1-goals-non-goals-and-success)
2. [Product principles](#2-product-principles)
3. [What changed from v1](#3-what-changed-from-v1)
4. [Exam facts the app must match](#4-exam-facts-the-app-must-match)
5. [Timeline and phases](#5-timeline-and-phases)
6. [Feature list by phase](#6-feature-list-by-phase)
7. [Screens and user flows](#7-screens-and-user-flows)
8. [Test engine](#8-test-engine)
9. [Review, revision and case files](#9-review-revision-and-case-files)
10. [Learn: the concept library](#10-learn-the-concept-library)
11. [Analytics](#11-analytics)
12. [Mastery tiers](#12-mastery-tiers)
13. [Gamification](#13-gamification)
14. [Content plan](#14-content-plan)
15. [Technical architecture](#15-technical-architecture)
16. [Data model](#16-data-model)
17. [Sync design](#17-sync-design)
18. [Build, release and updates (EAS)](#18-build-release-and-updates-eas)
19. [Security and privacy](#19-security-and-privacy)
20. [Testing and QA](#20-testing-and-qa)
21. [Performance and accessibility budget](#21-performance-and-accessibility-budget)
22. [Risks and mitigations](#22-risks-and-mitigations)
23. [Open questions](#23-open-questions)
24. [Next steps checklist](#24-next-steps-checklist)
25. [Appendix: default configuration values](#appendix-a-default-configuration-values)
26. [Appendix: sources](#appendix-b-sources)

---

## 1. Goals, non-goals and success

### Goals

- **Learn** each syllabus concept in short, original, reviewed cards (English and Telugu).
- **Practise** with real exam-style questions: past-year papers (PYQs) plus new sets every 2 to 3 days.
- Take **timed mocks** that behave like the real computer-based test.
- **Review** every answered question with explanations, and turn mistakes into scheduled revision.
- **Track progress honestly**: first-attempt performance, weak topics, mastery over time.
- Keep **current affairs** fresh for the 2027 exam.
- Work **fully offline**, in **English and Telugu**, on low-end Android phones.

### Non-goals (version 1)

- No AI-generated questions or explanations at runtime. A person writes or reviews everything.
- No social features, public leaderboards, chat, ads or payments.
- No iOS release (React Native keeps that door open for later).
- No public launch.

### Success looks like

- She uses it on most days and takes about one full mock per week.
- **First-attempt** mock scores on fresh papers trend upward.
- She can name her three weakest topics from the app and watch them move to Bronze, Silver and Gold.
- Every wrong answer leads somewhere useful: a concept card, a revision slot, or a targeted practice set.

---

## 2. Product principles

1. **A learning coach, not a question bank with points.** The loop is **Learn → Practise → Review → Remember → Demonstrate mastery**.
2. **Measure honestly.** Separate first exposures from repeats everywhere. Repeating a paper measures memory, not ability.
3. **Offline first.** The phone's local database is the source the UI reads. Sync is a background convenience.
4. **Content quality beats feature count.** Official answer keys, primary legal sources, a second reviewer, and a correction flow that never loses history.
5. **Data, not code.** Exam pattern, answer keys, thresholds and gamification numbers live in data or config, so they can change without rewriting logic.
6. **Wellbeing over engagement.** Gamification is optional, rewards learning actions only, pauses for board exams, and steps back in the final weeks.
7. **Build small, ship early.** She should be practising on a real build within four weeks while features keep arriving.

---

## 3. What changed from v1

| Area           | v1                                  | v2 (this plan)                                                                                                                    | Why                                                                                                                                   |
| -------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Stack          | Kotlin, Jetpack Compose, Room, Hilt | **React Native + Expo (TypeScript)**, expo-router, expo-sqlite + Drizzle ORM, Zustand                                             | Cloud builds on EAS (no Android Studio or emulator needed), instant testing on a phone with Expo Go, one language for app and tooling |
| Builds         | Local Gradle                        | **EAS Build** profiles (`preview` APK, `production` AAB)                                                                          | Works on a low-resource laptop                                                                                                        |
| Updates        | New APK for every fix               | **EAS Update** (over-the-air JavaScript updates), added once the EAS project exists                                               | Fix a bug in minutes without reinstalling                                                                                             |
| Content schema | Described in prose                  | **One Zod schema** in `src/domain/content/schema.ts`, shared by the app, the seed loader, the sync parser and the content scripts | One source of truth; invalid content cannot reach the phone                                                                           |
| Tooling        | Python scripts                      | **TypeScript scripts** (`npm run content:*`)                                                                                      | One toolchain, typed against the same schema                                                                                          |
| Exam pattern   | Hard assumptions                    | **Exam profiles** (TG, plus AP) as data; TG checked against the official 2026 documents                                           | Pattern can change each year; data, not code                                                                                          |
| Question types | Plain multiple choice               | **Options numbered 1–4**, **passage-based** questions, **matching items** (List I / List II), **English + Telugu together** mode  | These are the formats the official TG documents describe                                                                              |
| Learning       | Question bank first                 | **Concept cards** in the MVP, linked many-to-many with questions                                                                  | From the addendum: learn before you drill                                                                                             |
| Answer data    | Selected option                     | Selected option **plus confidence** (sure / unsure / guess) in practice                                                           | Finds misconceptions ("sure but wrong") and lucky guesses                                                                             |
| Corrections    | "Answer corrected" label            | Response stores the key **at answer time**; the label appears automatically when the current key differs                          | No extra bookkeeping                                                                                                                  |
| Mocks          | Score and sections                  | Adds **pacing checkpoints** (where she was at 30 / 60 minutes)                                                                    | Time management is a common reason for lost marks                                                                                     |
| Gamification   | —                                   | Addendum rules: idempotent **XP ledger**, daily cap, streak with rest tokens, **board-exam mode**                                 | Motivation without grinding                                                                                                           |
| Quality loop   | Manual                              | **"Report a problem"** button on every question (Phase 2) and **CI validation** on every push                                     | Errors are found and fixed faster                                                                                                     |
| Backup         | Login (Phase 3)                     | **Export / import a backup file** (Phase 2), login sync later                                                                     | Cheaper, works without accounts                                                                                                       |

### Things the original idea was missing (now covered)

- A **learning layer** (concept cards, textbook mapping) instead of only testing.
- **Spaced revision** so mistakes come back at 1, 3, 7 and 14 days.
- **Honest analytics** that do not reward memorising the same paper.
- **Content operations**: sourcing, verification, review, versioned corrections and drip release. This is the real bottleneck.
- **Exam-day readiness**: instructions, navigation practice, pacing, and an exam-day checklist.
- **Board-exam mode** so the app does not compete with Inter board exams.
- **Privacy and safety** for a minor, and keeping keys and copyrighted material out of a public repository.
- **Operational resilience**: Supabase free-plan pausing, backups, crash visibility.

---

## 4. Exam facts the app must match

The target exam is **TG LAWCET (5-year LL.B.)**. The facts below marked _official_ come from the TG LAWCET-2026 syllabus and instruction booklet at `lawcet.tgche.ac.in`. Re-check them when the 2027 notification is published (expected around February 2027).

| Item                          | Detail                                                                                                                        | Source             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| Questions / marks             | 120 questions, 120 marks                                                                                                      | Official           |
| Duration                      | 90 minutes                                                                                                                    | Official           |
| Negative marking              | **None** ("There is no negative mark for incorrect answer") — never leave a question blank                                    | Official           |
| Part A                        | General Knowledge and Mental Ability: **30**                                                                                  | Official           |
| Part B                        | Current Affairs: **30**                                                                                                       | Official           |
| Part C                        | Aptitude for the Study of Law: **60**, of which **10 are based on legal comprehension passages**                              | Official           |
| Level                         | Intermediate (10+2) for the 5-year course; Part C assumes elementary knowledge of basic legal principles and the Constitution | Official           |
| Question types                | Objective: **multiple choice and matching items**                                                                             | Official           |
| Options                       | Four, **numbered 1, 2, 3 and 4**; exactly one correct                                                                         | Official           |
| Medium                        | The paper is set **in English and Telugu together** (or English and Urdu)                                                     | Official           |
| Mode                          | Online (computer-based)                                                                                                       | Official           |
| 2026 exam day                 | 18 May 2026; the 5-year paper ran 4:00–5:30 PM                                                                                | Official (2026)    |
| Competition (TG 2026, 5-year) | About 14,000 registered, about 6,000 qualified, roughly 2,100–2,900 seats. Rank matters.                                      | Unofficial reports |

**What the official syllabus does _not_ say.** It gives **no topic list** for any part. In particular, "Mental Ability" is not broken down: number series, syllogisms, puzzles and similar lists found on coaching sites are unofficial. The real topic mix must come from **tagging past TG papers** (see [section 14](#14-content-plan)). Until then, the Part A reasoning tags in the taxonomy are provisional.

**Part C in practice:** legal terms and maxims, the Constitution, contracts, crimes and torts, and other basic laws appear in past papers; 10 questions are passage-based reasoning. Which criminal-law codes are expected is not stated (the IPC, CrPC and Evidence Act were replaced from 1 July 2024 by the Bharatiya Nyaya Sanhita, Bharatiya Nagarik Suraksha Sanhita and Bharatiya Sakshya Adhiniyam), so questions that depend on section numbers carry a law-version note.

**How the app mirrors this:** options shown as 1–4; a passage card above passage questions; a List I / List II table for matching questions; an "English + Telugu" display mode like the printed paper; no negative marking in scoring; a 90-minute, 120-question mock.

**AP LAWCET** is kept as a second exam profile but has **not** been checked against the AP bulletin.

---

## 5. Timeline and phases

Content work runs **in parallel from day one**. Adjust dates once her Inter board exam dates are known (usually Feb–Mar).

| Phase                                    | Dates                | Goal                                                                                                                     |
| ---------------------------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **0. Setup**                             | 24 Nov – 30 Nov 2026 | Confirm the state, collect PYQs and keys, set up the repo (done), Supabase project, content sheet                        |
| **1. MVP — learning value first**        | 1 Dec – 27 Dec       | Offline practice and mocks, results, review, basic analytics, concept cards, starter content                             |
| **2. Live content + light gamification** | 28 Dec – 24 Jan      | Supabase sync, scheduled sets, notifications, bookmarks, notes, error tags, revision queue, streaks, XP, daily challenge |
| **3. Insight + deeper learning**         | 25 Jan – 21 Feb      | Mastery map, case files, weekly Final Hearing, planner, backup, polish                                                   |
| **Feature freeze**                       | **21 Feb 2027**      | After this: bug fixes and content only                                                                                   |
| **4. Run**                               | 22 Feb – exam        | Content drops, mock-heavy final stretch, exam-day info. Light use during boards                                          |

### Content milestones (parallel track)

| By     | Questions                                                                          | Concept cards                           |
| ------ | ---------------------------------------------------------------------------------- | --------------------------------------- |
| 27 Dec | 2 full PYQ papers verified against official keys + 100 original practice questions | 30 cards (highest-weight Part C topics) |
| 24 Jan | 4–6 PYQ papers; drops every 2–3 days running                                       | 60 cards                                |
| 21 Feb | 8+ PYQ papers or equivalents; 3 weeks of drops scheduled ahead                     | 100 cards                               |

### Phase acceptance criteria

**Phase 1 (MVP) is done when:**

- She can complete a full 120-question, 90-minute mock **with no internet**.
- Killing the app mid-test and reopening resumes with the correct time left.
- The result screen shows score, section scores, unanswered count, time taken and pacing.
- She can review every question with her answer, the correct answer and the explanation.
- At least two full PYQ papers are bundled and verified against the official keys.
- A wrong answer links to at least one relevant concept card where one exists.
- A weak topic on the Progress screen opens its card(s) and then launches targeted practice.

**Phase 2 is done when:**

- A set scheduled for a future date appears after that time with no app update.
- She gets a "new set available" notification.
- A corrected answer in Supabase updates her review screen without losing history.
- The same action can never award XP twice (restart, offline, retry).
- Board-exam mode pauses streak accounting and lowers targets without deleting progress.
- Gamification can be switched off without hiding any learning content.

**Phase 3 is done when:**

- Progress names her weakest topics and shows a trend of first-attempt scores.
- Mastery tiers use fresh-question evidence across multiple sessions.
- Repeating a mock paper never changes first-attempt personal bests.
- Her progress survives reinstalling the app (backup file or login).

---

## 6. Feature list by phase

### Phase 1 — must have

- Local SQLite database seeded from a bundled starter pack
- **Practice mode**: choose section → topic → count; instant feedback, explanation, optional confidence
- **Full mock mode**: 120 questions, 90-minute timer, palette, mark for review, clear response
- **Section tests**: proportional timer (about 45 s per question)
- **Result** and **Review** screens (filters: wrong, skipped, correct, flagged, section, topic)
- **Basic analytics**: section and topic accuracy, time per question, first-attempt toggle
- **Learn**: concept card list by topic, card view with quick checks, "Learn this concept" links
- English / Telugu / **both together** content modes; bundled Noto Sans Telugu
- Exam-style question formats: options numbered **1–4**, **passage-based** questions, **matching items**
- Resume an unfinished test; works offline

### Phase 2 — should have

- Supabase **sync** with scheduled `release_at`; local "new set" notification
- **Bookmarks**, personal **notes**, **error tags** (didn't know, careless, time, guessed)
- **Revision queue** (Leitner boxes 1 / 3 / 7 / 14 days)
- **Current affairs** sets filterable by month; **announcements** banner
- **Streaks** with rest-day token, **board-exam mode**, **XP ledger**, levels, **daily 10-question challenge**, behaviour badges
- **Maxim / case of the day** card on Home
- **Report a problem** on a question
- **Backup**: export and import a progress file

### Phase 3 — could have

- **Syllabus map** with Bronze / Silver / Gold mastery
- **Case files** view over wrong answers and their revision items
- **Weekly Final Hearing** (one full mock) and **beat-your-past-self** weekly comparisons
- **Study planner**: countdown, daily targets, weekly plan from weak topics
- **Quick memory games**: maxim matching, case–principle matching, Article flashcards
- Login-based progress sync (Supabase Auth); dark mode and font-size controls

### Later / optional

- Rank-band estimator from past cut-offs
- Real-world milestone reminders agreed with family (outside the scoring system)
- Sibling challenge with separate profiles and consent; no public leaderboards
- Android home-screen widget, richer animations, other law entrance exams

---

## 7. Screens and user flows

### Navigation

Bottom tabs: **Home · Learn · Practice · Mocks · Progress**. Settings, Revision, Current affairs and Planner open from Home.

| Screen           | Contents                                                                                                                                                                           |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Home**         | Exam countdown, resume unfinished test, today's plan (revision due, daily challenge, new sets), weakest topic shortcut, maxim of the day, announcement banner, streak (if enabled) |
| **Learn**        | Topics grouped by section; concept cards with status (new, read, checked, mastered)                                                                                                |
| **Concept card** | Explanation, example, key Articles / sections / cases, "Remember this", common trap, quick check, linked practice                                                                  |
| **Practice**     | Section → topic → count; "My wrong questions", "Bookmarked", "Current affairs by month"                                                                                            |
| **Mocks**        | Full papers and mocks with status and best first-attempt score                                                                                                                     |
| **Instructions** | Exam rules, palette legend, no-negative-marking reminder                                                                                                                           |
| **Test**         | Question, options, timer, palette, mark for review, clear, previous / next, language toggle, submit                                                                                |
| **Result**       | Score, section bars, unanswered count, time per section, pacing checkpoints, review button                                                                                         |
| **Review**       | Filterable list; per question: her answer vs correct, explanation, source, Learn link, bookmark, error tag, note, "Answer corrected" label                                         |
| **Progress**     | First-attempt trend, section view, topic list sorted by weakness with "Learn" and "Practise" buttons, time view, error-tag mix, consistency                                        |
| **Revision**     | Today's due items                                                                                                                                                                  |
| **Settings**     | Exam profile (AP / TG), exam date, content language, gamification on/off, board-exam mode, reminders, backup, about                                                                |

### Key flows

1. **Take a mock:** Mocks → paper → instructions → test → submit → result → review.
2. **Daily practice:** Home → today's plan → session → instant feedback → summary → revision items added.
3. **Fix a weakness:** Progress → weak topic → concept card → quick check → targeted practice → revision queue.
4. **Wrong answer → concept:** Review → "Learn this concept" → card → practise this topic.
5. **New set arrives:** notification → Home card → take it → result → review.

---

## 8. Test engine

### Modes

| Mode                          | Timer                          | Feedback                  | Confidence prompt        | Purpose                 |
| ----------------------------- | ------------------------------ | ------------------------- | ------------------------ | ----------------------- |
| **Practice**                  | Optional                       | Instant, with explanation | Optional (on by default) | Learning                |
| **Section test**              | ~45 s × questions              | At the end                | Off                      | Focused drilling        |
| **Full mock**                 | Exam profile duration (90 min) | At the end                | Off (exam realism)       | Exam simulation         |
| **Daily challenge** (Phase 2) | None                           | At the end                | Optional                 | Habit + mixed retrieval |

### Palette states

`NOT_VISITED`, `NOT_ANSWERED`, `ANSWERED`, `MARKED`, `ANSWERED_AND_MARKED` — each with a colour, an icon and a count (colour is never the only signal).

### Rules

- **Timer from the clock, not a counter.** Store `started_at` and `deadline_at`; remaining time = `deadline − now`, clamped to `[0, duration]`. Rotation, backgrounding and process death cannot drift it. A clock moved backwards cannot grant more than the full duration.
- **Autosave** every answer change to SQLite immediately.
- **Resume**: an `IN_PROGRESS` attempt shows "Resume" on Home.
- **Auto-submit** when time ends, including on reopen after the deadline.
- **Scoring**: +1 correct, 0 otherwise. Store only the **selected option** (plus the key at answer time for the correction label). Correctness is always computed from the **current** key.
- **Submit warning** shows answered, unanswered and marked counts, and reminds her that blanks score nothing.
- **Time per question**: accumulated on-screen time.
- **Order**: fixed for PYQ papers; option shuffle off for PYQs.
- **Labels**: options are stored as A–D but shown as the exam profile says (TG: 1–4). Official keys written as 1–4 are accepted by the content tools.
- **Passages**: a passage card (collapsible) is shown above each question that uses it.
- **Matching items**: List I (a, b, c, d) and List II (i, ii, iii, iv) shown as a table; options are codes such as "a-iii, b-i, c-iv, d-ii".
- **Pacing checkpoints** for mocks: question index reached at 30 and 60 minutes, compared with an even pace (40 and 80).

### Edge cases

Phone call or backgrounding (the clock keeps running, as in the real exam) · process kill · low battery · Telugu text overflow (wrap and scroll) · very small screens · system font scaling up to 1.3×.

---

## 9. Review, revision and case files

### Saved per response

Attempt ID, question ID, position, selected option, key at answer time, confidence, time spent, flagged, visited, error tag, note (per question), answered timestamp, first-exposure flag.

### Review screen

- **Filters:** wrong, skipped, correct, bookmarked, flagged, section, topic, year, exam
- **Sort:** test order, time spent, most recent
- **Per question:** her answer and the correct one side by side, explanation, source (for example "AP LAWCET 2025, shift 1, Q45"), **Learn this concept**, bookmark, error tag picker, note
- **Actions:** "Retry my wrong questions", "Add to revision"
- **Corrections:** "Answer corrected" label when the current key differs from the key she saw

### Revision queue (Leitner)

Wrong, skipped and bookmarked questions return after **1, 3, 7 and 14 days**. Correct moves an item up a box; wrong sends it back to box 1. Clearing box 4 closes the item.

### Case files (Phase 3)

A case file is a **presentation layer** over a wrong or skipped response plus its revision item — no second scheduling system.

- Open cases show the reason (knowledge gap, careless, time pressure, guess) in neutral language.
- A case closes after a successful scheduled retrieval. For repeatedly missed or important items, a later follow-up or a fresh related question is required before the concept counts as mastered.

---

## 10. Learn: the concept library

### Target

Start with **60–100 reviewed cards**, prioritised by syllabus weight and observed weak spots. Thirty-seven taxonomy topics at 5–8 cards each would eventually need more than 100; grow from evidence.

### Card structure

Topic and subtopic · short title · plain-language explanation (original wording) · real-life or exam example · key Articles / sections / maxims / cases · "Remember this" · common trap · one or two quick-check questions · English and Telugu · source references, law version date and review status.

Write from primary sources (the Constitution, bare Acts) and standard textbooks, in original words. A second reviewer checks every legal card.

### Connections

- Every relevant question explanation shows **Learn this concept**.
- Weak topic → recommended card(s) → targeted practice.
- Cards and questions link many-to-many.
- Reading a card **never** marks a topic mastered; mastery needs retrieval on questions.
- Published cards are cached in SQLite and work offline; corrections sync from Supabase.

### Intermediate knowledge mapping

Map cards to her actual **board, class, subject, textbook edition and chapter** (start with Civics and Economics). Keep AP (BIEAP) and Telangana (TGBIE) mappings separate unless the textbooks match. A short diagnostic classifies each mapped concept as **already studied**, **needs revision** or **new** — familiarity is checked, not assumed.

---

## 11. Analytics

### Key principle

Every chart has a toggle: **First exposures only** (default) or **All attempts**. _First exposure_ = the first recorded response to that question in any mode. Mock personal bests use only the **first attempt of each paper**.

### Metrics

| Metric                | Definition                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------- |
| Score                 | Correct answers out of the test's total                                                        |
| Accuracy              | Correct ÷ attempted                                                                            |
| Attempt rate          | Attempted ÷ total (should approach 100% — no negative marking)                                 |
| Section scores        | Part A, B, C per test                                                                          |
| Topic accuracy        | Correct ÷ attempted per topic                                                                  |
| Time per question     | Average seconds, overall and per section                                                       |
| Slow and wrong        | Wrong answers that took more than 1.5× her average time                                        |
| Trend                 | Last N first-attempt mock scores plus a moving average                                         |
| Weak topics           | Accuracy below 50% with at least 10 attempted (configurable)                                   |
| Error-tag mix         | Share of wrong answers by tag                                                                  |
| **Confidence matrix** | Sure-and-wrong (misconception → concept card first), guess-and-right (lucky → revision anyway) |
| **Pacing**            | Questions reached at checkpoints vs an even pace                                               |
| Consistency           | Active days in the last 7 / 30 days, current streak                                            |
| Target progress       | Target score vs latest first-attempt average                                                   |

### Insight cards

Plain sentences with an action, for example: _"Constitution: 52% over 41 questions. Read 2 cards, then practise 10?"_

---

## 12. Mastery tiers

Each syllabus topic is a node on the syllabus map (Phase 3).

| Tier       | Default rule (configurable, validate in the pilot)                                                                                                         |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Bronze** | ≥ 10 fresh questions, ≥ 60% accuracy                                                                                                                       |
| **Silver** | ≥ 25 fresh questions, ≥ 70% accuracy, across ≥ 3 sessions                                                                                                  |
| **Gold**   | ≥ 40 fresh questions, ≥ 80% accuracy, across ≥ 4 sessions, **plus** a delayed retention check (correct on revision items ≥ 7 days after first seeing them) |

First-exposure results are the primary evidence; repeat performance is shown separately. Harder sets can unlock with mastery, but foundations and revision are **never** locked.

---

## 13. Gamification

Gamification reinforces the learning loop and can be switched off in Settings without hiding any learning content. Ask her whether she enjoys game elements before investing in visuals.

### XP rules

| Action                                  |  XP | Award rule                                                  | Daily cap? |
| --------------------------------------- | --: | ----------------------------------------------------------- | ---------- |
| Correct on first exposure to a question |  10 | Once per question, from its first recorded response         | Yes        |
| Correct on a repeat                     |   2 | At most once per question per day                           | Yes        |
| Clear a scheduled revision item         |  15 | Once per due cycle; repeats outside the queue don't qualify | Yes        |
| Tag why an answer was wrong             |   3 | Once per response                                           | Yes        |
| Finish the daily challenge              |  30 | For completion, not a perfect score                         | No         |
| Finish a full mock                      | 100 | First completion of each paper only                         | No         |
| Daily challenge three days running      |  25 | Once each time the condition is met                         | No         |

**Rules**

- Daily cap on _practice_ XP (default 500). Completion milestones sit outside the cap.
- No XP for time spent, opening screens or repeating completed items.
- **Idempotent ledger:** every award has a unique event key (for example `first:Q123`, `mock:AP-2025-5Y-S1`), so restarts, offline replays and duplicate callbacks cannot double-award.
- The ledger records the **rules version**. Totals can be **recomputed** from responses and attempts when rules change; the running total is a cache, never the source of truth.

### Levels (clearly fictional in-app ranks)

Law Aspirant → Courtroom Explorer → Junior Legal Scholar → Legal Scholar → Senior Legal Scholar → LAWCET Champion. No "Advocate" or "Judge" titles — those are real professional roles.

### Streaks, rest tokens, board-exam mode

- A streak day counts only after a **meaningful action**: daily challenge completed, a revision session completed, or the daily practice target met. Opening the app does not count.
- **Rest token**: earned every 7 streak days, capped at 2, auto-protects one missed day.
- **Board-exam mode** pauses streak accounting for a date range and lowers targets. Paused days neither extend nor break the streak.
- No shaming. Show 7- and 30-day consistency alongside the current streak.

### Daily challenge

10 mixed questions across the three parts (roughly proportional: 3 / 2 / 5), preferring unseen questions and topics due for practice. Questions used in the last 14 days are avoided.

### Badges (behaviour-based, reproducible)

| Badge               | Unlock rule                                                                         |
| ------------------- | ----------------------------------------------------------------------------------- |
| Comeback            | A previously weak topic rises above 70% on ≥ 15 fresh questions across ≥ 2 sessions |
| Careful             | No responses tagged "careless" in a completed mock (sample size shown)              |
| No blanks           | 100% attempt rate in a completed mock                                               |
| First full mock     | First 120-question mock completed                                                   |
| Board-exam survivor | A realistic board-mode weekly target completed                                      |

### Safety rules

No public leaderboards · reward learning, not time · cap repeatable XP · board-exam mode lowers targets · in the final weeks, prioritise revision, mocks, sleep and confidence over quests · age-appropriate and respectful · the game layer never replaces the syllabus, books, teachers or realistic mocks.

---

## 14. Content plan

**The code is the easy part. The question bank and concept cards decide whether the app helps her.** Full authoring instructions: [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

### Sources

1. **Official PYQs** from the AP and TG conducting bodies (5-year first; 3-year as harder practice).
2. **Official final answer keys only**, matched to the correct shift.
3. **Original questions and cards** written by you, especially current affairs and legal aptitude.
4. Never copy coaching-site or textbook questions or explanations. Check the conducting bodies' terms before sharing PYQs beyond personal use.

### Pipeline

```
Google Sheet (questions)      content/cards/*.yaml (concept cards)
        │ export CSV                   │
        ▼                              ▼
  content/questions/*.csv  ──►  npm run content:validate   (shared Zod schema + QA rules)
                                       │
                                npm run content:build  ──►  assets/seed/seed.json  (starter pack in the app)
                                       │                    content/build/*.json
                                npm run content:upload ──►  Supabase (version bump on change; reviewed only)
```

### Drip release

- Bundle a **starter pack** (2–3 PYQ papers + first cards) so the app works on day one.
- Release everything else through Supabase with `release_at`, including PYQ-derived topic sets.
- Mid-December to mid-May at one release every 2–3 days ≈ **60–70 drops**.

| Day                | Set type                                 | Size |
| ------------------ | ---------------------------------------- | ---- |
| Mon                | Current affairs quiz                     | 20   |
| Wed                | Law aptitude (one topic) + 2–3 new cards | 20   |
| Fri                | Reasoning and GK                         | 20   |
| Alternate weekends | Full PYQ paper as a mock                 | 120  |

### Topic taxonomy (exact tags)

- **Part A — GK and Mental Ability:** `HISTORY`, `GEOGRAPHY`, `ECONOMICS`, `POLITY`, `SCIENCE_TECH`, `ARTS_CULTURE`, `IMPORTANT_DAYS`, `LOGICAL_REASONING`, `NUMBER_SERIES`, `DIRECTION_DISTANCE`, `ARRANGEMENTS`, `ANALOGIES`, `SYLLOGISM`, `PUZZLES`, `BASIC_NUMERICAL`
- **Part B — Current Affairs:** `AWARDS`, `SPORTS`, `SCIENCE_TECH_CA`, `POLITY_CA`, `ECONOMY_CA`, `SCHEMES`, `INTERNATIONAL`, `LEGAL_NEWS`, `APPOINTMENTS`, `DAYS_EVENTS`
- **Part C — Aptitude for the Study of Law:** `CONSTITUTION`, `LEGAL_TERMS`, `LEGAL_MAXIMS`, `CONTRACT`, `CRIMINAL_LAW`, `TORTS`, `LEGAL_REASONING`, `INTERNATIONAL_LAW`, `LABOUR_LAW`, `IPR`, `OTHER_LAWS`, `LEGAL_GK`

The taxonomy lives in `src/domain/content/taxonomy.ts`; the validator rejects unknown tags.

**The Part A reasoning tags are provisional.** The official TG syllabus does not list mental-ability topics, so the first content task is to tag every Part A question in the available past TG papers and count them. Keep, merge or drop reasoning tags based on that count, and weight practice sets and any automatic question generation by the real mix, not by coaching-site lists.

### Quality checklist (enforced where possible)

- [ ] Wording matches the official paper (PYQs)
- [ ] Answer matches the **official final key** for the right shift
- [ ] Exactly one correct option, present among the options _(validator)_
- [ ] Telugu proofread, or explicitly missing _(validator warns)_
- [ ] Valid section and topic tags _(validator)_
- [ ] Law questions have a verified explanation citing the Article / section / case _(validator)_
- [ ] Law-version note where the law changed (IPC → BNS, etc.)
- [ ] Reviewed by someone other than the author; only `reviewed` rows can be uploaded _(upload script)_
- [ ] No duplicate question text _(validator, normalised hash)_
- [ ] Answer-position balance in original sets _(validator warns)_

### Known pitfalls

Multiple shifts with different keys · garbled Telugu from PDFs (proofread or retype) · stale current affairs · outdated law · PYQ memorisation (why analytics separates first exposures).

---

## 15. Technical architecture

### Stack

| Layer           | Choice                                             | Notes                                                                             |
| --------------- | -------------------------------------------------- | --------------------------------------------------------------------------------- |
| Framework       | **Expo SDK 58**, React Native, TypeScript (strict) | New Architecture, Hermes                                                          |
| Navigation      | **expo-router** (file-based, typed routes)         | Thin route files in `app/`                                                        |
| Local DB        | **expo-sqlite** + **Drizzle ORM**                  | Typed queries, generated SQL migrations                                           |
| Validation      | **Zod**                                            | Content schemas shared with tooling                                               |
| State           | **Zustand**                                        | Test session and settings (persisted to `expo-sqlite/kv-store`)                   |
| Charts          | **react-native-svg** with small custom components  | Light on low-end phones                                                           |
| Fonts           | Bundled **Noto Sans Telugu**                       | Consistent Telugu rendering across devices                                        |
| Notifications   | **expo-notifications** (local)                     | No push server needed for one user                                                |
| Remote          | **Supabase** REST (PostgREST) via `fetch`          | Read-only content with the anon key; `supabase-js` added only for Auth in Phase 3 |
| Builds          | **EAS Build**                                      | `preview` APK for direct install, `production` AAB                                |
| OTA updates     | **EAS Update**                                     | After `eas init` (see section 18)                                                 |
| Tests           | **Jest** (`jest-expo`)                             | Domain logic first                                                                |
| Lint / format   | ESLint (`eslint-config-expo`) + Prettier           | CI on every push                                                                  |
| Crash reporting | Optional: Sentry free tier                         | Add when the first real build ships                                               |

The app stays **Expo Go compatible** during development: scan a QR code and test on her phone without building an APK.

### Layers

```
app/ (routes)  ──►  src/features/* (screens, hooks)  ──►  src/services/* (use cases)
                                │                                 │
                                ▼                                 ▼
                          src/ui/* (design system)        src/repositories/*  ──►  src/db/* (Drizzle + SQLite)
                                                                  │
                    src/domain/* (pure TypeScript: scoring, timer, analytics, revision,
                                  XP, streaks, mastery, content schema) ◄── also used by tools/
```

**Dependency rule:** `domain` imports nothing from React Native, Expo or the database. Everything above may import `domain`. Screens never touch the database directly — they call services or repositories through hooks.

### Folder structure

```
app/                     expo-router routes (thin)
src/
  config/                exam profiles, thresholds, gamification rules, env
  domain/                pure logic + unit tests
    content/  exam/  analytics/  revision/  gamification/  mastery/
  db/                    Drizzle schema, client, migrations, seed import
  repositories/          content, attempts, revision, meta, cards
  services/              test session, sync, notifications
  features/              home, learn, practice, mocks, test, result, review, progress, settings
  ui/                    theme, primitives, charts
  i18n/                  UI strings (en, te)
  lib/                   dates, ids, small helpers
assets/seed/             bundled starter pack (generated)
content/                 authoring sources (CSV, YAML cards) and build output
tools/                   content scripts (validate, build, upload)
supabase/migrations/     SQL schema and RLS policies
docs/                    this plan, architecture, content guide
```

### First launch

1. Run pending SQLite migrations.
2. If the bundled seed version is newer than the stored one, import it in one transaction.
3. Show Home — fully usable offline.
4. Sync in the background when online (Phase 2).

---

## 16. Data model

### Principles

- **Permanent question IDs**: `{EXAM}-{YEAR}-{LEVEL}-S{SHIFT}-Q{NNN}` (for example `AP-2025-5Y-S1-Q045`); originals like `CA-2026-12-03-Q05`.
- **Content and history live in separate tables.** Sync replaces content rows and never touches attempts or responses.
- **Never delete** published questions or cards — retire them so old attempts still resolve.
- Store the **selected option**; compute correctness from the current key.
- Derived data (XP totals, mastery tiers, streaks) can always be **recomputed** from history.

### Local (SQLite) tables

| Table                 | Purpose                                                                                                 |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `exam_profiles`       | Section split, duration, languages per exam (AP / TG)                                                   |
| `question_sets`       | Set metadata: kind, exam, year, shift, version, status, release time                                    |
| `questions`           | Bilingual question, options, current key, explanation, source, law-version note, version                |
| `concept_cards`       | Bilingual card content, references, law version date, review status                                     |
| `card_question_links` | Many-to-many cards ↔ questions (`role`: practice or quick check)                                        |
| `announcements`       | Banner messages                                                                                         |
| `attempts`            | Mode, ordered question list, started / deadline / finished, status, first-attempt flag                  |
| `responses`           | Selected option, key at answer time, confidence, time, flagged, visited, error tag, first-exposure flag |
| `question_meta`       | Bookmark and note per question                                                                          |
| `revision_items`      | Leitner box, due day, status (open / closed)                                                            |
| `card_progress`       | Read, checked, familiarity per card                                                                     |
| `xp_events`           | Idempotent XP ledger (unique event key, rules version, source) — Phase 2                                |
| `daily_activity`      | Meaningful actions per day, streak inputs — Phase 2                                                     |
| `badge_awards`        | Badge, evidence, rules version — Phase 2                                                                |

Settings (language, exam profile, exam date, gamification toggle, board-exam ranges, reminder time, sync markers) live in a key-value store.

### Remote (Supabase) tables

`exam_profiles`, `question_sets` (with `version` and `content_hash`), `questions`, `concept_cards` (the card's question links travel inside its JSON), `announcements`, `content_reports` (insert-only, Phase 2), and in Phase 3 `user_attempts` / `user_responses` with per-user RLS. The schema is in [`supabase/migrations/`](../supabase/migrations).

---

## 17. Sync design

1. **Triggers:** app start, return to foreground (at most every few hours), pull-to-refresh.
2. **Fetch the visible set list** `(id, version, status)` — small enough to fetch whole. RLS hides drafts and future sets.
3. **Diff** against SQLite: download sets that are new or have a higher `version`.
4. **Download** each set's questions (paged, 500 rows per request) and **upsert in one transaction**.
5. Same diff for concept cards and exam profiles; fetch live announcements.
6. Record success only after the transaction commits; failures retry next time.
7. Raise a **local notification** if new sets arrived.

**Why not "rows updated since last sync"?** A set uploaded early with a future `release_at` has an old `updated_at`; an incremental query would miss it when it becomes visible. Listing and diffing avoids that.

**Corrections:** the upload script bumps the parent set's `version` when any question's content hash changes; the app re-downloads the set; responses stay untouched and review shows the corrected result with an "Answer corrected" label.

**Retiring:** `status = 'retired'` hides a set from lists but keeps rows for history.

**Supabase free plan:** projects pause after about a week of inactivity (real app requests count as activity — test this before exam season); about 500 MB database and 5 GB egress; **no automatic backups**, so Git and the Google Sheet are the master copies. Pro (about $25/month) never pauses — only if pausing becomes a problem.

---

## 18. Build, release and updates (EAS)

### One-time setup

```bash
npm install -g eas-cli
eas login
eas init                 # creates the EAS project and writes its projectId into app.json
eas update:configure     # optional, enables over-the-air updates
```

Set the Supabase URL and anon key as **EAS environment variables** (not in Git): `eas env:create --name EXPO_PUBLIC_SUPABASE_URL ...`.

### Profiles (`eas.json`)

| Profile      | Output                        | Use                           |
| ------------ | ----------------------------- | ----------------------------- |
| `preview`    | APK, internal distribution    | Install directly on her phone |
| `production` | AAB, auto-incremented version | Play Store later, if ever     |

```bash
eas build -p android --profile preview
```

EAS gives a download link and QR code for the APK. The free plan has a limited number of builds per month in a low-priority queue — check expo.dev/pricing for current limits — so use **Expo Go** for day-to-day testing and build an APK only for real releases.

### Updates

- **Content** arrives through Supabase — no rebuild.
- **JavaScript fixes** ship with `eas update --channel preview` once EAS Update is configured.
- **Native changes** (new native module, SDK upgrade) need a new build.
- `versionCode` is managed remotely by EAS; keep a short `CHANGELOG.md`.

---

## 19. Security and privacy

- **This repository is public.** Never commit keys, the learner's personal data, or copyrighted source PDFs. Consider keeping unpublished PYQ content in a private repo or private sheet and committing only what you are allowed to share.
- Ship only the Supabase **anon key** in the app. The **service-role key** is used only by `tools/` from an environment variable; it never goes into Git or the APK.
- **Row Level Security** on every table: content is read-only for released, published rows; `content_reports` is insert-only with length limits; user tables (Phase 3) restrict to `user_id = auth.uid()`.
- Collect the minimum personal data: none in Phases 1–2; an email only if login backup is added.
- She is likely under 18. Before sharing the app with anyone else: add a privacy policy, and review Play Store data-safety and children's policies.
- No ads, no third-party trackers. Crash reporting, if added, without personal data.
- Use a password manager and two-factor authentication for GitHub, Expo and Supabase.

---

## 20. Testing and QA

### Automated (CI on every push)

- **Unit tests** for domain logic: scoring, timer maths, palette states, analytics, Leitner scheduling, XP idempotency and caps, streak pauses and tokens, mastery tiers
- **Type check** (`tsc --noEmit`) and **lint**
- **Content validation** of every CSV and YAML file
- Later: repository tests against an in-memory SQLite, and UI tests for the test flow

### Content validation rules

Unique IDs · exactly one correct option that exists · non-empty options and English text · valid section / topic · law questions have explanations · reviewed status for upload · duplicate detection · Telugu present or flagged · answer-position balance.

### Manual

- Low-end phone: cold start, scroll, memory
- Telugu rendering on two or more phones
- Airplane-mode full mock
- 120-question mock, kill the app at minute 40, reopen
- Change the phone clock during a test
- **Watch her use 50 questions early** — her feedback beats any spec

---

## 21. Performance and accessibility budget

| Target                                | Budget                                                   |
| ------------------------------------- | -------------------------------------------------------- |
| Cold start to Home on a low-end phone | < 3 s                                                    |
| Test screen question change           | < 100 ms                                                 |
| APK size (preview)                    | < 40 MB                                                  |
| Seed import (first launch)            | < 2 s for 1,000 questions                                |
| Touch targets                         | ≥ 48 dp                                                  |
| Text                                  | Respects system font scale; Telugu line height 1.5×      |
| Colour                                | Palette states also use icons / labels; WCAG AA contrast |

---

## 22. Risks and mitigations

| Risk                         | Impact                      | Mitigation                                                              |
| ---------------------------- | --------------------------- | ----------------------------------------------------------------------- |
| Not enough good questions    | App is hollow               | Start content now; drip PYQs; batch weekly; find a reviewer             |
| Wrong keys or explanations   | She learns something false  | Official keys only; second review; versioned corrections; report button |
| Scope creep                  | MVP never ships             | Phase gates; freeze on 21 Feb                                           |
| Building instead of studying | Lost study time             | MVP in 4 weeks; she practises while features arrive                     |
| PYQ memorisation             | False confidence            | First-exposure analytics; fresh sets; mixed drills                      |
| Board exams                  | Low usage, little dev time  | Board-exam mode; no risky changes after freeze                          |
| Supabase pausing             | New sets stop               | Daily use; watch pause emails; upgrade if needed                        |
| EAS free-tier limits         | Can't build when needed     | Expo Go for testing; build only releases; OTA updates for JS fixes      |
| Telugu issues                | Unreadable questions        | Bundled font; proofreading; test on multiple phones                     |
| Pattern or date changes      | Mismatch                    | Exam profiles in data; check official notification                      |
| Public repo leaks            | Key abuse, copyright issues | Env vars; `.gitignore`; private content repo if needed                  |
| Notification fatigue         | She mutes the app           | Few, useful notifications; settings                                     |
| Burnout                      | Hurts prep                  | Realistic targets; board mode; gamification optional                    |

---

## 23. Open questions

1. ~~Andhra Pradesh or Telangana?~~ **Telangana** (TG LAWCET). The app defaults to the TG profile.
2. Telugu for **questions only**, or the **whole UI**? (The UI is i18n-ready; English first.)
3. How many **past TG papers** with official keys can you get (which years)? They decide the real Part A topic mix.
4. **Who reviews** the legal content (a teacher, a law student, a senior)?
5. Which **phone** will she use (Android version, RAM, storage)?
6. When are her **Inter board exams**? Sets board-exam mode and freeze dates.
7. Does she enjoy **game elements**? Decides how far Phase 2 visuals go.
8. Interested in **other law entrances** (CLAT, AILET)? The schema supports more exam profiles later.
9. How much time per week can **you** give to content versus code?

---

## 24. Next steps checklist

- [x] Create the repository and app skeleton (Expo, routes, database, domain logic, tooling, CI)
- [x] Confirm the state (Telangana) and check the official TG LAWCET-2026 syllabus and instruction booklet
- [ ] Answer the remaining open questions above
- [ ] Download every available past TG paper and **official** final key; list them in a tracking sheet
- [ ] Tag every Part A question in those papers and count topics; adjust the reasoning tags to match
- [ ] Ask her what she wants most (10 minutes, in person)
- [ ] Create the Google Sheet with the columns in [CONTENT_GUIDE.md](CONTENT_GUIDE.md)
- [ ] Enter and verify **50 questions** and **10 concept cards**; run `npm run content:build`
- [ ] Run the app on her phone with Expo Go and watch her try them
- [ ] Create the Supabase project; apply `supabase/migrations/*.sql`; test RLS with the anon key
- [ ] `eas init`, set EAS environment variables, build the first `preview` APK
- [ ] Replace the sample content with reviewed content before she relies on it

---

## Appendix A: default configuration values

All values live in `src/config/` and are meant to be tuned during the pilot.

| Setting               | Default                                                 |
| --------------------- | ------------------------------------------------------- |
| Weak topic            | accuracy < 50%, ≥ 10 attempted                          |
| Slow-and-wrong        | > 1.5 × average time                                    |
| Section test pace     | 45 s per question                                       |
| Leitner intervals     | 1, 3, 7, 14 days                                        |
| Daily practice target | 20 questions (10 in board-exam mode)                    |
| Daily practice-XP cap | 500                                                     |
| Rest tokens           | 1 per 7 streak days, max 2                              |
| Level thresholds      | 0, 500, 1,500, 3,500, 7,000, 12,000 XP                  |
| Mastery               | see [section 12](#12-mastery-tiers)                     |
| Daily challenge       | 10 questions (3 A / 2 B / 5 C), no reuse within 14 days |

## Appendix B: sources

- AP LAWCET (APSCHE): `cets.apsche.ap.gov.in/LAWCET`
- TG LAWCET (TGCHE): `lawcet.tgche.ac.in`
- Constitution of India and bare Acts: India Code (`indiacode.nic.in`) and the Legislative Department (`legislative.gov.in`)
- Expo and EAS documentation: `docs.expo.dev`
- Supabase documentation: `supabase.com/docs`
