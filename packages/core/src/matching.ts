import type { Minor } from './money.ts';
import type { IsoDate } from './month.ts';
import { matchesQueryText, NO_NAMES, type QueryNames } from './query/index.ts';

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
  /** The category it sets; null for a rule that only renames the payee. */
  categoryId: string | null;
  /** With the transfer category: the account the money goes to or comes from. */
  transferAccountId: string | null;
  /** What it renames the payee to; null for a rule that only sets a category. */
  payee: string | null;
}

export const FREQUENCIES = ['once', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export type RepeatingFrequency = Exclude<Frequency, 'once'>;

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
  /** Transactions before this date aren't matched to it. */
  matchFrom: IsoDate | null;
  /** The last payment's date, for a series that stops; null for one that carries on. */
  endDate: IsoDate | null;
  /** Your pay. Pay days divide time into the periods auto budget works through. */
  isSalary: boolean;
}

export interface RecurringSummary extends RecurringTransaction {
  matched: number;
  lastDate: IsoDate | null;
  lastAmount: Minor | null;
  /** When the next one should arrive, based on the last match. */
  nextDue: IsoDate | null;
}

const MONTHS: Record<'monthly' | 'quarterly' | 'yearly', number> = { monthly: 1, quarterly: 3, yearly: 12 };

/** The date `count` periods after `date`. Month ends are clamped, so 31 Jan + 1 month is 28 Feb. */
export function stepDate(date: IsoDate, frequency: RepeatingFrequency, count: number): IsoDate {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  if (frequency === 'weekly' || frequency === 'fortnightly') {
    const days = (frequency === 'weekly' ? 7 : 14) * count;
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
  }
  const months = MONTHS[frequency] * count;
  const lastDay = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay))).toISOString().slice(0, 10);
}

/**
 * The dates a schedule falls on from `from` to `to`, inclusive. Each date is
 * counted from the anchor, so a payment on the 31st stays on the 31st (or the
 * month's last day) rather than drifting earlier.
 */
export function occurrences(
  schedule: Pick<RecurringTransaction, 'frequency' | 'anchorDate'> & { nextDate?: IsoDate | null; endDate?: IsoDate | null },
  from: IsoDate,
  to: IsoDate,
): IsoDate[] {
  const end = schedule.endDate ?? null;
  if (end !== null && end < to) return occurrences({ ...schedule, endDate: null }, from, end);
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
  const approximate = { weekly: 7, fortnightly: 14, monthly: 31, quarterly: 92, yearly: 366 }[frequency];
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

/** How far a payment can land from its due date and still count as that payment. */
/** How far either side of its date a payment can arrive and still count. */
export const TOLERANCE_DAYS: Record<Frequency, number> = { once: 7, weekly: 3, fortnightly: 5, monthly: 7, quarterly: 14, yearly: 14 };

export const addDays = (date: IsoDate, days: number): IsoDate => new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);

/** True when one of `paid` (dates of matching transactions) settles the payment due on `due`. */
export function isPaid(schedule: Pick<RecurringTransaction, 'frequency'>, due: IsoDate, paid: readonly IsoDate[]): boolean {
  const tolerance = TOLERANCE_DAYS[schedule.frequency];
  return paid.some((date) => date >= addDays(due, -tolerance) && date <= addDays(due, tolerance));
}

/**
 * When the next payment is due. A series with a known date follows its
 * calendar from the last payment seen; one without follows on from the last
 * payment. A one-off is due until it has been paid.
 */
export function nextDue(
  schedule: Pick<RecurringTransaction, 'frequency' | 'anchorDate'> & { nextDate?: IsoDate | null; endDate?: IsoDate | null },
  lastDate: IsoDate | null,
): IsoDate | null {
  if (schedule.frequency === 'once') return lastDate === null ? schedule.anchorDate : null;
  if (schedule.anchorDate === null) {
    const next = lastDate === null ? null : addPeriod(lastDate, schedule.frequency);
    return next !== null && schedule.endDate && next > schedule.endDate ? null : next;
  }
  const after = lastDate === null ? addDays(schedule.anchorDate, -1) : addDays(lastDate, TOLERANCE_DAYS[schedule.frequency]);
  // Nothing more is due once a series has ended.
  return occurrences(schedule, addDays(after, 1), addDays(after, 400))[0] ?? null;
}

export interface Automation {
  /** The payee as a rule renamed it; null when no rule renames it. */
  payee: string | null;
  categoryId: string | null;
  recurringId: string | null;
  /** When a rule makes the transaction a transfer, the other account. */
  transferAccountId: string | null;
}

/**
 * Works out what the rules and recurring transactions say about a transaction.
 * First the first enabled rule that renames a payee and matches renames it.
 * Then, with the new name, the first recurring transaction that matches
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
  const renamed = { ...transaction, payee: payee ?? transaction.payee };
  // By the new name or the bank's, so a rule that renames can still set the category.
  const matches = (query: string) => matchesQueryText(query, renamed, names) || matchesQueryText(query, transaction, names);
  const series = recurring.find(
    (candidate) =>
      (candidate.matchFrom === null || transaction.date >= candidate.matchFrom) &&
      // A last payment can land a little late.
      (candidate.endDate === null || transaction.date <= addDays(candidate.endDate, TOLERANCE_DAYS[candidate.frequency])) &&
      matches(candidate.query),
  );
  if (series?.categoryId) return { payee, categoryId: series.categoryId, recurringId: series.id, transferAccountId: null };
  const rule = enabled.find(
    (candidate) =>
      candidate.categoryId !== null &&
      // A transfer to the account the transaction is already in would go nowhere.
      candidate.transferAccountId !== transaction.accountId &&
      matches(candidate.query),
  );
  return {
    payee,
    categoryId: rule?.categoryId ?? null,
    recurringId: series?.id ?? null,
    transferAccountId: rule?.transferAccountId ?? null,
  };
}
