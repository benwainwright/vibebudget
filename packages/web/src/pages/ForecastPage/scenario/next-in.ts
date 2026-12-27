import { type RecurringTransaction, type Month, paymentsIn } from '@budget/core';

export const nextIn = ({
  schedule,
  months,
  today,
}: {
  schedule: RecurringTransaction;
  months: readonly Month[];
  today: string;
}) =>
  months.flatMap((month) => paymentsIn(schedule, month)).find((payment) => payment.date >= today) ??
  null;
