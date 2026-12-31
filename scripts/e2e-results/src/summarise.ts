export interface TestResult {
  readonly name: string;
  readonly outcome: 'expected' | 'unexpected' | 'flaky' | 'skipped';
}

interface Results {
  readonly tests: readonly TestResult[];
  readonly isComplete: boolean;
}

const INCOMPLETE = '**Some machines stopped before reporting, so tests are missing from this count.**';

function list(heading: string, tests: readonly TestResult[]): string[] {
  return tests.length === 0 ? [] : ['', `### ${heading}`, '', ...tests.map(({ name }) => `- ${name}`)];
}

export function summarise({ tests, isComplete }: Results): string {
  const findByOutcome = (outcome: TestResult['outcome']) => tests.filter((test) => test.outcome === outcome);
  const [passed, failed, flaky, skipped] = [
    findByOutcome('expected'),
    findByOutcome('unexpected'),
    findByOutcome('flaky'),
    findByOutcome('skipped'),
  ];
  const counts = [tests, passed, failed, flaky, skipped].map(({ length }) => String(length));
  return [
    '## End-to-end tests',
    '',
    ...(isComplete ? [] : [INCOMPLETE, '']),
    '| Total | Passed | Failed | Passed on a retry | Skipped |',
    '| --- | --- | --- | --- | --- |',
    `| ${counts.join(' | ')} |`,
    ...list('Failed', failed),
    ...list('Passed on a retry', flaky),
    '',
  ].join('\n');
}
