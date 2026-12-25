import { expectedPayment, nextDue, nextPayment, type IsoDate, type RecurringSummary, type RecurringTransaction } from '@budget/core';
import type { RecurringMatch } from '../repository/index.ts';

const latestOf = (matches: readonly RecurringMatch[]): RecurringMatch | undefined =>
  [...matches].sort((a, b) => b.date.localeCompare(a.date))[0];

/** A schedule with what has matched it so far and when the next is due. */
export function summaryOf(schedule: RecurringTransaction, matches: readonly RecurringMatch[], today: IsoDate): RecurringSummary {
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
    next: next && expectedPayment(schedule, next, today),
    settledByHand: byHand ? { date: byHand.date, dismissed: byHand.dismissed } : null,
  };
}
