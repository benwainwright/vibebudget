import { twoDigits, type Minor, type Month, type TargetRule } from '@budget/core';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { firstWeekday } from '#src/components/TargetEditor/target-dates.ts';
import type { useTargetFields } from './useTargetFields.ts';

type TargetFields = ReturnType<typeof useTargetFields>;

interface TargetOfInput {
  fields: TargetFields;
  month: Month;
  amount: Minor;
}

function targetOf({ fields, month, amount }: TargetOfInput): TargetRule {
  const { kind, mode, day, dayOfMonth, date, repeat, every, unit } = fields;
  const base = { mode, amount, repeat: true, every: 1 };
  switch (kind) {
    case 'weekly': {
      return { ...base, kind, dueDate: firstWeekday(month, day), unit: 'week' };
    }
    case 'monthly': {
      return { ...base, kind, dueDate: `2000-01-${twoDigits(dayOfMonth)}`, unit: 'month' };
    }
    case 'yearly': {
      return { ...base, kind, dueDate: date, unit: 'year' };
    }
    case 'custom': {
      return { ...base, kind, dueDate: date, repeat, every, unit };
    }
  }
}

export function readTarget(fields: TargetFields, month: Month): { target: TargetRule } | { problem: string } {
  const amount = parseMoneyInput(fields.text);
  if (amount === null || amount === 0) {
    return { problem: 'Enter an amount, such as 46 or 12.50' };
  }
  const isDateNeeded = fields.kind === 'yearly' || fields.kind === 'custom';
  return isDateNeeded && !fields.date
    ? { problem: 'Choose when it’s due' }
    : { target: targetOf({ fields, month, amount: Math.abs(amount) }) };
}
