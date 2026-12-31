import { getCurrentMonth, formatMonth, type Month } from '@budget/core';

export type Confirming = 'rebudget' | 'assigned' | 'available';

interface Confirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmText: string;
}

export const buildConfirmations = (month: Month): Record<Confirming, Confirmation> => ({
  rebudget: {
    title: `Re-budget from ${formatMonth(getCurrentMonth())}?`,
    description:
      'Puts the money not yet spent back in Ready to Assign, with everything assigned in later months, and covers any overspending from it. Then runs auto budget to share it out again by your targets and scheduled payments, so amounts you typed in yourself aren’t kept.',
    confirmText: 'Re-budget',
  },
  assigned: {
    title: `Reset assigned in ${formatMonth(month)}?`,
    description: 'Everything assigned this month goes back to Ready to Assign.',
    confirmText: 'Reset',
  },
  available: {
    title: `Reset available in ${formatMonth(month)}?`,
    description:
      'Every category is left with nothing available. Money not yet spent goes back to Ready to Assign, and any overspending is taken out of it.',
    confirmText: 'Reset',
  },
});
