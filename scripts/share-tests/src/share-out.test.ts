import { describe, expect, test } from 'bun:test';
import { shareOut } from './share-out.ts';
import { NO_TIMES } from './test-times.ts';

const FILES = ['a', 'b', 'c', 'd', 'e'];

describe('sharing test files out between machines', () => {
  test('evens out how long the machines take', () => {
    const times = new Map([
      ['a', 1],
      ['b', 2],
      ['c', 3],
      ['d', 4],
      ['e', 8],
    ]);
    expect(shareOut({ files: FILES, times, machines: 2 })).toEqual([
      ['e', 'a'],
      ['d', 'c', 'b'],
    ]);
  });

  test('gives every file to exactly one machine', () => {
    const shares = shareOut({ files: FILES, times: new Map([['b', 100]]), machines: 3 });
    expect(shares.flat()).toHaveLength(FILES.length);
    expect(new Set(shares.flat())).toEqual(new Set(FILES));
  });

  test('counts a file with no time as a typical one', () => {
    const times = new Map([
      ['a', 10],
      ['b', 2],
    ]);
    expect(shareOut({ files: ['a', 'b', 'new'], times, machines: 2 })).toEqual([['a'], ['new', 'b']]);
  });

  test('gives each machine as many files as the next when no times are saved', () => {
    expect(shareOut({ files: FILES, times: NO_TIMES, machines: 2 })).toEqual([
      ['a', 'c', 'e'],
      ['b', 'd'],
    ]);
  });

  test('shares the same files the same way, whatever order they come in', () => {
    const shares = shareOut({ files: FILES, times: NO_TIMES, machines: 3 });
    expect(shareOut({ files: FILES.toReversed(), times: NO_TIMES, machines: 3 })).toEqual(shares);
  });
});
