import type { TargetRule } from '@budget/core';

export const blankTarget: TargetRule = {
  kind: 'monthly',
  mode: 'add',
  amount: 0,
  dueDate: null,
  repeat: true,
  every: 1,
  unit: 'month',
};
