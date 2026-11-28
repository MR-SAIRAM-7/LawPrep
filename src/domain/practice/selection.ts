/**
 * Question selection for practice sessions and the daily challenge.
 * Deterministic given a seed, so the same day produces the same challenge.
 */
import type { SectionId, TopicId } from '../content/taxonomy';

export interface Candidate {
  id: string;
  section: SectionId;
  topic: TopicId;
}

/** Small seeded PRNG (mulberry32). */
export function seededRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface PracticePick {
  count: number;
  /** Questions she has already answered at least once. */
  seenIds: ReadonlySet<string>;
  /** Prefer unseen questions first (default true). */
  preferUnseen?: boolean;
  seed: string;
}

/** Picks up to `count` questions, unseen first, shuffled within each group. */
export function pickPracticeQuestions<T extends Candidate>(pool: readonly T[], pick: PracticePick): T[] {
  const random = seededRandom(pick.seed);
  if (pick.preferUnseen === false) return shuffle(pool, random).slice(0, pick.count);
  const unseen = shuffle(
    pool.filter((q) => !pick.seenIds.has(q.id)),
    random,
  );
  const seen = shuffle(
    pool.filter((q) => pick.seenIds.has(q.id)),
    random,
  );
  return [...unseen, ...seen].slice(0, pick.count);
}

export interface ChallengeSpec {
  /** Questions per section, e.g. { GK_MA: 3, CURRENT_AFFAIRS: 2, LAW_APTITUDE: 5 }. */
  mix: Partial<Record<SectionId, number>>;
  seenIds: ReadonlySet<string>;
  /** Questions used in recent challenges; avoided when possible. */
  recentIds: ReadonlySet<string>;
  /** Weak or due topics to favour. */
  focusTopics: ReadonlySet<TopicId>;
  /** Max questions from focus topics. */
  maxFocus: number;
  seed: string;
}

/**
 * Builds a balanced daily challenge: per-section quotas, favouring focus topics
 * (up to `maxFocus`), then unseen questions, avoiding recent challenge questions.
 * Falls back to whatever is available so a small bank still yields a challenge.
 */
export function pickDailyChallenge<T extends Candidate>(pool: readonly T[], spec: ChallengeSpec): T[] {
  const random = seededRandom(spec.seed);
  const chosen: T[] = [];
  const used = new Set<string>();
  let focusUsed = 0;

  const rank = (q: T) =>
    (spec.recentIds.has(q.id) ? 4 : 0) +
    (spec.seenIds.has(q.id) ? 2 : 0) +
    (spec.focusTopics.has(q.topic) ? 0 : 1);

  for (const [section, quota] of Object.entries(spec.mix) as [SectionId, number][]) {
    const candidates = shuffle(
      pool.filter((q) => q.section === section),
      random,
    ).sort((a, b) => rank(a) - rank(b));
    let taken = 0;
    for (const q of candidates) {
      if (taken >= quota) break;
      if (used.has(q.id)) continue;
      const isFocus = spec.focusTopics.has(q.topic);
      if (isFocus && focusUsed >= spec.maxFocus) continue;
      if (isFocus) focusUsed += 1;
      chosen.push(q);
      used.add(q.id);
      taken += 1;
    }
  }

  const target = Object.values(spec.mix).reduce((s, n) => s + (n ?? 0), 0);
  if (chosen.length < target) {
    const rest = shuffle(
      pool.filter((q) => !used.has(q.id)),
      random,
    ).sort((a, b) => rank(a) - rank(b));
    for (const q of rest) {
      if (chosen.length >= target) break;
      chosen.push(q);
      used.add(q.id);
    }
  }
  return chosen;
}
