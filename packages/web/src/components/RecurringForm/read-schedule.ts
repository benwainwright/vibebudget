import { required, recurringSchema } from '@budget/core';
import { firstProblem } from '#src/lib/first-problem.ts';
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
  const { name, frequency, categoryId, query, anchorDate, nextShown, followsOn, direction, isSalary } = fields;
  const amount = readAmount(fields);
  if (amount === undefined) {
    return { problem: 'Enter the amount as a number, like 12.50' };
  }
  const checked = recurringSchema.safeParse({
    name,
    frequency,
    categoryId,
    query: query.trim(),
    amount,
    anchorDate: anchorDate || null,
    nextDate: nextShown && nextShown !== followsOn ? nextShown : null,
    isSalary: direction === 'inflow' && isSalary,
  });
  return checked.success ? { schedule: checked.data } : { problem: required(firstProblem(checked)) };
}
