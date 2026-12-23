import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { dateBounds, matchesQueryText, NO_NAMES, type QueryNames } from './query/index.ts';
import type { ExpectedPayment } from './types.ts';

/** The parts of a transaction that conditions look at. */
export interface Matchable {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
}

/** A cascading categorisation rule. Rules are tried in order and the first match wins. */
export interface Rule {
  id: string;
  name: string;
  sortOrder: number;
  enabled: boolean;
  /** The query a transaction must match; see query.ts. */
  query: string;
  /** The category it sets; null for a rule that sets none. */
  categoryId: string | null;
  /** With the transfer category: the account the money goes to or comes from. */
  transferAccountId: string | null;
  /** What it renames the payee to; null for a rule that doesn't rename. */
  payee: string | null;
  /** The memo it sets, blank to clear it; null for a rule that leaves the memo alone. */
  memo: string | null;
}

export const FREQUENCIES = ['once', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'] as const;
export type NamedFrequency = (typeof FREQUENCIES)[number];
export const REPEAT_UNITS = ['days', 'weeks', 'months', 'years'] as const;
export type RepeatUnit = (typeof REPEAT_UNITS)[number];
/** Every so many days, weeks, months or years, such as "every 4 weeks" (and "every 1 weeks"). */
export type CustomFrequency = `every ${number} ${RepeatUnit}`;
export type Frequency = NamedFrequency | CustomFrequency;
export type RepeatingFrequency = Exclude<Frequency, 'once'>;
/** The most days, weeks, months or years there can be between payments. */
export const MAX_REPEAT = 365;

/** How many of which unit there are between payments. */
export interface Repeat {
  count: number;
  unit: RepeatUnit;
}

const NAMED_REPEATS: Record<Exclude<NamedFrequency, 'once'>, Repeat> = {
  weekly: { count: 1, unit: 'weeks' },
  fortnightly: { count: 2, unit: 'weeks' },
  monthly: { count: 1, unit: 'months' },
  quarterly: { count: 3, unit: 'months' },
  yearly: { count: 1, unit: 'years' },
};

export const isCustom = (frequency: Frequency): frequency is CustomFrequency => frequency.startsWith('every ');

export function repeatOf(frequency: RepeatingFrequency): Repeat {
  if (!isCustom(frequency)) return NAMED_REPEATS[frequency];
  const [, count, unit] = frequency.split(' ') as [string, string, RepeatUnit];
  return { count: Number(count), unit };
}

/**
 * A scheduled transaction: a one-off or repeating bill, subscription or wage,
 * with the conditions that recognise it when it arrives.
 */
export interface RecurringTransaction {
  id: string;
  name: string;
  frequency: Frequency;
  /** Given to matching transactions that have no category yet. */
  categoryId: string | null;
  /** The query a transaction must match; see query.ts. */
  query: string;
  sortOrder: number;
  /** The expected amount, signed like a transaction: negative for a payment. */
  amount: Minor | null;
  /** The one-off date, or the date of one payment in the series that the rest follow from. */
  anchorDate: IsoDate | null;
  /**
   * When the payment after `anchorDate` is due, if not one period on, such as
   * when that payment was late. The rest of the series follows on from this.
   */
  nextDate: IsoDate | null;
  /** Your pay. Pay days divide time into the periods auto budget works through. */
  isSalary: boolean;
  /** Payments you changed, each just the once; the rest stay as scheduled. */
  changes?: PaymentChange[];
}

/** One part of a payment you plan to split. */
export interface PaymentPart {
  categoryId: string;
  amount: Minor;
}

/** One payment of a schedule as it's now expected: on another date, for another amount, or split. */
export interface PaymentChange {
  /** The date the schedule gives it, which says which payment it is. */
  due: IsoDate;
  /** When it's now expected. */
  date: IsoDate;
  /** The expected amount, signed like a transaction; null for any amount. */
  amount: Minor | null;
  /** How it's split between categories; empty to give it all to the schedule's. If it comes to another amount, the first part takes the difference. */
  splits: PaymentPart[];
}

export interface RecurringSummary extends RecurringTransaction {
  matched: number;
  lastDate: IsoDate | null;
  lastAmount: Minor | null;
  /** When the next one should arrive, based on the last match or the last you dismissed. */
  nextDue: IsoDate | null;
  /** That payment, to change it; null when none is due, or the schedule has no date to count from. */
  next: ExpectedPayment | null;
  /** The latest payment you settled yourself: matched to a transaction its query missed, or dismissed. */
  settledByHand: { date: IsoDate; dismissed: boolean } | null;
}

/** What working out a schedule's dates needs: its query only for the last date it gives. */
type Scheduled = Pick<RecurringTransaction, 'frequency' | 'anchorDate'> & { nextDate?: IsoDate | null; query?: string };

/** The date `count` periods after `date`. Month ends are clamped, so 31 Jan + 1 month is 28 Feb. */
export function stepDate(date: IsoDate, frequency: RepeatingFrequency, count: number): IsoDate {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  const repeat = repeatOf(frequency);
  const steps = repeat.count * count;
  if (repeat.unit === 'days' || repeat.unit === 'weeks') {
    const days = repeat.unit === 'weeks' ? steps * 7 : steps;
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
  }
  const months = repeat.unit === 'years' ? steps * 12 : steps;
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

const LONGEST: Record<RepeatUnit, number> = { days: 1, weeks: 7, months: 31, years: 366 };

/** The most days there can be between one payment and the next. */
export function longestPeriod(frequency: RepeatingFrequency): number {
  const { count, unit } = repeatOf(frequency);
  return count * LONGEST[unit];
}

/**
 * The dates a schedule falls on from `from` to `to`, inclusive. Each date is
 * counted from the anchor, so a payment on the 31st stays on the 31st (or the
 * month's last day) rather than drifting earlier.
 */
export function occurrences(schedule: Scheduled, from: IsoDate, to: IsoDate): IsoDate[] {
  // A series that stops has its last date in its query.
  const end = dateBounds(schedule.query ?? '').to;
  if (end !== null && end < to) return occurrences({ ...schedule, query: '' }, from, end);
  const anchor = schedule.anchorDate;
  if (anchor === null) return [];
  if (schedule.frequency === 'once') return anchor >= from && anchor <= to ? [anchor] : [];
  const next = schedule.nextDate ?? null;
  if (next !== null && next > anchor) {
    // The first payment stands alone; the series runs on from the next one.
    const first = anchor >= from && anchor <= to ? [anchor] : [];
    return [...first, ...occurrences({ frequency: schedule.frequency, anchorDate: next }, from > next ? from : next, to)];
  }
  const frequency = schedule.frequency;
  // Start a little before `from`, then step forward.
  // At least as long as a real period, so the estimate never starts past `from`.
  const approximate = longestPeriod(frequency);
  const gap = Math.floor((Date.parse(from) - Date.parse(anchor)) / 86_400_000 / approximate) - 1;
  const dates: IsoDate[] = [];
  for (let count = gap; ; count++) {
    const date = stepDate(anchor, frequency, count);
    if (date > to) return dates;
    if (date >= from) dates.push(date);
  }
}

/** The date one period after `date`. Month ends are clamped, so 31 Jan + 1 month is 28 Feb. */
export function addPeriod(date: IsoDate, frequency: RepeatingFrequency): IsoDate {
  return stepDate(date, frequency, 1);
}

/** How far either side of its date a payment can arrive and still count. */
export function toleranceDays(frequency: Frequency): number {
  if (frequency === 'once') return 7;
  const days = longestPeriod(frequency);
  if (days >= 84) return 14;
  if (days >= 28) return 7;
  // Less than half the time between payments, so one can't count as two.
  return Math.min(5, Math.floor((days - 1) / 2));
}

export const addDays = (date: IsoDate, days: number): IsoDate => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** How far back a scheduled payment that never came is still expected. */
export const LATE_DAYS = 31;

/** True when one of `paid` (dates of matching transactions) settles the payment due on `due`. */
export function isPaid(schedule: Pick<RecurringTransaction, 'frequency'>, due: IsoDate, paid: readonly IsoDate[]): boolean {
  const tolerance = toleranceDays(schedule.frequency);
  // Worked out once, not for each date: the forecast asks this hundreds of thousands of times.
  const [from, to] = [addDays(due, -tolerance), addDays(due, tolerance)];
  return paid.some((date) => date >= from && date <= to);
}

/** How far a changed payment's amount can be from what you expected and still be recognised by the amount. */
const AMOUNT_LEEWAY = 0.1;

/**
 * True when a transaction is one of a schedule's: its query matches, or it
 * would but for a change you made to one payment. A query often names the
 * usual amount or dates, so one arriving around a changed payment's date is
 * tried on the date it was due and, if it's about the amount you expect
 * instead, for the usual amount.
 */
export function recognises(
  schedule: Pick<RecurringTransaction, 'query' | 'frequency' | 'amount' | 'changes'>,
  transaction: Matchable,
  names: QueryNames = NO_NAMES,
): boolean {
  if (matchesQueryText(schedule.query, transaction, names)) return true;
  return (schedule.changes ?? []).some((change) => {
    if (!isPaid(schedule, change.date, [transaction.date])) return false;
    const { amount: expected } = change;
    const near = expected !== null && Math.abs(transaction.amount - expected) <= Math.abs(expected) * AMOUNT_LEEWAY;
    const amount = near && schedule.amount !== null ? schedule.amount : transaction.amount;
    return matchesQueryText(schedule.query, { ...transaction, date: change.due, amount }, names);
  });
}

export interface Automation {
  /** The payee as a rule renamed it; null when no rule renames it. */
  payee: string | null;
  /** The memo a rule sets; null when no rule sets one. */
  memo: string | null;
  categoryId: string | null;
  recurringId: string | null;
  /** When a rule makes the transaction a transfer, the other account. */
  transferAccountId: string | null;
}

/**
 * Works out what the rules and recurring transactions say about a transaction.
 * First the first enabled rule that renames a payee and matches renames it.
 * Then, with the new name, the first enabled rule that sets a memo and
 * matches sets it. Then the first recurring transaction that matches
 * claims it and may give it a category; otherwise the first enabled rule
 * that matches and sets a category sets it.
 */
export function automate(
  transaction: Matchable,
  rules: readonly Rule[],
  recurring: readonly RecurringTransaction[],
  names: QueryNames = NO_NAMES,
): Automation {
  const enabled = rules.filter((candidate) => candidate.enabled);
  const rename = enabled.find((candidate) => candidate.payee !== null && matchesQueryText(candidate.query, transaction, names));
  const payee = rename ? rename.payee : null;
  // By the new name or the bank's, so a rule that renames can still set the memo and category.
  const versions = [transaction];
  if (payee !== null) versions.unshift({ ...transaction, payee });
  const matches = (query: string) => versions.some((version) => matchesQueryText(query, version, names));
  const memo = enabled.find((candidate) => candidate.memo !== null && matches(candidate.query))?.memo ?? null;
  // By the new memo or the bank's too, so what matches now still does once the memo is saved.
  if (memo !== null) versions.unshift({ ...transaction, payee: payee ?? transaction.payee, memo });
  const series = recurring.find((candidate) => versions.some((version) => recognises(candidate, version, names)));
  if (series?.categoryId) return { payee, memo, categoryId: series.categoryId, recurringId: series.id, transferAccountId: null };
  const rule = enabled.find(
    (candidate) =>
      candidate.categoryId !== null &&
      // A transfer to the account the transaction is already in would go nowhere.
      candidate.transferAccountId !== transaction.accountId &&
      matches(candidate.query),
  );
  return {
    payee,
    memo,
    categoryId: rule?.categoryId ?? null,
    recurringId: series?.id ?? null,
    transferAccountId: rule?.transferAccountId ?? null,
  };
}
