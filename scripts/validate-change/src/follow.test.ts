import { expect, test } from 'vitest';
import { follow } from './follow.ts';

test('reaches everything from each start once, even in a circle', () => {
  const next = new Map([
    ['one', ['two', 'three']],
    ['two', ['four', 'one']],
    ['three', ['four']],
  ]);
  expect(follow(['one', 'five'], (file) => next.get(file) ?? [])).toEqual([
    'one',
    'five',
    'two',
    'three',
    'four',
  ]);
});
