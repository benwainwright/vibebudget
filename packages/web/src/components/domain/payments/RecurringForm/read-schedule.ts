import { recurringSchema } from '@budget/core';
import { ENTER_AMOUNT } from '#src/lib/problem-texts.ts';
import { problemsByField } from '#src/lib/problems-by-field.ts';
import { parseMoneyInput } from '#src/lib/money-input.ts';
import type { useRecurringFields } from './useRecurringFields.ts';

type RecurringFields = ReturnType<typeof useRecurringFields>;

function readAmount({ amountText, direction }: Pick<RecurringFields, 'amountText' | 'direction'>) {
  if (amountText.trim() === '') {
    return null;
  }
  const parsed = parseMoneyInput(amountText);
  if (parsed === null) {
    return undefined;
  }
  return direction === 'outflow' ? -Math.abs(parsed) : Math.abs(parsed);
}

export function readSchedule(fields: RecurringFields) {
  const {
    name,
    frequency,
    categoryId,
    query,
    anchorDate,
    nextShown,
    followsOn,
    direction,
    isSalary,
  } = fields;
  const amount = readAmount(fields);
  const checked = recurringSchema.safeParse({
    name,
    frequency,
    categoryId,
    query: query.trim(),
    amount: amount ?? null,
    anchorDate: anchorDate || null,
    nextDate: nextShown && nextShown !== followsOn ? nextShown : null,
    isSalary: direction === 'inflow' && isSalary,
  });
  const {
    name: unnamed,
    query: unmatched,
    anchorDate: undated,
    nextDate: early,
  } = problemsByField(checked);
  const problems = {
    name: unnamed,
    query: unmatched,
    anchorDate: undated,
    nextDate: early,
    amount: amount === undefined ? ENTER_AMOUNT : undefined,
  };
  return { schedule: checked.data, problems };
}
