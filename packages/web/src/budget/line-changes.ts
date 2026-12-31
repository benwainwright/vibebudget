import { formatMonth, type Minor, type Month, type TargetRule } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';
import { findAssignedNow, getCategoryNamed } from '#src/offline/describe-change.ts';
import type { KeptNote } from '#src/offline/keep-for-later.ts';
import { sendOnce } from '#src/offline/sent-once.ts';
import type { QueryClient } from '@tanstack/react-query';
import { assignByHandInBudget } from './assign-in-budget.ts';
import { changeGivenUp } from './given-up-in-budget.ts';
import { snoozeInBudget } from './snooze-in-budget.ts';
import { resetTargetInBudget, setTargetInBudget } from './target-in-budget.ts';
import type { BudgetChange } from './useBudgetChange.ts';

interface Line {
  readonly categoryId: string;
}

const categoryClient = client.budget[':month'].categories[':id'];

const createNote =
  <Input extends Line>(month: Month, what: (input: Input) => string) =>
  (input: Input, queryClient: QueryClient): KeptNote => ({
    label: `${what(input)} ${getCategoryNamed(queryClient, input.categoryId)} in ${formatMonth(month)}`,
  });

export const buildAssignment = (month: Month): BudgetChange<Line & { amount: Minor }> => ({
  save: ({ categoryId: id, amount }) => unwrap(categoryClient.$put({ param: { month, id }, json: { amount } }, sendOnce())),
  show: (budget, input) => assignByHandInBudget({ budget, ...input }),
  kept: (input, queryClient) => ({
    ...createNote<typeof input>(month, ({ amount }) => `Assign ${formatMoneyAmount(amount)} to`)(input, queryClient),
    was: findAssignedNow({ queryClient, month, categoryId: input.categoryId }),
  }),
});

export const buildTargetChange = (month: Month): BudgetChange<Line & { rule: TargetRule | null }> => ({
  save: ({ categoryId: id, rule }) =>
    unwrap(categoryClient.target.$put({ param: { month, id }, json: rule ?? { amount: null } }, sendOnce())),
  show: (budget, input) => setTargetInBudget({ budget, ...input }),
  kept: createNote(month, ({ rule }) => (rule ? 'Set the target for' : 'Delete the target for')),
});

export const buildTargetReset = (month: Month): BudgetChange<Line & { before: TargetRule }> => ({
  save: ({ categoryId: id }) => unwrap(categoryClient.target.$delete({ param: { month, id } }, sendOnce())),
  show: (budget, input) => resetTargetInBudget({ budget, ...input }),
  kept: createNote(month, () => 'Reset the target for'),
});

export const buildSnoozing = (month: Month): BudgetChange<Line & { snoozed: boolean }> => ({
  save: ({ categoryId: id, snoozed }) => unwrap(categoryClient.target.snooze.$put({ param: { month, id }, json: { snoozed } }, sendOnce())),
  show: (budget, input) => snoozeInBudget({ budget, ...input }),
  kept: createNote(month, ({ snoozed }) => (snoozed ? 'Snooze the target for' : 'Stop snoozing the target for')),
});

export const buildAskingAgain = (month: Month): BudgetChange<Line> => ({
  save: ({ categoryId: id }) => unwrap(categoryClient.target['given-up'].$delete({ param: { month, id } }, sendOnce())),
  show: (budget, { categoryId }) => changeGivenUp({ budget, categoryId, givenUpIn: () => 0 }),
  kept: createNote(month, () => 'Ask again for the target of'),
});
