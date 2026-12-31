import { computeFirstDifference } from '#src/collections.ts';
import { hasText } from '#src/text.ts';
import { requirePresent, getValue, listKeys } from './lookup.ts';
import { addPeriod, computeToleranceDays, type NamedFrequency, type RecurringTransaction } from './matching.ts';
import { addToTotal, groupBy } from './collections.ts';
import type { Minor } from './money.ts';
import { isQueryTextMatch, NO_NAMES, type QueryNames } from './query/match.ts';
import { getSimilarPayments } from './query/build.ts';
import { addDays, computeDaysBetween, type IsoDate } from './month.ts';
import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Transaction } from './types.ts';
import { PENCE_PER_POUND } from './units.ts';

type Repeating = Exclude<NamedFrequency, 'once'>;

export interface ScheduleSuggestion {
  key: string;
  name: string;
  frequency: Repeating;
  amount: Minor;
  fixedAmount: boolean;
  query: string;
  categoryId: string | null;
  count: number;
  firstDate: IsoDate;
  lastDate: IsoDate;
  nextDate: IsoDate;
  examples: Pick<Transaction, 'id' | 'date' | 'amount' | 'payee'>[];
}

const GAPS: Record<Repeating, { min: number; max: number }> = {
  weekly: { min: 5, max: 9 },
  fortnightly: { min: 11, max: 17 },
  monthly: { min: 25, max: 36 },
  quarterly: { min: 80, max: 102 },
  yearly: { min: 350, max: 380 },
};

const MIN_PAYMENTS = 3;

const RECENT_PAYMENTS = 8;

const FIT = 0.75;

const SAME_AMOUNT = 0.05;

const OTHER_SERIES = 0.15;
const EXAMPLES = 5;

export function normalisePayee(payee: string): string {
  return payee
    .toLowerCase()
    .replaceAll(/[^a-z]+/g, ' ')
    .trim();
}

const HALF = 2;

const findMedian = (values: readonly number[]) =>
  requirePresent(values.toSorted((first, second) => first - second)[Math.ceil(values.length / HALF) - 1]);

function findFrequencyOf(dates: readonly IsoDate[]): Repeating | null {
  const gaps = dates.slice(1).map((date, index) => computeDaysBetween(requirePresent(dates.at(index)), date));
  const fitting = listKeys(GAPS).find((frequency) => {
    const { min, max } = getValue(GAPS, frequency);
    const fits = gaps.filter((gap) => gap >= min && gap <= max).length;
    return fits >= MIN_PAYMENTS - 1 && fits / gaps.length >= FIT;
  });
  return fitting ?? null;
}

function groupByAmount(transactions: readonly Transaction[]): Transaction[][] {
  const sorted = transactions.toSorted((first, second) => Math.abs(first.amount) - Math.abs(second.amount));
  const runs: Transaction[][] = [];
  for (const transaction of sorted) {
    const run = runs.at(-1);
    const size = Math.abs(transaction.amount);
    if (run && size <= Math.abs(requirePresent(run[0]).amount) * (1 + OTHER_SERIES)) {
      run.push(transaction);
    } else {
      runs.push([transaction]);
    }
  }
  return runs;
}

function findMostCommonCategory(payments: readonly Transaction[]): string | null {
  const counts = new Map<string, number>();
  for (const { categoryId } of payments) {
    if (categoryId !== SPLIT_CATEGORY_ID && hasText(categoryId)) {
      addToTotal({ totals: counts, key: categoryId, amount: 1 });
    }
  }
  return [...counts].toSorted((first, second) => second[1] - first[1])[0]?.[0] ?? null;
}

function findUsualAmount(payments: readonly Transaction[]): { usual: Minor; amount: Minor; fixedAmount: boolean } {
  const last = requirePresent(payments.at(-1));
  const sizes = payments.map((payment) => Math.abs(payment.amount));
  const isFixedAmount = Math.max(...sizes) <= Math.min(...sizes) * (1 + SAME_AMOUNT);
  const usual = findMedian(sizes);
  return { usual, amount: Math.sign(last.amount) * (isFixedAmount ? Math.abs(last.amount) : usual), fixedAmount: isFixedAmount };
}

