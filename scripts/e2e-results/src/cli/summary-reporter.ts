import { appendFileSync } from 'node:fs';
import type { FullConfig, Reporter, Suite, TestCase } from '@playwright/test/reporter';
import { summarise } from '#scripts/e2e-results/src/summarise.ts';

const nameOf = (test: TestCase) => test.titlePath().filter(Boolean).slice(1).join(' › ');

export default class SummaryReporter implements Reporter {
  private tests: TestCase[] = [];

  public onBegin(_config: FullConfig, suite: Suite) {
    this.tests = suite.allTests();
  }

  public onEnd() {
    const tests = this.tests.map((test) => ({ name: nameOf(test), outcome: test.outcome() }));
    const isExplained =
      process.env['E2E_RESULT'] !== 'failure' ||
      tests.some(({ outcome }) => outcome === 'unexpected');
    appendFileSync(
      process.env['GITHUB_STEP_SUMMARY'] ?? '/dev/stdout',
      summarise({ tests, isComplete: isExplained }),
    );
  }
}
