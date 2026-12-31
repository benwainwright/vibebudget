import { planLint, planTypechecks } from './plan-checks.ts';
import type { Command, Outcome } from './run-command.ts';

export const EDIT_HAS_LINT_ERRORS = 1;
export const EDIT_WAS_NOT_LINTED = 2;
export const EDIT_HAS_TYPE_ERRORS = 3;

const LINTER_DID_NOT_START = /^(?:Failed to parse oxlint configuration file|ENOENT )/;

export interface EditCheck {
  exitCode: number;
  report: string;
}

type Run = (command: Command) => Promise<Outcome>;

const findFailures = async (commands: Command[], run: Run) => {
  const outcomes = await Promise.all(commands.map(async (command) => run(command)));
  return outcomes.filter(({ isPassed }) => !isPassed);
};

const describeFailures = (failures: Outcome[]) => failures.map(({ name, output }) => [`✗ ${name}`, output].filter(Boolean).join('\n'));

const chooseExitCode = (lintFailures: Outcome[], typeFailures: Outcome[]) => {
  if (lintFailures.some(({ output }) => LINTER_DID_NOT_START.test(output))) {
    return EDIT_WAS_NOT_LINTED;
  }
  if (typeFailures.length > 0) {
    return EDIT_HAS_TYPE_ERRORS;
  }
  return lintFailures.length > 0 ? EDIT_HAS_LINT_ERRORS : 0;
};

export const checkEdit = async (file: string, run: Run): Promise<EditCheck> => {
  const [lintFailures, typeFailures] = await Promise.all([findFailures(planLint([file]), run), findFailures(planTypechecks([file]), run)]);
  return {
    exitCode: chooseExitCode(lintFailures, typeFailures),
    report: describeFailures([...lintFailures, ...typeFailures]).join('\n'),
  };
};
