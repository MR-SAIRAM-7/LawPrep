import { SeedBundleSchema } from './schema';

describe('bundled seed', () => {
  it('parses with the same schema the app uses on first launch', () => {
    const seed = SeedBundleSchema.parse(require('../../../assets/seed/seed.json'));
    expect(seed.seedVersion).toBeGreaterThan(0);
    expect(seed.examProfiles.length).toBeGreaterThan(0);

    const ids = new Set(seed.sets.flatMap((s) => s.questions.map((q) => q.id)));
    for (const card of seed.cards) {
      for (const id of [...card.questionIds, ...card.quickCheckIds]) expect(ids.has(id)).toBe(true);
    }
  });
});
