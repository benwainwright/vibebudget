import { expect, test } from 'bun:test';
import { sortUnique } from './sort-unique.ts';

test('sorts names, keeping one of each', () => {
  expect(sortUnique(['b', 'a', 'b', 'c'])).toEqual(['a', 'b', 'c']);
});
