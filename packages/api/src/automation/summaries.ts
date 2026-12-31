import {
  buildExpectedPayment,
  findNextDue,
  findNextPayment,
  type IsoDate,
  type PriceRise,
  type RecurringSummary,
  type RecurringTransaction,
} from '@budget/core';
import type { RecurringMatch } from '#src/repository/schedules.ts';

const findLatest = (matches: readonly RecurringMatch[]): RecurringMatch | undefined =>
  matches.toSorted((first, second) => second.date.localeCompare(first.date))[0];

interface SummaryOfInput {
  schedule: RecurringTransaction;
  matches: readonly RecurringMatch[];
  priceRise: PriceRise | null;
  today: IsoDate;
}

export function buildSummary({ schedule, matches, priceRise, today }: SummaryOfInput): RecurringSummary {
  const own = matches.filter((match) => match.recurringId === schedule.id);
  const seen = own.flatMap((match) => (match.transaction ? [match.transaction] : []));
  const byHand = findLatest(own.filter((match) => match.byHand));
  const lastSettled = findLatest(own)?.date ?? null;
  const next = findNextPayment(schedule, lastSettled);
  return {
    ...schedule,
    matched: seen.length,
    lastDate: seen[0]?.date ?? null,
    lastAmount: seen[0]?.amount ?? null,
    nextDue: findNextDue(schedule, lastSettled),
    next: next && buildExpectedPayment({ schedule, payment: next, today }),
    settledByHand: byHand ? { date: byHand.date, dismissed: byHand.dismissed } : null,
    priceRise,
  };
}
