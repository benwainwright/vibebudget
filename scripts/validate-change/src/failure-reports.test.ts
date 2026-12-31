import { expect, test } from 'bun:test';
import { reportNewFailures } from './failure-reports.ts';
import type { Pass } from './passed-tests.ts';

const failed = (test: string, failure: Pass['failure']): Pass => ({
  test,
  filesRun: [],
  fingerprint: 'now',
  ...(failure && { failure }),
});
const PAGE = failed('web/page.test.ts', { output: 'expected 2', savedAt: 1 });
const takeFingerprint = () => 'now';

test('reports each current failure once, with what it printed', () => {
  const passes = [PAGE, { test: 'web/good.test.ts', filesRun: [], fingerprint: 'now' }];
  const first = reportNewFailures({ passes, takeFingerprint, reported: [] });
  expect(first.message).toContain('✗ web/page.test.ts\nexpected 2');
  expect(first.message).not.toContain('good');
  const again = reportNewFailures({ passes, takeFingerprint, reported: first.reported });
  expect(again).toEqual({ message: '', reported: first.reported });
});

test('reports a test again when it fails again later', () => {
  const { reported } = reportNewFailures({ passes: [PAGE], takeFingerprint, reported: [] });
  const later = failed('web/page.test.ts', { output: 'expected 3', savedAt: 2 });
  const report = reportNewFailures({ passes: [later], takeFingerprint, reported });
  expect(report.message).toContain('expected 3');
});

test('leaves out a failure whose code has changed since', () => {
  const report = reportNewFailures({
    passes: [PAGE],
    takeFingerprint: () => 'edited',
    reported: [],
  });
  expect(report.message).toBe('');
});

test('cuts a long output short', () => {
  const noisy = failed('web/noisy.test.ts', { output: 'x'.repeat(5000), savedAt: 1 });
  const { message } = reportNewFailures({ passes: [noisy], takeFingerprint, reported: [] });
  expect(message).toContain('… cut short. See node_modules/.cache/watch-tests.log');
  expect(message.length).toBeLessThan(4500);
});
