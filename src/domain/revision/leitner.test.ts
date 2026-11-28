import { cycleKey, enqueue, isDue, review } from './leitner';

describe('Leitner revision', () => {
  const today = '2026-12-01';

  it('enqueues a new item into box 1, due tomorrow', () => {
    const item = enqueue(undefined, 'Q1', 'WRONG', today);
    expect(item).toMatchObject({ box: 1, dueDay: '2026-12-02', status: 'OPEN', lapses: 0 });
    expect(isDue(item, today)).toBe(false);
    expect(isDue(item, '2026-12-02')).toBe(true);
  });

  it('walks through 1, 3, 7, 14 days and closes', () => {
    let item = enqueue(undefined, 'Q1', 'WRONG', today);
    item = review(item, true, '2026-12-02');
    expect(item).toMatchObject({ box: 2, dueDay: '2026-12-05' });
    item = review(item, true, '2026-12-05');
    expect(item).toMatchObject({ box: 3, dueDay: '2026-12-12' });
    item = review(item, true, '2026-12-12');
    expect(item).toMatchObject({ box: 4, dueDay: '2026-12-26' });
    item = review(item, true, '2026-12-26');
    expect(item.status).toBe('CLOSED');
  });

  it('sends a wrong answer back to box 1', () => {
    let item = enqueue(undefined, 'Q1', 'WRONG', today);
    item = review(item, true, '2026-12-02');
    item = review(item, false, '2026-12-05');
    expect(item).toMatchObject({ box: 1, dueDay: '2026-12-06', lapses: 1 });
  });

  it('ignores reviews of items that are not due', () => {
    const item = enqueue(undefined, 'Q1', 'WRONG', today);
    expect(review(item, true, today)).toBe(item);
  });

  it('resets on a new mistake but keeps a bookmark as is', () => {
    let item = enqueue(undefined, 'Q1', 'WRONG', today);
    item = review(item, true, '2026-12-02');
    expect(enqueue(item, 'Q1', 'BOOKMARK', '2026-12-03')).toBe(item);
    const reset = enqueue(item, 'Q1', 'WRONG', '2026-12-03');
    expect(reset).toMatchObject({ box: 1, dueDay: '2026-12-04', createdDay: today, lapses: 1 });
  });

  it('identifies due cycles uniquely', () => {
    const item = enqueue(undefined, 'Q1', 'WRONG', today);
    expect(cycleKey(item)).toBe('Q1:1:2026-12-02');
  });
});
