import { expect, test } from 'bun:test';
import { listFilesRun } from './functions-run.ts';

const functionsKey = 'f';
test('counts only files that executed an instrumented function', () => {
  expect(
    listFilesRun({
      page: { [functionsKey]: {} },
      view: { [functionsKey]: { one: 0 } },
      sum: { [functionsKey]: { one: 0, two: 2 } },
    }),
  ).toEqual(['sum']);
});

test('rejects incomplete or corrupt recordings rather than caching a pass', () => {
  for (const input of [undefined, { page: undefined }, { page: {} }, { page: { [functionsKey]: { one: 'bad' } } }]) {
    expect(() => listFilesRun(input)).toThrow('Invalid execution counts');
  }
});
