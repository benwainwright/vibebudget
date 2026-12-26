import { type BudgetCategoryLine, type Minor } from '@budget/core';
import { chosenName } from '#src/components/CategorySummary/chosen-name.ts';
import { money } from '#src/lib/format.ts';

export type ChosenReset = 'overfunded' | 'available';

interface ChosenConfirmationsInput {
  readonly categories: readonly BudgetCategoryLine[];
  readonly overfunded: Minor | null;
}

export function chosenConfirmations({ categories, overfunded }: ChosenConfirmationsInput) {
  const name = chosenName(categories);
  return {
    overfunded: {
      title: `Take back what’s overfunded in ${name}?`,
      description: `${money(overfunded ?? 0)} goes back to Ready to Assign. What the targets and scheduled payments need stays.`,
    },
    available: {
      title: `Put everything available in ${name} back in Ready to Assign?`,
      description: 'Nothing is left available. Money not yet spent goes back to Ready to Assign, and any overspending is taken out of it.',
    },
  };
}
