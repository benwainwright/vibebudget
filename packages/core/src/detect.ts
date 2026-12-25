import { addPeriod, toleranceDays, type NamedFrequency, type RecurringTransaction } from './matching.ts';
import { addToTotal, groupBy } from './collections.ts';
import type { Minor } from './money.ts';
import { matchesQueryText, NO_NAMES, similarPayments, type QueryNames } from './query/index.ts';
import { addDays, daysBetween, type IsoDate } from './month.ts';
import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Transaction } from './types.ts';
import { PENCE_PER_POUND } from './units.ts';

type Repeating = Exclude<NamedFrequency, 'once'>;

/** A run of transactions that looks like a schedule nobody has set up yet. */
export interface ScheduleSuggestion {
  /** Stays the same while the pattern does, so it can be dismissed. */
  key: string;
  name: string;
  frequency: Repeating;
  /** Signed like a transaction: the latest amount when it barely changes, otherwise the middle one. */
  amount: Minor;
  /** Whether the amount barely changes. */
  fixedAmount: boolean;
  /** Recognises the payments: the payee, roughly, and amounts a little either side of theirs. */
  query: string;
  /** The category most of them have, if any. */
  categoryId: string | null;
  /** How many payments fit the pattern. */
  count: number;
  firstDate: IsoDate;
  lastDate: IsoDate;
  /** When the next one should come. */
  nextDate: IsoDate;
  /** The most recent payments, newest first. */
  examples: Pick<Transaction, 'id' | 'date' | 'amount' | 'payee'>[];
}

/** The usual gap between payments, and how far one can stray and still fit. */
const GAPS: Record<Repeating, { min: number; max: number }> = {
  weekly: { min: 5, max: 9 },
  fortnightly: { min: 11, max: 17 },
  monthly: { min: 25, max: 36 },
  quarterly: { min: 80, max: 102 },
  yearly: { min: 350, max: 380 },
};
/** Payments it takes to call something a pattern. */
const MIN_PAYMENTS = 3;
/** Only the most recent payments decide the pattern, as a series can change. */
const RECENT_PAYMENTS = 8;
/** The share of gaps that must fit. One late or missed payment is allowed for. */
const FIT = 0.75;
/** Amounts within this share of each other count as the same. */
const SAME_AMOUNT = 0.05;
/** Amounts further apart than this are told apart as different series from one payee. */
const OTHER_SERIES = 0.15;
const EXAMPLES = 5;

/** A payee without its card numbers, references, case or punctuation. */
export function payeeKey(payee: string): string {
  return payee
    .toLowerCase()
    .replace(/[^a-z]+/g, ' ')
    .trim();
}

const HALF = 2;
/** The middle value, or the lower of the two in the middle. */
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.ceil(values.length / HALF) - 1] as number;

/** The frequency the gaps between `dates` (oldest first) fit, if they fit one well enough. The ranges don't overlap. */
function frequencyOf(dates: readonly IsoDate[]): Repeating | null {
  const gaps = dates.slice(1).map((date, index) => daysBetween(dates[index] as IsoDate, date));
  const fitting = (Object.keys(GAPS) as Repeating[]).find((frequency) => {
    const { min, max } = GAPS[frequency];
    const fits = gaps.filter((gap) => gap >= min && gap <= max).length;
    return fits >= MIN_PAYMENTS - 1 && fits / gaps.length >= FIT;
  });
  return fitting ?? null;
}

/** Splits payments to one payee into runs of similar amounts, smallest first. */
function byAmount(transactions: readonly Transaction[]): Transaction[][] {
  const sorted = [...transactions].sort((a, b) => Math.abs(a.amount) - Math.abs(b.amount));
  const runs: Transaction[][] = [];
  for (const transaction of sorted) {
    const run = runs.at(-1);
    const size = Math.abs(transaction.amount);
    if (run && size <= Math.abs((run[0] as Transaction).amount) * (1 + OTHER_SERIES)) run.push(transaction);
    else runs.push([transaction]);
  }
  return runs;
}

