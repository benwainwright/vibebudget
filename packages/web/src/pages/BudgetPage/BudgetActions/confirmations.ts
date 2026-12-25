import { currentMonth, formatMonth, type Month } from '@budget/core';

export type Confirming = 'rebudget' | 'assigned' | 'available';

interface Confirmation {
  readonly title: string;
  readonly description: string | null;
  readonly confirmText: string;
}

export const confirmations = (month: Month): Record<Confirming, Confirmation> => ({
  rebudget: {
    title: `Re-budget ${formatMonth(currentMonth())}?`,
    description:
      'Puts the money not yet spent back in Ready to Assign and covers any overspending from it, then runs auto budget to share it out again.',
    confirmText: 'Re-budget',
  },
  assigned: {
    title: `Put everything assigned in ${formatMonth(month)} back in Ready to Assign?`,
    description: null,
    confirmText: 'Reset',
  },
  available: {
    title: `Put everything available in ${formatMonth(month)} back in Ready to Assign?`,
    description:
      'Every category is left with nothing available. Money not yet spent goes back to Ready to Assign, and any overspending is taken out of it.',
    confirmText: 'Reset',
  },
});
