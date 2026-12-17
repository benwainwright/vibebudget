import { addDays, addPeriod, conditionsToQuery, TOLERANCE_DAYS, type RecurringTransaction, type RepeatingFrequency } from './matching.ts';
import type { Minor } from './money.ts';
import { matchesQueryText, NO_NAMES, type QueryNames } from './query.ts';
import type { IsoDate } from './month.ts';
import { SPLIT_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Transaction } from './types.ts';

/** A run of transactions that looks like a schedule nobody has set up yet. */
export interface ScheduleSuggestion {
  /** Stays the same while the pattern does, so it can be dismissed. */
  key: string;
  name: string;
  frequency: RepeatingFrequency;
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
const GAPS: Record<RepeatingFrequency, { min: number; max: number }> = {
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

const daysBetween = (from: IsoDate, to: IsoDate) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)] as number;

/** The frequency the gaps between `dates` (oldest first) fit, if they fit one well enough. The ranges don't overlap. */
function frequencyOf(dates: readonly IsoDate[]): RepeatingFrequency | null {
  const gaps = dates.slice(1).map((date, index) => daysBetween(dates[index] as IsoDate, date));
  const fitting = (Object.keys(GAPS) as RepeatingFrequency[]).find((frequency) => {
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

function suggest(payee: string, payments: readonly Transaction[], today: IsoDate): ScheduleSuggestion | null {
  const recent = [...payments].sort((a, b) => a.date.localeCompare(b.date)).slice(-RECENT_PAYMENTS);
  if (recent.length < MIN_PAYMENTS) return null;
  const frequency = frequencyOf(recent.map((transaction) => transaction.date));
  if (frequency === null) return null;
  const last = recent.at(-1) as Transaction;
  const nextDate = addPeriod(last.date, frequency);
  // One that has stopped needs no schedule.
  if (today > addDays(nextDate, TOLERANCE_DAYS[frequency])) return null;

  const sizes = recent.map((transaction) => Math.abs(transaction.amount));
  const [smallest, largest] = [Math.min(...sizes), Math.max(...sizes)];
  const fixedAmount = largest <= smallest * (1 + SAME_AMOUNT);
  const sign = last.amount < 0 ? -1 : 1;
  const categories = new Map<string, number>();
  for (const { categoryId } of recent) {
    if (categoryId && categoryId !== SPLIT_CATEGORY_ID) categories.set(categoryId, (categories.get(categoryId) ?? 0) + 1);
  }
  const categoryId = [...categories].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return {
    key: [sign < 0 ? 'out' : 'in', payee, frequency, fixedAmount ? Math.round(median(sizes) / 100) : 'varies'].join(':'),
    name: last.payee,
    frequency,
    amount: sign * (fixedAmount ? Math.abs(last.amount) : median(sizes)),
    fixedAmount,
    query: conditionsToQuery([
      { type: 'text', field: 'payee', operator: 'fuzzy', value: last.payee.trim() },
      { type: 'amount', direction: sign < 0 ? 'outflow' : 'inflow', min: Math.floor(smallest * 0.9), max: Math.ceil(largest * 1.1) },
    ]),
    categoryId,
    count: recent.length,
    firstDate: (recent[0] as Transaction).date,
    lastDate: last.date,
    nextDate,
    examples: recent
      .slice(-EXAMPLES)
      .reverse()
      .map(({ id, date, amount, payee: name }) => ({ id, date, amount, payee: name })),
  };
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
  const groups = new Map<string, Transaction[]>();
  for (const transaction of transactions) {
    if (transaction.amount === 0 || transaction.recurringId !== null || transaction.date > today) continue;
    if (transaction.transferAccountId !== null || transaction.categoryId === TRANSFER_CATEGORY_ID) continue;
    if (transaction.categoryId === SPLIT_CATEGORY_ID) continue;
    const payee = payeeKey(transaction.payee);
    if (payee === '') continue;
    const key = `${transaction.amount < 0 ? '-' : '+'}${payee}`;
    groups.set(key, [...(groups.get(key) ?? []), transaction]);
  }

  const found: ScheduleSuggestion[] = [];
  for (const [key, payments] of groups) {
    const payee = key.slice(1);
    const runs = byAmount(payments);
    const fromRuns = runs.map((run) => suggest(payee, run, today)).filter((suggestion) => suggestion !== null);
    found.push(...(fromRuns.length > 0 ? fromRuns : [suggest(payee, payments, today)].filter((suggestion) => suggestion !== null)));
  }
  const ignored = new Set(dismissed);
  const byId = new Map(transactions.map((transaction) => [transaction.id, transaction]));
  return (
    found
      .filter((suggestion) => !ignored.has(suggestion.key))
      // A schedule that would already recognise the latest one, such as one that only matches from a later date, covers it.
      .filter((suggestion) => {
        const latest = byId.get((suggestion.examples[0] as { id: string }).id) as Transaction;
        return !schedules.some((schedule) => matchesQueryText(schedule.query, latest, names));
      })
      .sort((a, b) => b.lastDate.localeCompare(a.lastDate) || b.count - a.count || a.name.localeCompare(b.name))
  );
}
