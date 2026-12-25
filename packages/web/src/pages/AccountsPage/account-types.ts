import type { AccountType } from '@budget/core';

export const TYPE_LABELS: Record<AccountType, string> = {
  current: 'Current account',
  savings: 'Savings',
  credit: 'Credit card',
  cash: 'Cash',
};
