import type { ReportActivity } from '@budget/core';

export const sum = (items: readonly ReportActivity[]) =>
  items.reduce((total, item) => total + item.amount, 0);
