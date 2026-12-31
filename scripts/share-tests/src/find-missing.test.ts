import { expect, test } from 'bun:test';
import { findMissing } from './find-missing.ts';

test('names the files that no machine ran', () => {
  expect(findMissing({ files: ['a', 'b', 'c'], ran: ['c', 'a'] })).toEqual(['b']);
  expect(findMissing({ files: ['a'], ran: ['a'] })).toEqual([]);
});
