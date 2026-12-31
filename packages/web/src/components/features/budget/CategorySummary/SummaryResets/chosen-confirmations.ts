import type { BudgetCategoryLine, Minor } from '@budget/core';
import { getChosenName } from '#src/components/features/budget/CategorySummary/chosen-name.ts';
import { formatMoneyAmount } from '#src/lib/format.ts';

export type ChosenReset = 'overfunded' | 'available';

interface ChosenConfirmationsInput {
  readonly categories: readonly BudgetCategoryLine[];
  readonly overfunded: Minor | null;
}

export function buildChosenConfirmations({ categories, overfunded }: ChosenConfirmationsInput) {
  const name = getChosenName(categories);
  return {
    overfunded: {
      title: `Reset overfunded in ${name}?`,
      description: `${formatMoneyAmount(overfunded ?? 0)} goes back to Ready to Assign. What the targets and scheduled payments need stays.`,
    },
    available: {
      title: `Reset available in ${name}?`,
      description: 'Nothing is left available. Money not yet spent goes back to Ready to Assign, and any overspending is taken out of it.',
    },
  };
}
