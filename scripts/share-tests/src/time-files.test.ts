import { expect, test } from 'bun:test';
import { timeFiles } from './time-files.ts';

test('a file takes from its first test’s start to its last one’s end, with what happens between them', () => {
  const runs = [
    { file: 'a', startedAt: 100, duration: 10 },
    { file: 'b', startedAt: 500, duration: 7 },
    { file: 'a', startedAt: 150, duration: 20 },
  ];
  expect(timeFiles(runs)).toEqual(
    new Map([
      ['a', 70],
      ['b', 7],
    ]),
  );
});
