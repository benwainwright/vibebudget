import { type RecurringTransaction, type Month, listPaymentsIn } from '@budget/core';

export const findNextIn = ({ schedule, months, today }: { schedule: RecurringTransaction; months: readonly Month[]; today: string }) =>
  months.flatMap((month) => listPaymentsIn(schedule, month)).find((payment) => payment.date >= today) ?? null;
