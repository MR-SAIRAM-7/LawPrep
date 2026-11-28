/**
 * Decides what to generate. The daily plan follows the TG LAWCET paper:
 *
 * - Practice sets rotate Law, GK & Mental Ability, Law, Current affairs, so over time they
 *   match the paper's 60/30/30 split.
 * - Within a part, the topic chosen is the one furthest below its share of the real paper
 *   (from previous-year papers when uploaded, the blueprint estimate until then).
 * - Concept cards and study notes alternate Part C and Part A topics, filling the thinnest
 *   ones first. Current affairs get no cards or notes: they go stale.
 * - One full TG LAWCET model paper on the configured weekday.
 *
 * Every task carries a slot key, so running the same day's plan twice never duplicates content.
 */
import type { Config } from '../config';
import type { TopicCoverage } from '../content/repo';
import {
  SECTION_LABELS,
  TOPIC_LABELS,
  TOPICS_BY_SECTION,
  type SectionId,
  type SetKind,
  type TopicId,
} from '../content/shared';
import { seeded } from '../lib/hash';
import { dayNumber, displayDay, weekdayOfKey, type DayKey } from '../lib/time';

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

export const SET_ROTATION: readonly SectionId[] = [
  'LAW_APTITUDE',
  'GK_MA',
  'LAW_APTITUDE',
  'CURRENT_AFFAIRS',
];

/** Topics that suit cards and notes (static knowledge, not news). */
const DOC_SECTIONS: readonly SectionId[] = ['LAW_APTITUDE', 'GK_MA'];

export interface PlannerInputs {
  day: DayKey;
  config: Pick<
    Config,
    'SETS_PER_DAY' | 'QUESTIONS_PER_SET' | 'CARDS_PER_DAY' | 'MATERIALS_PER_DAY' | 'WEEKLY_MOCK_DAY'
  >;
  coverage: ReadonlyMap<string, TopicCoverage>;
  pyqCounts: ReadonlyMap<string, number>;
}

type Measure = 'questions' | 'cards' | 'materials';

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
): TopicId[] {
  const { weights } = topicWeights(section, pyqCounts);
  const topics = (TOPICS_BY_SECTION[section] as readonly TopicId[]).filter(
    (t) => weights.has(t) && !exclude.has(t),
  );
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

const SECTION_KIND: Record<SectionId, SetKind> = {
  LAW_APTITUDE: 'topic_set',
  GK_MA: 'reasoning',
  CURRENT_AFFAIRS: 'current_affairs',
};

export function dailyPlan(inputs: PlannerInputs): Plan {
  const { day, config, coverage, pyqCounts } = inputs;
  const tasks: Task[] = [];
  const when = displayDay(day);
  const usedPrimary = new Set<TopicId>(['LEGAL_REASONING']);

  for (let i = 0; i < config.SETS_PER_DAY; i++) {
    const slotIndex = dayNumber(day) * config.SETS_PER_DAY + i;
    const section = SET_ROTATION[slotIndex % SET_ROTATION.length];
    const count = config.QUESTIONS_PER_SET;
    const slot = `${day}:set:${i}`;
    const ranked = rankTopics(section, 'questions', coverage, pyqCounts, slot, usedPrimary);

    if (section === 'LAW_APTITUDE') {
      const primary = ranked[0] ?? 'CONSTITUTION';
      usedPrimary.add(primary);
      tasks.push({
        type: 'set',
        slot,
        section,
        topics: [primary, 'LEGAL_REASONING'],
        count,
        passageQuestions: count >= 10 ? 3 : 0,
        matchingQuestions: count >= 12 ? 1 : 0,
        kind: SECTION_KIND[section],
        title: `Law aptitude · ${TOPIC_LABELS[primary]} · ${when}`,
      });
    } else if (section === 'GK_MA') {
      const topics = ranked.slice(0, 3);
      topics.forEach((t) => usedPrimary.add(t));
      tasks.push({
        type: 'set',
        slot,
        section,
        topics: topics.length ? topics : ['HISTORY'],
        count,
        passageQuestions: 0,
        matchingQuestions: 0,
        kind: SECTION_KIND[section],
        title: `GK & Mental Ability · ${topics.map((t) => TOPIC_LABELS[t]).join(', ')} · ${when}`,
      });
    } else {
      tasks.push({
        type: 'set',
        slot,
        section,
        topics: [...TOPICS_BY_SECTION.CURRENT_AFFAIRS] as TopicId[],
        count,
        passageQuestions: 0,
        matchingQuestions: 0,
        kind: SECTION_KIND[section],
        title: `Current affairs · ${when}`,
      });
    }
  }

  if (config.WEEKLY_MOCK_DAY !== 'OFF' && weekdayOfKey(day) === config.WEEKLY_MOCK_DAY) {
    tasks.push({ type: 'mock', slot: `${day}:mock` });
  }

  const docTasks = (type: 'card' | 'material', perDay: number, measure: Measure) => {
    const used = new Set<TopicId>();
    for (let i = 0; i < perDay; i++) {
      const section = DOC_SECTIONS[(dayNumber(day) + i) % DOC_SECTIONS.length];
      const slot = `${day}:${type}:${i}`;
      const topic = rankTopics(section, measure, coverage, pyqCounts, slot, used)[0];
      if (!topic) continue;
      used.add(topic);
      tasks.push({ type, slot, section, topic });
    }
  };
  docTasks('card', config.CARDS_PER_DAY, 'cards');
  docTasks('material', config.MATERIALS_PER_DAY, 'materials');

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
  inputs: Omit<PlannerInputs, 'day' | 'config'> & { questionsPerSet: number },
): Plan {
  const when = displayDay(day);
  const tasks: Task[] = requested.map((r, i): Task => {
    const slot = `custom:${runKey}:${i}`;
    if (r.type === 'mock') return { type: 'mock', slot };
    if (r.type === 'explain') return { type: 'explain', slot, setId: r.setId };
    const measure: Measure = r.type === 'set' ? 'questions' : r.type === 'card' ? 'cards' : 'materials';
    const topic = r.topic ?? rankTopics(r.section, measure, inputs.coverage, inputs.pyqCounts, slot)[0];
    if (r.type !== 'set') return { type: r.type, slot, section: r.section, topic };
    const count = Math.min(Math.max(r.count ?? inputs.questionsPerSet, 5), 40);
    const topics: TopicId[] =
      r.section === 'CURRENT_AFFAIRS'
        ? r.topic
          ? [r.topic]
          : ([...TOPICS_BY_SECTION.CURRENT_AFFAIRS] as TopicId[])
        : r.section === 'LAW_APTITUDE' && topic !== 'LEGAL_REASONING'
          ? [topic, 'LEGAL_REASONING']
          : [topic];
    const isLaw = r.section === 'LAW_APTITUDE';
    return {
      type: 'set',
      slot,
      section: r.section,
      topics,
      count,
      passageQuestions: isLaw && count >= 10 ? 3 : topic === 'LEGAL_REASONING' ? Math.min(5, count) : 0,
      matchingQuestions: isLaw && count >= 12 ? 1 : 0,
      kind: SECTION_KIND[r.section],
      title:
        r.section === 'CURRENT_AFFAIRS' && !r.topic
          ? `Current affairs · ${when}`
          : `${SECTION_LABELS[r.section].title} · ${TOPIC_LABELS[topic]} · ${when}`,
    };
  });
  return { key: `custom:${runKey}`, label: `Requested content (${tasks.length} items)`, day, tasks };
}
