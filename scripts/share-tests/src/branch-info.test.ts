import { expect, test } from 'bun:test';
import { branchInfo } from './branch-info.ts';

test('attributes an implicit else to the end of the conditional without losing the branch', () => {
  const start = { line: 1, column: 0 };
  const end = { line: 3, column: 2 };
  const loc = { start, end };
  const locations = [loc, { start: {}, end: {} }];
  const branch = branchInfo.parse({ type: 'if', loc, locations, line: 1 });
  expect(branch.locations).toEqual([loc, { start: end, end }]);
});
