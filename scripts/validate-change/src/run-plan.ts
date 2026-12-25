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

const havePassedTests = async (command: Command, { runLive, print }: Runner) => {
  if (command.options.length <= 1) return true;
  print(`\n${command.name}`);
  const outcome = await runLive(command);
  print(describeOutcome(outcome));
  return outcome.isPassed;
};

export const hasPlanPassed = async ({ quickChecks, unitTests, specs }: Plan, runner: Runner): Promise<boolean> => {
  const quickResults = await Promise.all(quickChecks.map(async (command) => hasPassedQuickCheck(command, runner)));
  const hasPassedUnitTests = await havePassedTests({ name: 'Unit tests', command: 'vitest', options: ['run', ...unitTests] }, runner);
  if (hasPassedUnitTests && quickResults.every(Boolean)) {
    return havePassedTests({ name: 'End-to-end tests', command: 'playwright', options: ['test', ...specs] }, runner);
  }
  if (specs.length > 0) runner.print('\nEnd-to-end tests skipped, because something above failed');
  return false;
};
