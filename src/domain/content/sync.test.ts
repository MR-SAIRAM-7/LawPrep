import { diffHeaders } from './sync';

describe('sync diff', () => {
  it('downloads new and newer items only', () => {
    const local = new Map([
      ['A', 1],
      ['B', 2],
    ]);
    const diff = diffHeaders(
      [
        { id: 'A', version: 1, status: 'published' },
        { id: 'B', version: 3, status: 'published' },
        { id: 'C', version: 1, status: 'published' },
      ],
      local,
    );
    expect(diff.download).toEqual(['B', 'C']);
    expect(diff.newIds).toEqual(['C']);
  });

  it('downloads a retirement for a set the phone has, but skips retired sets it never had', () => {
    const diff = diffHeaders(
      [
        { id: 'A', version: 2, status: 'retired' },
        { id: 'Z', version: 4, status: 'retired' },
      ],
      new Map([['A', 1]]),
    );
    expect(diff.download).toEqual(['A']);
    expect(diff.newIds).toEqual([]);
  });
});
