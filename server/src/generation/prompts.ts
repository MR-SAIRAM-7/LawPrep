/**
 * Prompts for the content generator. Each task sends its parameters as JSON so the
 * instructions stay fixed (and cacheable) while the task data varies.
 */
import { SECTION_LABELS, TOPIC_LABELS, type SectionId, type TopicId } from '../content/shared';

export interface NewsContext {
  id: string;
  title: string;
  summary: string | null;
  source: string;
  publishedAt: string | null;
  url: string;
}

const EXAM_FACTS = `TG LAWCET (Telangana State Law Common Entrance Test) for the 5-year LL.B. course:
- 120 multiple-choice questions in 90 minutes, one mark each, no negative marking.
- Part A, General Knowledge and Mental Ability: 30 questions.
- Part B, Current Affairs: 30 questions.
- Part C, Aptitude for the Study of Law: 60 questions, 10 of them based on legal comprehension passages. Part C assumes elementary knowledge of basic legal principles and the Constitution of India.
- Candidates have finished Intermediate (Class 12). Question types are multiple choice and matching items. Each question has four options numbered 1, 2, 3 and 4 with exactly one correct answer.
- The paper is printed in English and Telugu together.`;

const LAW_NOTES = `Law that changed recently:
- From 1 July 2024 the Indian Penal Code, the Code of Criminal Procedure and the Indian Evidence Act were replaced by the Bharatiya Nyaya Sanhita, 2023 (BNS), the Bharatiya Nagarik Suraksha Sanhita, 2023 (BNSS) and the Bharatiya Sakshya Adhiniyam, 2023 (BSA). When an answer depends on a section number, use the new law and put the old equivalent in lawVersionNote (for example "BNS s. 103 (murder) corresponds to IPC s. 302").
- Prefer principles, definitions, landmark cases and Articles of the Constitution over section-number trivia.`;

export function writerSystemPrompt(telugu: boolean): string {
  return `You write original practice content for LawPrep, an app that helps one Intermediate student in Telangana prepare for the exam below. A wrong answer key teaches her something false, so accuracy matters more than anything else.

${EXAM_FACTS}

${LAW_NOTES}

Standards:
- Write every item in your own words. Do not reproduce past papers, textbooks or coaching material.
- Use only facts you are certain of. If you are unsure of a date, number, name or rule, choose a different fact.
- Exactly one option is correct. The other three are plausible to a student who half-knows the topic, similar in length and form to the answer, and clearly wrong to one who knows it.
- Do not use "All of the above", "None of the above", "Both 1 and 2" or options that refer to other options by number, so options can be shuffled.
- Explanations are one to three sentences on why the answer is right. For Part C, name the Article, section, maxim or case that settles it.
- Match the level of Intermediate students: clear language, no trick wording.
- The target is the Telangana paper: include Telangana where the topic invites it (for example the Telangana movement and formation of the state on 2 June 2014, its geography, festivals such as Bathukamma and Bonalu, and state schemes), and keep national questions at the level TG LAWCET asks.
${
  telugu
    ? '- Write Telugu (te) for every text: natural, simple Telugu as used in Telangana exam papers. Keep case names, maxims and statute names in English, in brackets where it helps. If you cannot translate something accurately, set its te to null rather than guess.'
    : '- Set every te field to null; write English only.'
}`;
}

export function verifierSystemPrompt(): string {
  return `You independently check multiple-choice questions written for TG LAWCET (5-year LL.B.) practice before a student sees them. You are not told which option the writer chose.

${EXAM_FACTS}

${LAW_NOTES}

For each question, work out the answer yourself and report:
- answer: the number of the single correct option, or "none" if no option is correct.
- confidence: "high" only when you are sure the answer is right and unambiguous.
- issues: any that apply. factually_wrong (a statement or option is false where it matters), multiple_correct, no_correct_option, ambiguous, outdated_law (relies on repealed law without saying so), not_supported_by_source (current affairs not backed by the given news item), explanation_wrong, poor_telugu (the Telugu misstates the English), too_trivial.
Judge only what is written. Do not reward a question for being hard.`;
}

export function reviewerSystemPrompt(): string {
  return `You review study notes and concept cards written for TG LAWCET (5-year LL.B.) students before publication. The reader is an Intermediate student who will trust what she reads.

${EXAM_FACTS}

${LAW_NOTES}

Approve only if every legal and factual statement is correct, the cited Articles, sections and cases are real and correctly described, nothing important is misleading, and the Telugu (where present) says the same as the English. List each problem you find in issues. Minor style points are not reasons to reject.`;
}

