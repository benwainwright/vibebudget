import { getValue, requirePresent } from './lookup.ts';
import {
  computeToleranceDays,
  findRepeat,
  isPaid,
  LATE_DAYS,
  type Frequency,
  type Matchable,
  type RecurringTransaction,
} from './matching.ts';
import { parseMoney, toDecimalString, type Minor } from './money.ts';
import { addDays, type IsoDate } from './month.ts';
import { listUnpaidPayments } from './payments.ts';
import { isQueryTextMatch, NO_NAMES, type QueryNames } from './query/match.ts';
import type { RepeatUnit } from './repeats.ts';
import { MONTHS_PER_YEAR } from './units.ts';

export interface PriceRise {
  was: Minor;
  now: Minor;
  since: IsoDate;
  yearly: Minor;
}

const TIMES_A_YEAR: Record<RepeatUnit, number> = { days: 365, weeks: 52, months: MONTHS_PER_YEAR, years: 1 };

export function computeYearlyAmount({ amount, frequency }: { amount: Minor; frequency: Frequency }): Minor {
  if (frequency === 'once') {
    return 0;
  }
  const { count, unit } = findRepeat(frequency);
  return Math.round((amount * getValue(TIMES_A_YEAR, unit)) / count);
}

const STEADY_PAYMENTS = 3;

interface SeenPayment {
  date: IsoDate;
  amount: Minor;
}

function findFirstAtNewPrice(newestFirst: readonly SeenPayment[], was: Minor): SeenPayment | null {
  const older = newestFirst.findIndex((payment) => payment.amount !== newestFirst[0]?.amount);
  if (older === -1) {
    return null;
  }
  const wasSteady = newestFirst.slice(older, older + STEADY_PAYMENTS).every((payment) => payment.amount === was);
  return wasSteady ? requirePresent(newestFirst[older - 1]) : null;
}

const buildRise = ({ was, frequency }: { was: Minor; frequency: Frequency }, { amount: now, date: since }: SeenPayment): PriceRise => ({
  was,
  now,
  since,
  yearly: computeYearlyAmount({ amount: was - now, frequency }),
});

export function findPriceRise(
  { amount: was, frequency, changes = [] }: Pick<RecurringTransaction, 'amount' | 'frequency' | 'changes'>,
  newestFirst: readonly SeenPayment[],
): PriceRise | null {
  if (frequency === 'once' || was === null || was >= 0) {
    return null;
  }
  const first = findFirstAtNewPrice(newestFirst, was);
  if (first === null || first.amount >= was || changes.some((change) => change.amount === first.amount)) {
    return null;
  }
  return buildRise({ was, frequency }, first);
}

export const buildPriceKey = (scheduleId: string, now: Minor): string => `price:${scheduleId}:${String(now)}`;

const AMOUNTS_BETWEEN = /amount >= ([\d.]+) and amount <= ([\d.]+)/;

const LEEWAY = 0.1;

export function coverAmount(query: string, amount: Minor): string {
  const [clause, least, most] = AMOUNTS_BETWEEN.exec(query) ?? [];
  if (clause === undefined) {
    return query;
  }
  const size = Math.abs(amount);
  const from = Math.min(parseMoney(requirePresent(least)), Math.floor(size * (1 - LEEWAY)));
  const to = Math.max(parseMoney(requirePresent(most)), Math.ceil(size * (1 + LEEWAY)));
  return query.replace(clause, () => `amount >= ${toDecimalString(from)} and amount <= ${toDecimalString(to)}`);
}

const MOST_IT_RISES = 1.5;

interface UnrecognisedRiseInput {
  schedule: RecurringTransaction;
  paid: readonly IsoDate[];
  unlinked: readonly Matchable[];
  today: IsoDate;
  names?: QueryNames;
}

export function findUnrecognisedRise({ schedule, paid, unlinked, today, names = NO_NAMES }: UnrecognisedRiseInput): PriceRise | null {
  const { amount: was, frequency, query } = schedule;
  if (was === null || was >= 0 || paid.length === 0 || !AMOUNTS_BETWEEN.test(query)) {
    return null;
  }
  const tolerance = computeToleranceDays(frequency);
  const unpaid = listUnpaidPayments({
    schedule,
    paid,
    from: addDays(today, -LATE_DAYS),
    to: addDays(today, tolerance),
  });
  const dearer = unlinked.find(
    (payment) =>
      payment.amount < was &&
      payment.amount >= was * MOST_IT_RISES &&
      unpaid.some(({ date }) => isPaid({ schedule, due: date, paid: [payment.date] })) &&
      isQueryTextMatch({ text: coverAmount(query, payment.amount), item: payment, names }),
  );
  return dearer ? buildRise({ was, frequency }, dearer) : null;
}
