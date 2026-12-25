import type { Plan } from './plan-checks.ts';
import type { Command, Outcome } from './run-command.ts';

export interface Runner {
  runQuietly: (command: Command) => Promise<Outcome>;
  print: (line: string) => void;
}

const describeOutcome = ({ name, isPassed, output }: Outcome) =>
  isPassed ? `✓ ${name}` : [`✗ ${name}`, output].filter(Boolean).join('\n');

const hasPassed = async (command: Command, { runQuietly, print }: Runner) => {
  const outcome = await runQuietly(command);
  print(describeOutcome(outcome));
  return outcome.isPassed;
};

const planUnitTests = (unitTests: string[]): Command[] =>
  unitTests.length === 0 ? [] : [{ name: 'Unit tests', command: 'vitest', options: ['run', ...unitTests] }];

export const hasPlanPassed = async ({ quickChecks, unitTests }: Plan, runner: Runner): Promise<boolean> => {
  const results = await Promise.all([...quickChecks, ...planUnitTests(unitTests)].map(async (command) => hasPassed(command, runner)));
  return results.every(Boolean);
};