interface SuggestInput {
  payee: string;
  payments: readonly Transaction[];
  today: IsoDate;
}

function suggest({ payee, payments, today }: SuggestInput): ScheduleSuggestion | null {
  const recent = payments.toSorted((first, second) => first.date.localeCompare(second.date)).slice(-RECENT_PAYMENTS);
  if (recent.length < MIN_PAYMENTS) {
    return null;
  }
  const frequency = findFrequencyOf(recent.map((payment) => payment.date));
  if (frequency === null) {
    return null;
  }
  const last = requirePresent(recent.at(-1));
  const nextDate = addPeriod(last.date, frequency);

  if (today > addDays(nextDate, computeToleranceDays(frequency))) {
    return null;
  }
  const { usual, amount, fixedAmount } = findUsualAmount(recent);
  const amountKey = fixedAmount ? String(Math.round(usual / PENCE_PER_POUND)) : 'varies';
  return {
    key: [amount < 0 ? 'out' : 'in', payee, frequency, amountKey].join(':'),
    name: last.payee,
    frequency,
    amount,
    fixedAmount,
    query: getSimilarPayments(
      last.payee,
      recent.map((payment) => payment.amount),
    ),
    nextDate,
    ...buildEvidence(recent),
  };
}

const toExample = ({ id, date, amount, payee }: Transaction): ScheduleSuggestion['examples'][number] => ({ id, date, amount, payee });

const listExamples = (recent: readonly Transaction[]) =>
  recent
    .slice(-EXAMPLES)
    .toReversed()
    .map((item) => toExample(item));

const buildEvidence = (recent: readonly Transaction[]) => ({
  categoryId: findMostCommonCategory(recent),
  count: recent.length,
  firstDate: requirePresent(recent[0]).date,
  lastDate: requirePresent(recent.at(-1)).date,
  examples: listExamples(recent),
});

const canRepeat = ({ amount, date, categoryId, recurringId, transferAccountId }: Transaction, today: IsoDate): boolean =>
  amount !== 0 &&
  date <= today &&
  recurringId === null &&
  transferAccountId === null &&
  categoryId !== TRANSFER_CATEGORY_ID &&
  categoryId !== SPLIT_CATEGORY_ID;

interface SuggestForPayeeInput {
  payee: string;
  payments: readonly Transaction[];
  today: IsoDate;
}

function suggestForPayee({ payee, payments, today }: SuggestForPayeeInput): ScheduleSuggestion[] {
  const suggestFrom = (runs: readonly Transaction[][]) =>
    runs.map((run) => suggest({ payee, payments: run, today })).filter((suggestion) => suggestion !== null);
  const fromRuns = suggestFrom(groupByAmount(payments));
  return fromRuns.length > 0 ? fromRuns : suggestFrom([[...payments]]);
}

interface FindSchedulesInput {
  transactions: readonly Transaction[];
  schedules: readonly RecurringTransaction[];
  today: IsoDate;
  dismissed?: readonly string[];
  names?: QueryNames;
}

export function findSchedules({
  transactions,
  schedules,
  today,
  dismissed = [],
  names = NO_NAMES,
}: FindSchedulesInput): ScheduleSuggestion[] {
  const candidates = transactions.filter((transaction) => canRepeat(transaction, today) && normalisePayee(transaction.payee) !== '');
  const byPayee = groupBy(candidates, ({ amount, payee }) => `${amount < 0 ? '-' : '+'}${normalisePayee(payee)}`);
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));

  const isCovered = ({ examples }: ScheduleSuggestion) => {
    const latest = requirePresent(byId.get(requirePresent(examples[0]).id));
    return schedules.some((schedule) => isQueryTextMatch({ text: schedule.query, item: latest, names }));
  };
  return [...byPayee]
    .flatMap(([key, payments]) => suggestForPayee({ payee: key.slice(1), payments, today }))
    .filter((suggestion) => !dismissed.includes(suggestion.key) && !isCovered(suggestion))
    .toSorted((first, second) =>
      computeFirstDifference(
        second.lastDate.localeCompare(first.lastDate),
        second.count - first.count,
        first.name.localeCompare(second.name),
      ),
    );
}
