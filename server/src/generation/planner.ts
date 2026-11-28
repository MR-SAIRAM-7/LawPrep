/**
 * Decides what to generate on a day, from the admin-page settings and the exam profile:
 *
 * - `daily.cards` concept cards and `daily.notes` study notes, alternating between parts so
 *   the mix follows the paper, each on the topic furthest below its share;
 * - `daily.practiceSets` topic practice sets (rotating through the parts by their size);
 * - `papers.perDay` full model papers on each weekday in `papers.days`.
 *
 * A part's share comes from the profile (questions per part, topic weights) or, once uploaded,
 * from previous-year papers. Every task carries a slot key, so running the same day's plan
 * twice never duplicates content.
 */
import type { TopicCoverage } from '../content/repo';
import {
  SECTION_LABELS,
  SECTIONS,
  topicLabel,
  topicsOf,
  type ExamProfile,
  type SectionId,
  type SetKind,
  type TopicId,
} from '../content/shared';
import { seeded } from '../lib/hash';
import { dayNumber, displayDay, weekdayOfKey, type DayKey } from '../lib/time';
import type { GenerationSettings } from '../settings';

import { topicWeights } from './blueprint';

export type Task =
  | {
      type: 'set';
      slot: string;
      section: SectionId;
      topics: TopicId[];
      count: number;
      passageQuestions: number;
      matchingQuestions: number;
      kind: SetKind;
      title: string;
    }
  | { type: 'mock'; slot: string }
  | { type: 'card'; slot: string; section: SectionId; topic: TopicId }
  | { type: 'material'; slot: string; section: SectionId; topic: TopicId }
  /** Write missing explanations for a previous-year paper, against its official key. */
  | { type: 'explain'; slot: string; setId: string };

export interface Plan {
  key: string;
  label: string;
  day: DayKey;
  tasks: Task[];
}

export interface PlannerInputs {
  day: DayKey;
  settings: Pick<GenerationSettings, 'daily' | 'papers'>;
  profile: ExamProfile;
  coverage: ReadonlyMap<string, TopicCoverage>;
  pyqCounts: ReadonlyMap<string, number>;
}

type Measure = 'questions' | 'cards' | 'materials';

/** Parts whose knowledge is stable enough for cards and notes (current affairs go stale). */
const DOC_SECTIONS: readonly SectionId[] = ['LAW_APTITUDE', 'GK_MA'];

const SECTION_KIND: Record<SectionId, SetKind> = {
  LAW_APTITUDE: 'topic_set',
  GK_MA: 'reasoning',
  CURRENT_AFFAIRS: 'current_affairs',
};

/**
 * A repeating order of parts in proportion to their size in the paper, e.g. 30/30/60 →
 * Law, GK, Law, Current affairs.
 */
export function sectionRotation(profile: ExamProfile, only: readonly SectionId[] = SECTIONS): SectionId[] {
  const sizes = profile.sections.filter((s) => only.includes(s.id) && s.questionCount > 0);
  if (!sizes.length) return [...only];
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const unit = sizes.map((s) => s.questionCount).reduce(gcd);
  const slots = sizes.map((s) => ({ id: s.id, left: Math.min(s.questionCount / unit, 12) }));
  // Interleave: largest remaining first, so no part waits long for its turn.
  const out: SectionId[] = [];
  while (slots.some((s) => s.left > 0)) {
    for (const s of [...slots].sort((a, b) => b.left - a.left)) {
      if (s.left > 0) {
        out.push(s.id);
        s.left -= 1;
        break;
      }
    }
  }
  return out;
}

/**
 * Topics of a part ordered by how far each is below its target share
 * (target = weight × (total + 1) − current), ties broken by a per-day seed.
 */
export function rankTopics(
  section: SectionId,
  measure: Measure,
  coverage: ReadonlyMap<string, TopicCoverage>,
  pyqCounts: ReadonlyMap<string, number>,
  seed: string,
  exclude: ReadonlySet<TopicId> = new Set(),
  profile?: ExamProfile,
): TopicId[] {
  const { weights } = topicWeights(section, pyqCounts, profile);
  const topics = [...weights.keys()].filter((t) => !exclude.has(t));
  const total = topics.reduce((n, t) => n + (coverage.get(t)?.[measure] ?? 0), 0);
  const rand = seeded(seed);
  return topics
    .map((t) => ({
      t,
      deficit: weights.get(t)! * (total + 1) - (coverage.get(t)?.[measure] ?? 0),
      tie: rand(),
    }))
    .sort((a, b) => b.deficit - a.deficit || a.tie - b.tie)
    .map((x) => x.t);
}

