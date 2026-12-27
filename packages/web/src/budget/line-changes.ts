import { formatMonth, type Minor, type Month, type TargetRule } from '@budget/core';
import { client } from '#src/api/client.ts';
import { unwrap } from '#src/api/unwrap.ts';
import { money } from '#src/lib/format.ts';
import { assignedNow, categoryNamed } from '#src/offline/describe-change.ts';
import type { KeptNote } from '#src/offline/keep-for-later.ts';
import { sentOnce } from '#src/offline/sent-once.ts';
import type { QueryClient } from '@tanstack/react-query';
import { assignByHandInBudget } from './assign-in-budget.ts';
import { changeGivenUp } from './given-up-in-budget.ts';
import { snoozeInBudget } from './snooze-in-budget.ts';
import { resetTargetInBudget, targetInBudget } from './target-in-budget.ts';
import type { BudgetChange } from './useBudgetChange.ts';

interface Line {
  readonly categoryId: string;
}

const categoryClient = client.budget[':month'].categories[':id'];

const noteOf =
  <Input extends Line>(month: Month, what: (input: Input) => string) =>
  (input: Input, queryClient: QueryClient): KeptNote => ({
    label: `${what(input)} ${categoryNamed(queryClient, input.categoryId)} in ${formatMonth(month)}`,
  });

export const assignment = (month: Month): BudgetChange<Line & { amount: Minor }> => ({
  save: ({ categoryId: id, amount }) =>
    unwrap(categoryClient.$put({ param: { month, id }, json: { amount } }, sentOnce())),
  show: (budget, input) => assignByHandInBudget({ budget, ...input }),
  kept: (input, queryClient) => ({
    ...noteOf<typeof input>(month, ({ amount }) => `Assign ${money(amount)} to`)(
      input,
      queryClient,
    ),
    was: assignedNow({ queryClient, month, categoryId: input.categoryId }),
  }),
});

export const targetChange = (month: Month): BudgetChange<Line & { rule: TargetRule | null }> => ({
  save: ({ categoryId: id, rule }) =>
    unwrap(
      categoryClient.target.$put(
        { param: { month, id }, json: rule ?? { amount: null } },
        sentOnce(),
      ),
    ),
  show: (budget, input) => targetInBudget({ budget, ...input }),
  kept: noteOf(month, ({ rule }) => (rule ? 'Set the target for' : 'Delete the target for')),
});

export const targetReset = (month: Month): BudgetChange<Line & { before: TargetRule }> => ({
  save: ({ categoryId: id }) =>
    unwrap(categoryClient.target.$delete({ param: { month, id } }, sentOnce())),
  show: (budget, input) => resetTargetInBudget({ budget, ...input }),
  kept: noteOf(month, () => 'Reset the target for'),
});

export const snoozing = (month: Month): BudgetChange<Line & { snoozed: boolean }> => ({
  save: ({ categoryId: id, snoozed }) =>
    unwrap(
      categoryClient.target.snooze.$put({ param: { month, id }, json: { snoozed } }, sentOnce()),
    ),
  show: (budget, input) => snoozeInBudget({ budget, ...input }),
  kept: noteOf(month, ({ snoozed }) =>
    snoozed ? 'Snooze the target for' : 'Stop snoozing the target for',
  ),
});

export const askingAgain = (month: Month): BudgetChange<Line> => ({
  save: ({ categoryId: id }) =>
    unwrap(categoryClient.target['given-up'].$delete({ param: { month, id } }, sentOnce())),
  show: (budget, { categoryId }) => changeGivenUp({ budget, categoryId, givenUpIn: () => 0 }),
  kept: noteOf(month, () => 'Ask again for the target of'),
});
