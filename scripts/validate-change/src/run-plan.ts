import type { Plan } from './plan-checks.ts';
import type { Command, Outcome } from './run-command.ts';

export interface Runner {
  runQuietly: (command: Command) => Promise<Outcome>;
  runLive: (command: Command) => Promise<Outcome>;
  print: (line: string) => void;
}

const describeOutcome = ({ name, isPassed, output }: Outcome) =>
  isPassed ? `✓ ${name}` : [`✗ ${name}`, output].filter(Boolean).join('\n');

const hasPassedQuickCheck = async (command: Command, { runQuietly, print }: Runner) => {
  const outcome = await runQuietly(command);
  print(describeOutcome(outcome));
  return outcome.isPassed;
};

const havePassedUnitTests = async (unitTests: string[], { runLive, print }: Runner) => {
  if (unitTests.length === 0) return true;
  print('');
  const outcome = await runLive({ name: 'Unit tests', command: 'vitest', options: ['run', ...unitTests] });
  print(describeOutcome(outcome));
  return outcome.isPassed;
};

export const hasPlanPassed = async ({ quickChecks, unitTests }: Plan, runner: Runner): Promise<boolean> => {
  const quickResults = await Promise.all(quickChecks.map(async (command) => hasPassedQuickCheck(command, runner)));
  const hasPassedUnitTests = await havePassedUnitTests(unitTests, runner);
  return hasPassedUnitTests && quickResults.every(Boolean);
};
