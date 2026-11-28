/**
 * The TG LAWCET (5-year) paper blueprint: how many questions each part has (official) and
 * how they spread across topics.
 *
 * The official syllabus gives no topic list, so the topic weights below are an ESTIMATE of
 * the mix seen in past TG LAWCET papers. As soon as enough previous-year questions (PYQs)
 * are uploaded (kind `pyq_paper`, exam `TG_LAWCET`), the generator derives the weights from
 * those papers instead (see `topicWeights`), so new practice content follows the real mix.
 */
import { TOPICS_BY_SECTION, type SectionId, type TopicId } from '../content/shared';

/** Official: 120 questions — Part A 30, Part B 30, Part C 60 (10 passage-based). */
export const TG_PAPER = {
  sections: { GK_MA: 30, CURRENT_AFFAIRS: 30, LAW_APTITUDE: 60 } satisfies Record<SectionId, number>,
  passageQuestions: 10,
  durationMin: 90,
} as const;

/** Estimated questions per topic in one paper (sums match TG_PAPER.sections). */
export const ESTIMATED_TOPIC_MIX: Record<SectionId, Partial<Record<TopicId, number>>> = {
  GK_MA: {
    HISTORY: 3,
    GEOGRAPHY: 2,
    POLITY: 2,
    ECONOMICS: 2,
    SCIENCE_TECH: 3,
    ARTS_CULTURE: 1,
    IMPORTANT_DAYS: 1,
    TELANGANA: 2,
    LOGICAL_REASONING: 3,
    NUMBER_SERIES: 2,
    ANALOGIES: 2,
    DIRECTION_DISTANCE: 1,
    ARRANGEMENTS: 2,
    SYLLOGISM: 1,
    PUZZLES: 1,
    BASIC_NUMERICAL: 2,
  },
  CURRENT_AFFAIRS: {
    AWARDS: 3,
    SPORTS: 4,
    SCIENCE_TECH_CA: 3,
    POLITY_CA: 3,
    ECONOMY_CA: 3,
    SCHEMES: 3,
    INTERNATIONAL: 5,
    LEGAL_NEWS: 2,
    APPOINTMENTS: 2,
    DAYS_EVENTS: 2,
  },
  LAW_APTITUDE: {
    CONSTITUTION: 12,
    LEGAL_TERMS: 5,
    LEGAL_MAXIMS: 5,
    CONTRACT: 5,
    CRIMINAL_LAW: 5,
    TORTS: 5,
    LEGAL_REASONING: 10,
    INTERNATIONAL_LAW: 2,
    LABOUR_LAW: 2,
    IPR: 2,
    OTHER_LAWS: 3,
    LEGAL_GK: 4,
  },
};

/** Below this many tagged PYQs in a part, the estimate is used (blended above it). */
export const MIN_PYQ_FOR_WEIGHTS = 30;

export interface WeightSource {
  weights: Map<TopicId, number>;
  source: 'pyq' | 'blended' | 'estimate';
  pyqCount: number;
}

/**
 * Topic weights for a part (summing to 1): from PYQ counts when there are enough, the
 * estimate otherwise, and a 70/30 blend in between so no listed topic drops to zero.
 */
export function topicWeights(section: SectionId, pyqCounts: ReadonlyMap<string, number>): WeightSource {
  const topics = TOPICS_BY_SECTION[section] as readonly TopicId[];
  const estimate = ESTIMATED_TOPIC_MIX[section];
  const estTotal = topics.reduce((n, t) => n + (estimate[t] ?? 0), 0) || 1;
  const pyqTotal = topics.reduce((n, t) => n + (pyqCounts.get(t) ?? 0), 0);

  const weights = new Map<TopicId, number>();
  let source: WeightSource['source'] = 'estimate';
  if (pyqTotal >= MIN_PYQ_FOR_WEIGHTS * 3) source = 'pyq';
  else if (pyqTotal >= MIN_PYQ_FOR_WEIGHTS) source = 'blended';

  for (const t of topics) {
    const est = (estimate[t] ?? 0) / estTotal;
    const pyq = pyqTotal ? (pyqCounts.get(t) ?? 0) / pyqTotal : 0;
    const w = source === 'pyq' ? 0.9 * pyq + 0.1 * est : source === 'blended' ? 0.7 * pyq + 0.3 * est : est;
    if (w > 0) weights.set(t, w);
  }
  return { weights, source, pyqCount: pyqTotal };
}

/** Splits `total` questions across topics by weight (largest remainder), at least one each where possible. */
export function allocate(total: number, weights: ReadonlyMap<TopicId, number>): Map<TopicId, number> {
  const entries = [...weights.entries()].filter(([, w]) => w > 0);
  const sum = entries.reduce((n, [, w]) => n + w, 0) || 1;
  const raw = entries.map(([t, w]) => ({ t, exact: (w / sum) * total }));
  const out = new Map<TopicId, number>(raw.map((r) => [r.t, Math.floor(r.exact)]));
  let left = total - [...out.values()].reduce((a, b) => a + b, 0);
  for (const r of [...raw].sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (left <= 0) break;
    out.set(r.t, (out.get(r.t) ?? 0) + 1);
    left -= 1;
  }
  for (const [t, n] of out) if (n === 0) out.delete(t);
  return out;
}
