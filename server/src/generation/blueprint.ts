/**
 * The paper blueprint, read from the exam profile (content/exam-profiles.yaml, editable on the
 * admin page): how many questions each part has, how many are passage-based, the duration,
 * and how questions spread across topics. Nothing here is fixed in code.
 *
 * Topic weights start from the profile's per-topic `weight` (an estimate of questions per
 * paper). Once enough previous-year questions (PYQs) are uploaded, the weights come from
 * those papers instead, so new practice follows the real mix.
 */
import { SECTIONS, topicsOf, type ExamProfile, type SectionId, type TopicId } from '../content/shared';

export interface PaperPattern {
  sections: Record<SectionId, number>;
  passageQuestions: Record<SectionId, number>;
  durationMin: number;
  total: number;
}

export function paperPattern(profile: ExamProfile): PaperPattern {
  const sections = { GK_MA: 0, CURRENT_AFFAIRS: 0, LAW_APTITUDE: 0 } as Record<SectionId, number>;
  const passageQuestions = { GK_MA: 0, CURRENT_AFFAIRS: 0, LAW_APTITUDE: 0 } as Record<SectionId, number>;
  for (const s of profile.sections) {
    sections[s.id] = s.questionCount;
    passageQuestions[s.id] = Math.min(s.passageQuestions ?? 0, s.questionCount);
  }
  return { sections, passageQuestions, durationMin: profile.durationMin, total: profile.totalQuestions };
}

/** Below this many tagged PYQs in a part, the profile's estimate is used (blended above it). */
export const MIN_PYQ_FOR_WEIGHTS = 30;

export interface WeightSource {
  weights: Map<TopicId, number>;
  source: 'pyq' | 'blended' | 'estimate';
  pyqCount: number;
}

/** The profile's estimated questions per topic for a part (equal weights when none are given). */
export function estimatedMix(profile: ExamProfile | undefined, section: SectionId): Map<TopicId, number> {
  const fromProfile = profile?.sections.find((s) => s.id === section)?.topics ?? [];
  if (fromProfile.length) return new Map(fromProfile.map((t) => [t.id, t.weight]));
  return new Map(topicsOf(section).map((t) => [t, 1]));
}

/**
 * Topic weights for a part (summing to 1): from PYQ counts when there are enough, the
 * profile's estimate otherwise, and a 70/30 blend in between so no listed topic drops to zero.
 */
export function topicWeights(
  section: SectionId,
  pyqCounts: ReadonlyMap<string, number>,
  profile?: ExamProfile,
): WeightSource {
  const estimate = estimatedMix(profile, section);
  const topics = [...estimate.keys()];
  const estTotal = [...estimate.values()].reduce((a, b) => a + b, 0) || 1;
  const pyqTotal = topics.reduce((n, t) => n + (pyqCounts.get(t) ?? 0), 0);

  let source: WeightSource['source'] = 'estimate';
  if (pyqTotal >= MIN_PYQ_FOR_WEIGHTS * 3) source = 'pyq';
  else if (pyqTotal >= MIN_PYQ_FOR_WEIGHTS) source = 'blended';

  const weights = new Map<TopicId, number>();
  for (const t of topics) {
    const est = (estimate.get(t) ?? 0) / estTotal;
    const pyq = pyqTotal ? (pyqCounts.get(t) ?? 0) / pyqTotal : 0;
    const w = source === 'pyq' ? 0.9 * pyq + 0.1 * est : source === 'blended' ? 0.7 * pyq + 0.3 * est : est;
    if (w > 0) weights.set(t, w);
  }
  return { weights, source, pyqCount: pyqTotal };
}

/** Splits `total` questions across topics by weight (largest remainder). */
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

export { SECTIONS };
