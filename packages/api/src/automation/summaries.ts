import {
  expectedPayment,
  nextDue,
  nextPayment,
  type IsoDate,
  type RecurringSummary,
  type RecurringTransaction,
} from '@budget/core';
import type { RecurringMatch } from '#src/repository/schedules.ts';

const latestOf = (matches: readonly RecurringMatch[]): RecurringMatch | undefined =>
  matches.toSorted((first, second) => second.date.localeCompare(first.date))[0];

interface SummaryOfInput {
  schedule: RecurringTransaction;
  matches: readonly RecurringMatch[];
  today: IsoDate;
}

export function summaryOf({ schedule, matches, today }: SummaryOfInput): RecurringSummary {
  const own = matches.filter((match) => match.recurringId === schedule.id);
  const seen = own.flatMap((match) => (match.transaction ? [match.transaction] : []));
  const byHand = latestOf(own.filter((match) => match.byHand));
  const lastSettled = latestOf(own)?.date ?? null;
  const next = nextPayment(schedule, lastSettled);
  return {
    ...schedule,
    matched: seen.length,
    lastDate: seen[0]?.date ?? null,
    lastAmount: seen[0]?.amount ?? null,
    nextDue: nextDue(schedule, lastSettled),
    next: next && expectedPayment({ schedule, payment: next, today }),
    settledByHand: byHand ? { date: byHand.date, dismissed: byHand.dismissed } : null,
  };
}
