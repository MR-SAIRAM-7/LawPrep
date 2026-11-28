import { QuestionSchema } from './schema';
import { configureTaxonomy, isTopicInSection, sectionOfTopic, topicLabel, topicsOf } from './taxonomy';

const question = (topic: string) => ({
  id: 'TG-2025-5Y-S1-Q001',
  setId: 'TG-2025-5Y-S1',
  position: 1,
  section: 'GK_MA',
  topic,
  question: { en: 'Q?' },
  options: ['a', 'b', 'c', 'd'].map((t, i) => ({ key: 'ABCD'[i], text: { en: t } })),
  correct: 'A',
  reviewStatus: 'reviewed',
});

afterEach(() => configureTaxonomy(null, { strict: true }));

describe('taxonomy registry', () => {
  it('uses the built-in topics until a profile is installed', () => {
    expect(topicsOf('LAW_APTITUDE')).toContain('CONSTITUTION');
    expect(topicLabel('CONSTITUTION')).toBe('Constitution of India');
    expect(sectionOfTopic('TELANGANA')).toBe('GK_MA');
  });

  it('installs topics and labels from the exam profile', () => {
    configureTaxonomy([{ id: 'GK_MA', topics: [{ id: 'TELANGANA_MOVEMENT', label: 'Telangana Movement' }] }]);
    expect(topicsOf('GK_MA')).toEqual(['TELANGANA_MOVEMENT']);
    expect(topicLabel('TELANGANA_MOVEMENT')).toBe('Telangana Movement');
    // Other parts keep their defaults.
    expect(topicsOf('LAW_APTITUDE')).toContain('TORTS');
    expect(QuestionSchema.safeParse(question('TELANGANA_MOVEMENT')).success).toBe(true);
  });

  it('rejects unknown tags in strict mode and accepts them in lenient mode', () => {
    expect(QuestionSchema.safeParse(question('BRAND_NEW_TOPIC')).success).toBe(false);
    configureTaxonomy(null, { strict: false });
    expect(QuestionSchema.safeParse(question('BRAND_NEW_TOPIC')).success).toBe(true);
    expect(topicLabel('BRAND_NEW_TOPIC')).toBe('Brand New Topic');
    // A known topic still belongs to its own part only.
    expect(isTopicInSection('GK_MA', 'CONSTITUTION')).toBe(false);
  });
});
