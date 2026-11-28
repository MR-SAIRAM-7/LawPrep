import type { SectionId, TopicId } from '../content/taxonomy';
import { pickDailyChallenge, pickPracticeQuestions, seededRandom } from './selection';

const q = (id: string, section: SectionId, topic: TopicId) => ({ id, section, topic });

const pool = [
  ...Array.from({ length: 6 }, (_, i) => q(`A${i}`, 'GK_MA', 'HISTORY')),
  ...Array.from({ length: 4 }, (_, i) => q(`B${i}`, 'CURRENT_AFFAIRS', 'AWARDS')),
  ...Array.from({ length: 6 }, (_, i) => q(`C${i}`, 'LAW_APTITUDE', 'CONSTITUTION')),
  ...Array.from({ length: 4 }, (_, i) => q(`T${i}`, 'LAW_APTITUDE', 'TORTS')),
];

describe('question selection', () => {
  it('is deterministic for a seed', () => {
    const a = seededRandom('2026-12-01');
    const b = seededRandom('2026-12-01');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('prefers unseen questions', () => {
    const seen = new Set(pool.filter((p) => p.id.startsWith('C')).map((p) => p.id));
    const lawPool = pool.filter((p) => p.section === 'LAW_APTITUDE');
    const picked = pickPracticeQuestions(lawPool, { count: 4, seenIds: seen, seed: 'x' });
    expect(picked.every((p) => p.id.startsWith('T'))).toBe(true);
  });

  it('builds a balanced challenge, favouring focus topics up to a limit', () => {
    const picked = pickDailyChallenge(pool, {
      mix: { GK_MA: 3, CURRENT_AFFAIRS: 2, LAW_APTITUDE: 5 },
      seenIds: new Set(),
      recentIds: new Set(),
      focusTopics: new Set<TopicId>(['TORTS']),
      maxFocus: 3,
      seed: '2026-12-01',
    });
    expect(picked).toHaveLength(10);
    expect(new Set(picked.map((p) => p.id)).size).toBe(10);
    const bySection = (s: SectionId) => picked.filter((p) => p.section === s).length;
    expect([bySection('GK_MA'), bySection('CURRENT_AFFAIRS'), bySection('LAW_APTITUDE')]).toEqual([3, 2, 5]);
    expect(picked.filter((p) => p.topic === 'TORTS')).toHaveLength(3);
  });

  it('avoids recent challenge questions when possible and fills from elsewhere when short', () => {
    const recent = new Set(['B0', 'B1']);
    const picked = pickDailyChallenge(pool, {
      mix: { CURRENT_AFFAIRS: 2 },
      seenIds: new Set(),
      recentIds: recent,
      focusTopics: new Set(),
      maxFocus: 0,
      seed: 's',
    });
    expect(picked.some((p) => recent.has(p.id))).toBe(false);

    const short = pickDailyChallenge(pool.slice(0, 3), {
      mix: { GK_MA: 2, LAW_APTITUDE: 2 },
      seenIds: new Set(),
      recentIds: new Set(),
      focusTopics: new Set(),
      maxFocus: 0,
      seed: 's',
    });
    expect(short).toHaveLength(3);
  });
});