function setTask(
  inputs: Omit<PlannerInputs, 'day' | 'settings'>,
  slot: string,
  section: SectionId,
  count: number,
  when: string,
  usedPrimary: Set<TopicId>,
  topic?: TopicId,
): Extract<Task, { type: 'set' }> {
  const { coverage, pyqCounts, profile } = inputs;
  const passageShare = profile.sections.find((s) => s.id === section)?.passageQuestions ?? 0;
  const ranked = rankTopics(section, 'questions', coverage, pyqCounts, slot, usedPrimary, profile);
  if (section === 'CURRENT_AFFAIRS') {
    const topics = topic ? [topic] : [...topicsOf(section)];
    return {
      type: 'set',
      slot,
      section,
      topics,
      count,
      passageQuestions: 0,
      matchingQuestions: 0,
      kind: SECTION_KIND[section],
      title: topic ? `Current affairs · ${topicLabel(topic)} · ${when}` : `Current affairs · ${when}`,
    };
  }
  const primary = topic ?? ranked[0] ?? topicsOf(section)[0];
  usedPrimary.add(primary);
  // Parts with passage questions get a passage in each set, in proportion to the paper.
  const sectionSize = profile.sections.find((s) => s.id === section)?.questionCount ?? count;
  const passageQuestions = passageShare
    ? Math.min(Math.max(Math.round((passageShare / sectionSize) * count), 2), 5)
    : 0;
  const reasoningTopic = passageQuestions
    ? (topicsOf(section).find((t) => t.includes('REASONING')) ?? primary)
    : undefined;
  const topics = section === 'GK_MA' && !topic ? ranked.slice(0, 3) : [primary];
  if (reasoningTopic && !topics.includes(reasoningTopic)) topics.push(reasoningTopic);
  topics.forEach((t) => usedPrimary.add(t));
  return {
    type: 'set',
    slot,
    section,
    topics,
    count,
    passageQuestions: topic === reasoningTopic ? Math.min(5, count) : passageQuestions,
    matchingQuestions: count >= 12 ? 1 : 0,
    kind: SECTION_KIND[section],
    title: `${SECTION_LABELS[section].title} · ${topics
      .filter((t) => t !== reasoningTopic || topics.length === 1)
      .map(topicLabel)
      .join(', ')} · ${when}`,
  };
}

export function dailyPlan(inputs: PlannerInputs): Plan {
  const { day, settings, coverage, pyqCounts, profile } = inputs;
  const tasks: Task[] = [];
  const when = displayDay(day);
  const usedPrimary = new Set<TopicId>();

  const rotation = sectionRotation(profile);
  for (let i = 0; i < settings.daily.practiceSets; i++) {
    const section = rotation[(dayNumber(day) * settings.daily.practiceSets + i) % rotation.length];
    tasks.push(
      setTask(inputs, `${day}:set:${i}`, section, settings.daily.questionsPerSet, when, usedPrimary),
    );
  }

  if (settings.papers.days.includes(weekdayOfKey(day))) {
    for (let i = 0; i < settings.papers.perDay; i++) tasks.push({ type: 'mock', slot: `${day}:mock:${i}` });
  }

  const docRotation = sectionRotation(profile, DOC_SECTIONS);
  const docTasks = (type: 'card' | 'material', perDay: number, measure: Measure) => {
    const used = new Set<TopicId>();
    for (let i = 0; i < perDay; i++) {
      const section = docRotation[(dayNumber(day) * perDay + i) % docRotation.length];
      const slot = `${day}:${type}:${i}`;
      const topic = rankTopics(section, measure, coverage, pyqCounts, slot, used, profile)[0];
      if (!topic) continue;
      used.add(topic);
      tasks.push({ type, slot, section, topic });
    }
  };
  docTasks('card', settings.daily.cards, 'cards');
  docTasks('material', settings.daily.notes, 'materials');

  return { key: `daily:${day}`, label: `Daily content for ${when}`, day, tasks };
}

/** A request from the admin page for specific content now. */
export type CustomTask =
  | { type: 'set'; section: SectionId; topic?: TopicId; count?: number }
  | { type: 'card'; section: SectionId; topic?: TopicId }
  | { type: 'material'; section: SectionId; topic?: TopicId }
  | { type: 'mock' }
  | { type: 'explain'; setId: string };

export function customPlan(
  runKey: string,
  day: DayKey,
  requested: readonly CustomTask[],
  inputs: Omit<PlannerInputs, 'day' | 'settings'> & { questionsPerSet: number },
): Plan {
  const when = displayDay(day);
  const used = new Set<TopicId>();
  const tasks: Task[] = requested.map((r, i): Task => {
    const slot = `custom:${runKey}:${i}`;
    if (r.type === 'mock') return { type: 'mock', slot };
    if (r.type === 'explain') return { type: 'explain', slot, setId: r.setId };
    if (r.type === 'set') {
      const count = Math.min(Math.max(r.count ?? inputs.questionsPerSet, 5), 40);
      return setTask(inputs, slot, r.section, count, when, used, r.topic);
    }
    const measure: Measure = r.type === 'card' ? 'cards' : 'materials';
    const topic =
      r.topic ??
      rankTopics(r.section, measure, inputs.coverage, inputs.pyqCounts, slot, new Set(), inputs.profile)[0] ??
      topicsOf(r.section)[0];
    return { type: r.type, slot, section: r.section, topic };
  });
  return { key: `custom:${runKey}`, label: `Requested content (${tasks.length} items)`, day, tasks };
}