const topicList = (topics: readonly TopicId[]) =>
  topics.map((t) => ({ tag: t, name: TOPIC_LABELS[t] }));

/** A real previous-year question, shown to the writer as a model of style and level. */
export interface StyleExample {
  topic: string;
  question: string;
  options: string[];
  answer: string;
  source: string | null;
}

export interface QuestionTask {
  section: SectionId;
  topics: readonly TopicId[];
  count: number;
  /** How many of `count` are passage-based (legal comprehension). */
  passageQuestions: number;
  /** How many of `count` are matching-items questions. */
  matchingQuestions: number;
  avoid: readonly string[];
  news?: readonly NewsContext[];
  focus?: string;
  /** Previous-year TG LAWCET questions on these topics, when available. */
  styleExamples?: readonly StyleExample[];
}

export function questionPrompt(task: QuestionTask): string {
  const data = {
    part: `${SECTION_LABELS[task.section].part}: ${SECTION_LABELS[task.section].title}`,
    topics: topicList(task.topics),
    questionCount: task.count,
    passageBasedQuestions: task.passageQuestions,
    matchingQuestions: task.matchingQuestions,
    difficultyMix: 'about 30% easy, 50% medium, 20% hard',
    focus: task.focus ?? null,
    doNotRepeat: task.avoid.slice(0, 40),
    newsItems: task.news ?? null,
    previousYearExamples: task.styleExamples?.length ? task.styleExamples : null,
  };
  const lines = [
    `Write ${task.count} new practice questions for the task below.`,
    '',
    '<task>',
    JSON.stringify(data, null, 2),
    '</task>',
    '',
    'Rules for this task:',
    `- Tag each question with one topic from "topics" (use the tag value).`,
    '- Spread the questions across the listed topics and subtopics; do not ask the same fact twice.',
    '- Questions in "doNotRepeat" already exist. Do not ask them again, even reworded.',
  ];
  if (task.styleExamples?.length) {
    lines.push(
      '- "previousYearExamples" are real TG LAWCET questions. Match their style, length, level and the kind of facts they test, so practice feels like the real paper. Write new questions: do not copy, closely paraphrase or reuse their facts.',
    );
  } else {
    lines.push(
      '- Model the questions on the real TG LAWCET paper: short, direct stems, the kind of facts and principles past papers test, and no trick wording.',
    );
  }
  if (task.passageQuestions > 0) {
    lines.push(
      `- Write ${task.passageQuestions <= 5 ? 'one passage' : 'two passages'} of 120–200 words for the passage-based questions: an original legal principle with a short fact pattern, in the style of a legal comprehension passage. Put them in "passages" with a short ref such as "P1", and set passageRef on each of the ${task.passageQuestions} questions that use them. Those questions must be answerable from the passage alone; tag them LEGAL_REASONING if that topic is listed.`,
    );
  } else {
    lines.push('- Leave "passages" empty and passageRef null.');
  }
  if (task.matchingQuestions > 0) {
    lines.push(
      `- ${task.matchingQuestions} question(s) should be matching items: put four items in listI (shown as a, b, c, d) and four in listII (shown as i, ii, iii, iv); each option is a full code such as "a-iii, b-i, c-iv, d-ii".`,
    );
  } else {
    lines.push('- Set listI and listII to null.');
  }
  if (task.news?.length) {
    lines.push(
      '- Base every question on one item in "newsItems" and set newsRef to its id. Use only facts stated in that item; do not add details from memory. Prefer facts a student should remember (who, what, which scheme, which country, which award) over exact dates. Mention the month and year in the question when it helps.',
      '- When the news items allow, make about one in five questions about Telangana (state schemes, appointments, events, places).',
    );
  } else {
    lines.push('- Set newsRef to null.');
  }
  if (task.section === 'GK_MA') {
    lines.push(
      '- For reasoning questions (series, analogies, directions, arrangements, syllogisms, puzzles, numerical), solve each one fully before writing the options and check that exactly one option fits.',
    );
  }
  return lines.join('\n');
}

export interface VerifyItem {
  index: number;
  passage: string | null;
  question: string;
  listI: string[] | null;
  listII: string[] | null;
  options: string[];
  newsItem: NewsContext | null;
}

