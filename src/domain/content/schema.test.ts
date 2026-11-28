import { ExamProfileSchema, localized, QuestionSchema } from './schema';

const base = {
  id: 'AP-2025-5Y-S1-Q045',
  setId: 'AP-2025-5Y-S1',
  position: 45,
  section: 'LAW_APTITUDE',
  topic: 'LEGAL_MAXIMS',
  question: { en: 'Question?' },
  options: [
    { key: 'A', text: { en: 'a' } },
    { key: 'B', text: { en: 'b' } },
    { key: 'C', text: { en: 'c' } },
    { key: 'D', text: { en: 'd' } },
  ],
  correct: 'B',
  reviewStatus: 'reviewed',
};

describe('content schema', () => {
  it('accepts a valid question and defaults the version', () => {
    const q = QuestionSchema.parse(base);
    expect(q.version).toBe(1);
  });

  it('rejects a correct key that is not an option', () => {
    const r = QuestionSchema.safeParse({ ...base, correct: 'E' });
    expect(r.success).toBe(false);
  });

  it('rejects a topic from another section', () => {
    const r = QuestionSchema.safeParse({ ...base, topic: 'HISTORY' });
    expect(r.success).toBe(false);
  });

  it('rejects duplicate option keys and unknown topics', () => {
    expect(
      QuestionSchema.safeParse({
        ...base,
        options: [...base.options.slice(0, 3), { key: 'A', text: { en: 'x' } }],
      }).success,
    ).toBe(false);
    expect(QuestionSchema.safeParse({ ...base, topic: 'ASTROLOGY' }).success).toBe(false);
  });

  it('derives total questions for an exam profile', () => {
    const p = ExamProfileSchema.parse({
      id: 'AP_LAWCET_5Y',
      name: 'AP LAWCET (5-year LLB)',
      state: 'AP',
      level: '5Y',
      durationMin: 90,
      optionsPerQuestion: 4,
      negativeMarkPerWrong: 0,
      sections: [
        { id: 'GK_MA', questionCount: 30 },
        { id: 'CURRENT_AFFAIRS', questionCount: 30 },
        { id: 'LAW_APTITUDE', questionCount: 60 },
      ],
      languages: ['en', 'te'],
    });
    expect(p.totalQuestions).toBe(120);
  });

  it('falls back to English when Telugu is missing', () => {
    expect(localized({ en: 'Hello' }, 'te')).toBe('Hello');
    expect(localized({ en: 'Hello', te: 'నమస్కారం' }, 'te')).toBe('నమస్కారం');
  });
});
