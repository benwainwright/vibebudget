import { CHOOSE_DATE, ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import { padToTwoDigits, type Minor, type Month, type TargetRule } from '@budget/core';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import { getFirstWeekday } from '#src/components/domain/targets/TargetEditor/target-dates.ts';
import type { useTargetFields } from './useTargetFields.ts';

type TargetFields = ReturnType<typeof useTargetFields>;

interface TargetOfInput {
  fields: TargetFields;
  month: Month;
  amount: Minor;
}

function buildTargetOf({ fields, month, amount }: TargetOfInput): TargetRule {
  const { kind, mode, day, dayOfMonth, date, repeat, every, unit } = fields;
  const base = { mode, amount, repeat: true, every: 1 };
  switch (kind) {
    case 'weekly': {
      return { ...base, kind, dueDate: getFirstWeekday(month, day), unit: 'week' };
    }
    case 'monthly': {
      return { ...base, kind, dueDate: `2000-01-${padToTwoDigits(dayOfMonth)}`, unit: 'month' };
    }
    case 'yearly': {
      return { ...base, kind, dueDate: date, unit: 'year' };
    }
    case 'custom': {
      return { ...base, kind, dueDate: date, repeat, every, unit };
    }
  }
}

export function readTarget(fields: TargetFields, month: Month) {
  const amount = Math.abs(parseMoneyInput(fields.text) ?? 0);
  const isDateNeeded = fields.kind === 'yearly' || fields.kind === 'custom';
  return {
    target: buildTargetOf({ fields, month, amount }),
    problems: { amount: amount === 0 ? ENTER_AMOUNT : undefined, date: isDateNeeded && !fields.date ? CHOOSE_DATE : undefined },
  };
}