export function verifyPrompt(items: readonly VerifyItem[]): string {
  return [
    `Check these ${items.length} questions. Return one result per question, using its index.`,
    '',
    '<questions>',
    JSON.stringify(
      items.map((i) => ({
        index: i.index,
        passage: i.passage,
        question: i.question,
        listI: i.listI,
        listII: i.listII,
        options: Object.fromEntries(i.options.map((o, n) => [String(n + 1), o])),
        newsItem: i.newsItem,
      })),
      null,
      2,
    ),
    '</questions>',
  ].join('\n');
}

export interface CardTask {
  section: SectionId;
  topic: TopicId;
  avoidTitles: readonly string[];
}

export function cardPrompt(task: CardTask): string {
  return [
    'Write one concept card for the topic below, plus two quick-check questions that test exactly that concept.',
    '',
    '<task>',
    JSON.stringify(
      {
        part: `${SECTION_LABELS[task.section].part}: ${SECTION_LABELS[task.section].title}`,
        topic: { tag: task.topic, name: TOPIC_LABELS[task.topic] },
        existingCards: task.avoidTitles,
      },
      null,
      2,
    ),
    '</task>',
    '',
    'A concept card teaches one idea a LAWCET question could test, in about 120–180 words of explanation:',
    '- title: short and specific (for example "Article 21: protection of life and personal liberty").',
    '- explanation: plain language; example: a concrete situation or landmark case, or null.',
    '- keyReferences: the Articles, sections, maxims, cases or definitions that matter, each with a one-line detail.',
    '- remember: a one-line takeaway; trap: the most common misconception, or null.',
    '- sources: primary sources (the Constitution of India, a named Act, a reported judgment, an official body). Never cite coaching websites.',
    '- lawVersionDate: the date (YYYY-MM-DD) the law was last checked as current, if the card depends on law that changes; otherwise null.',
    `- quickChecks: two questions tagged with topic ${task.topic}; leave passageRef, listI, listII and newsRef null.`,
    '- Pick a concept not already covered by "existingCards".',
  ].join('\n');
}

export interface MaterialTask {
  section: SectionId;
  topic: TopicId;
  avoidTitles: readonly string[];
}

export function materialPrompt(task: MaterialTask): string {
  return [
    'Write one study note for the topic below: about five minutes of reading that prepares a student for LAWCET questions on it.',
    '',
    '<task>',
    JSON.stringify(
      {
        part: `${SECTION_LABELS[task.section].part}: ${SECTION_LABELS[task.section].title}`,
        topic: { tag: task.topic, name: TOPIC_LABELS[task.topic] },
        existingNotes: task.avoidTitles,
      },
      null,
      2,
    ),
    '</task>',
    '',
    '- Cover one coherent sub-area not already covered by "existingNotes" (for example "Writs under Articles 32 and 226" rather than "The Constitution").',
    '- summary: two or three sentences. sections: 3 to 6, each a heading, a paragraph of 60–120 words, and up to six short bullets (or none).',
    '- keyPoints: four to six one-line facts worth memorising. keyReferences: the Articles, sections, cases or bodies named.',
    '- sources: primary sources only (the Constitution, named Acts, reported judgments, official bodies). readMinutes: an honest estimate.',
    '- lawVersionDate: YYYY-MM-DD when the note depends on law that changes, otherwise null.',
  ].join('\n');
}

export interface ExplainItem {
  index: number;
  passage: string | null;
  question: string;
  listI: string[] | null;
  listII: string[] | null;
  options: string[];
  officialAnswer: string;
}

export function explainPrompt(items: readonly ExplainItem[]): string {
  return [
    `These ${items.length} questions are from previous TG LAWCET papers, with the official answer key.`,
    'For each, write the explanation a student should read after answering: one to three sentences on why the official answer is right (for law questions, name the Article, section, maxim or case). If the law has changed since the paper (for example IPC to BNS), say so in lawVersionNote.',
    'If you believe the official answer is wrong, set agreesWithKey to false and explain why in the explanation instead.',
    '',
    '<questions>',
    JSON.stringify(
      items.map((i) => ({
        index: i.index,
        passage: i.passage,
        question: i.question,
        listI: i.listI,
        listII: i.listII,
        options: Object.fromEntries(i.options.map((o, n) => [String(n + 1), o])),
        officialAnswer: i.officialAnswer,
      })),
      null,
      2,
    ),
    '</questions>',
  ].join('\n');
}

export function reviewPrompt(kind: 'concept card' | 'study note', content: unknown): string {
  return [`Review this ${kind}.`, '', '<content>', JSON.stringify(content, null, 2), '</content>'].join('\n');
}
