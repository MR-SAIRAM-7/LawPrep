import { addDays, dayRange, diffDays, isWithin, toDayKey } from './day';

describe('day keys', () => {
  it('formats local dates', () => {
    expect(toDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });

  it('diffs days', () => {
    expect(diffDays('2026-11-28', '2026-12-05')).toBe(7);
    expect(diffDays('2026-12-05', '2026-11-28')).toBe(-7);
  });

  it('builds inclusive ranges', () => {
    expect(dayRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(dayRange('2026-12-02', '2026-12-01')).toEqual([]);
  });

  it('checks ranges inclusively', () => {
    const r = { start: '2027-02-10', end: '2027-03-20' };
    expect(isWithin('2027-02-10', r)).toBe(true);
    expect(isWithin('2027-03-20', r)).toBe(true);
    expect(isWithin('2027-03-21', r)).toBe(false);
  });

  it('rejects malformed keys', () => {
    expect(() => addDays('2026-1-1', 1)).toThrow();
  });
});