/** The category most of the payments have, if any has one. */
function mostCommonCategory(payments: readonly Transaction[]): string | null {
  const counts = new Map<string, number>();
  for (const { categoryId } of payments) if (categoryId && categoryId !== SPLIT_CATEGORY_ID) addToTotal(counts, categoryId, 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

/** What the payments usually come to, and whether that barely changes. */
function usualAmount(payments: readonly Transaction[]): { usual: Minor; amount: Minor; fixedAmount: boolean } {
  const last = payments.at(-1) as Transaction;
  const sizes = payments.map((payment) => Math.abs(payment.amount));
  const fixedAmount = Math.max(...sizes) <= Math.min(...sizes) * (1 + SAME_AMOUNT);
  const usual = median(sizes);
  return { usual, amount: Math.sign(last.amount) * (fixedAmount ? Math.abs(last.amount) : usual), fixedAmount };
}

function suggest(payee: string, payments: readonly Transaction[], today: IsoDate): ScheduleSuggestion | null {
  const recent = [...payments].sort((a, b) => a.date.localeCompare(b.date)).slice(-RECENT_PAYMENTS);
  if (recent.length < MIN_PAYMENTS) return null;
  const frequency = frequencyOf(recent.map((payment) => payment.date));
  if (frequency === null) return null;
  const last = recent.at(-1) as Transaction;
  const nextDate = addPeriod(last.date, frequency);
  // One that has stopped needs no schedule.
  if (today > addDays(nextDate, toleranceDays(frequency))) return null;
  const { usual, amount, fixedAmount } = usualAmount(recent);
  const amountKey = fixedAmount ? String(Math.round(usual / PENCE_PER_POUND)) : 'varies';
  const amounts = recent.map((payment) => payment.amount);
  return {
    key: [amount < 0 ? 'out' : 'in', payee, frequency, amountKey].join(':'),
    name: last.payee,
    frequency,
    amount,
    fixedAmount,
    query: similarPayments(last.payee, amounts),
    categoryId: mostCommonCategory(recent),
    count: recent.length,
    firstDate: (recent[0] as Transaction).date,
    lastDate: last.date,
    nextDate,
    examples: recent.slice(-EXAMPLES).reverse().map(exampleOf),
  };
}

const exampleOf = ({ id, date, amount, payee }: Transaction): ScheduleSuggestion['examples'][number] => ({ id, date, amount, payee });

/** Whether a transaction could be one of a schedule's nobody has set up: not a transfer, split or part of one already. */
const couldRepeat = ({ amount, date, categoryId, recurringId, transferAccountId }: Transaction, today: IsoDate): boolean =>
  amount !== 0 &&
  date <= today &&
  recurringId === null &&
  transferAccountId === null &&
  categoryId !== TRANSFER_CATEGORY_ID &&
  categoryId !== SPLIT_CATEGORY_ID;

/** Suggests schedules for payments to one payee: by runs of similar amounts or, failing that, as a whole. */
function suggestForPayee(payee: string, payments: readonly Transaction[], today: IsoDate): ScheduleSuggestion[] {
  const suggestFrom = (runs: readonly Transaction[][]) =>
    runs.map((run) => suggest(payee, run, today)).filter((suggestion) => suggestion !== null);
  const fromRuns = suggestFrom(byAmount(payments));
  return fromRuns.length > 0 ? fromRuns : suggestFrom([[...payments]]);
}

/**
 * Finds payments that repeat on a regular gap, to the same payee for about
 * the same amount, and aren't part of a schedule yet. A payee with payments
 * of quite different sizes, such as two subscriptions, is looked at one size
 * at a time, then as a whole, for a bill whose amount changes. Transfers,
 * split payments and ones that have stopped are left out, and so is anything
 * a schedule already recognises.
 */
export function findSchedules(
  transactions: readonly Transaction[],
  schedules: readonly RecurringTransaction[],
  today: IsoDate,
  dismissed: readonly string[] = [],
  names: QueryNames = NO_NAMES,
): ScheduleSuggestion[] {
  const candidates = transactions.filter((transaction) => couldRepeat(transaction, today) && payeeKey(transaction.payee) !== '');
  const byPayee = groupBy(candidates, ({ amount, payee }) => `${amount < 0 ? '-' : '+'}${payeeKey(payee)}`);
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  // A schedule that would already recognise the latest one, such as one that only matches from a later date, covers it.
  const isCovered = ({ examples }: ScheduleSuggestion) => {
    const latest = byId.get((examples[0] as { id: string }).id) as Transaction;
    return schedules.some((schedule) => matchesQueryText(schedule.query, latest, names));
  };
  return [...byPayee]
    .flatMap(([key, payments]) => suggestForPayee(key.slice(1), payments, today))
    .filter((suggestion) => !dismissed.includes(suggestion.key) && !isCovered(suggestion))
    .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.count - a.count || a.name.localeCompare(b.name));
}
