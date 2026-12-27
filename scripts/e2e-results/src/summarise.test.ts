import { describe, expect, test } from 'vitest';
import { summarise, type TestResult } from './summarise.ts';

const ended = (outcome: TestResult['outcome'], name = 'a test'): TestResult => ({ name, outcome });

describe('the count of end-to-end tests', () => {
  test('counts how each test ended', () => {
    const tests = [
      ended('expected'),
      ended('expected'),
      ended('expected'),
      ended('unexpected'),
      ended('flaky'),
      ended('skipped'),
    ];
    expect(summarise({ tests, isComplete: true })).toContain(
      '| Total | Passed | Failed | Passed on a retry | Skipped |',
    );
    expect(summarise({ tests, isComplete: true })).toContain('| 6 | 3 | 1 | 1 | 1 |');
  });

  test('names the tests that failed, and those that needed a retry', () => {
    const tests = [
      ended('expected', 'fine'),
      ended('unexpected', 'broken'),
      ended('flaky', 'shaky'),
    ];
    const summary = summarise({ tests, isComplete: true });
    expect(summary).toContain('### Failed\n\n- broken\n');
    expect(summary).toContain('### Passed on a retry\n\n- shaky\n');
    expect(summary).not.toContain('fine');
  });

  test('is only a count when every test passed', () => {
    expect(summarise({ tests: [ended('expected')], isComplete: true })).not.toContain('###');
  });

  test('says when tests are missing', () => {
    expect(summarise({ tests: [], isComplete: false })).toContain(
      'tests are missing from this count',
    );
    expect(summarise({ tests: [], isComplete: true })).not.toContain('missing');
  });
});
