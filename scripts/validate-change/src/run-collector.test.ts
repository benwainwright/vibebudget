import { expect, test } from 'bun:test';
import { describeRun } from './run-collector.ts';

const functionsKey = 'f';
const run = { test: 'good.test.ts', setupFiles: ['setup.ts'], filesLoaded: ['page.ts', 'sum.ts'] };
const coverage = { 'page.ts': { [functionsKey]: {} }, 'sum.ts': { [functionsKey]: { add: 1 } } };
test('describes what a completed test loaded, ran and used as setup', () => {
  expect(describeRun({ ...run, exitCode: 0, coverage, output: 'all good' })).toEqual([{ ...run, filesRun: ['sum.ts'] }]);
});

test('keeps what a failed test printed', () => {
  expect(describeRun({ ...run, exitCode: 1, coverage, output: 'expected 2' })).toEqual([
    { ...run, filesRun: ['sum.ts'], failure: 'expected 2' },
  ]);
});

test('never reuses a test that was cut short', () => {
  expect(describeRun({ ...run, exitCode: 0, coverage: undefined, output: '' })).toEqual([]);
});
