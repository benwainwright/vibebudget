import { expect, test } from 'bun:test';
import { findPartlyStagedPaths, parseStagedFiles } from './staged-files.ts';

test('reads what git says is staged, spaces, single letters and all', () => {
  expect(parseStagedFiles('M\0a file.ts\0D\0gone.ts\0A\0D\0')).toEqual([
    { path: 'a file.ts', isDeleted: false },
    { path: 'gone.ts', isDeleted: true },
    { path: 'D', isDeleted: false },
  ]);
});

test('reads nothing staged', () => {
  expect(parseStagedFiles('')).toEqual([]);
});

test('finds staged files edited again since', () => {
  const staged = parseStagedFiles('M\0one.ts\0M\0two.ts\0');
  expect(findPartlyStagedPaths(staged, 'two.ts\0three.ts\0')).toEqual(['two.ts']);
});

test('ignores incomplete git records and preserves newlines in filenames', () => {
  expect(parseStagedFiles('M\0two\nlines.ts\0D\0')).toEqual([{ path: 'two\nlines.ts', isDeleted: false }]);
});
