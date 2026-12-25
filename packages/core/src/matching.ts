import type { Minor } from './money.ts';
import { addDays, type IsoDate } from './month.ts';
import { dateBounds, matchesQueryText, NO_NAMES, type QueryNames } from './query/index.ts';
import { addRepeats, longestRepeatDays, repeatDates, type Repeat, type RepeatUnit } from './repeats.ts';
import type { ExpectedPayment } from './types.ts';
import { LONGEST_MONTH_DAYS, SHORTEST_MONTH_DAYS } from './units.ts';

export interface Matchable {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  memo: string;
}

export interface Rule {
  id: string;
  name: string;
  sortOrder: number;
  enabled: boolean;
  query: string;
  categoryId: string | null;
  transferAccountId: string | null;
  payee: string | null;
  memo: string | null;
}

export const FREQUENCIES = ['once', 'weekly', 'fortnightly', 'monthly', 'quarterly', 'yearly'] as const;
export type NamedFrequency = (typeof FREQUENCIES)[number];
export type CustomFrequency = `every ${number} ${RepeatUnit}`;
export type Frequency = NamedFrequency | CustomFrequency;
export type RepeatingFrequency = Exclude<Frequency, 'once'>;
export const MAX_REPEAT = 365;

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

export interface RecurringTransaction {
  id: string;
  name: string;
  frequency: Frequency;
  categoryId: string | null;
  query: string;
  sortOrder: number;
  amount: Minor | null;
  anchorDate: IsoDate | null;
  nextDate: IsoDate | null;
  isSalary: boolean;
  changes?: PaymentChange[];
}

export interface PaymentPart {
  categoryId: string;
  amount: Minor;
}

export interface PaymentChange {
  due: IsoDate;
  date: IsoDate;
  amount: Minor | null;
  splits: PaymentPart[];
}

export interface RecurringSummary extends RecurringTransaction {
  matched: number;
  lastDate: IsoDate | null;
  lastAmount: Minor | null;
  nextDue: IsoDate | null;
  next: ExpectedPayment | null;
  settledByHand: { date: IsoDate; dismissed: boolean } | null;
}

type Scheduled = Pick<RecurringTransaction, 'frequency' | 'anchorDate'> & { nextDate?: IsoDate | null; query?: string };

export const stepDate = (date: IsoDate, frequency: RepeatingFrequency, count: number): IsoDate =>
  addRepeats(date, repeatOf(frequency), count);

export const longestPeriod = (frequency: RepeatingFrequency): number => longestRepeatDays(repeatOf(frequency));

export function occurrences(schedule: Scheduled, from: IsoDate, to: IsoDate): IsoDate[] {
  const end = dateBounds(schedule.query ?? '').to;
  if (end !== null && end < to) return occurrences({ ...schedule, query: '' }, from, end);
  const anchor = schedule.anchorDate;
  if (anchor === null) return [];
  if (schedule.frequency === 'once') return anchor >= from && anchor <= to ? [anchor] : [];
  const next = schedule.nextDate ?? null;
  if (next !== null && next > anchor) {
    const first = anchor >= from && anchor <= to ? [anchor] : [];
    return [...first, ...occurrences({ frequency: schedule.frequency, anchorDate: next }, from > next ? from : next, to)];
  }
  return repeatDates(anchor, repeatOf(schedule.frequency), from, to);
}

export function addPeriod(date: IsoDate, frequency: RepeatingFrequency): IsoDate {
  return stepDate(date, frequency, 1);
}

const QUARTERLY_DAYS = 84;
const QUARTERLY_TOLERANCE_DAYS = 14;
const MONTHLY_TOLERANCE_DAYS = 7;
const MOST_FREQUENT_TOLERANCE_DAYS = 5;

const HALF = 2;
const underHalf = (days: number): number => Math.ceil(days / HALF) - 1;

export function toleranceDays(frequency: Frequency): number {
  if (frequency === 'once') return MONTHLY_TOLERANCE_DAYS;
  const days = longestPeriod(frequency);
  if (days >= QUARTERLY_DAYS) return QUARTERLY_TOLERANCE_DAYS;
  if (days >= SHORTEST_MONTH_DAYS) return MONTHLY_TOLERANCE_DAYS;
  return Math.min(MOST_FREQUENT_TOLERANCE_DAYS, underHalf(days));
}

export const LATE_DAYS = LONGEST_MONTH_DAYS;

export function isPaid(schedule: Pick<RecurringTransaction, 'frequency'>, due: IsoDate, paid: readonly IsoDate[]): boolean {
  const tolerance = toleranceDays(schedule.frequency);
  const [from, to] = [addDays(due, -tolerance), addDays(due, tolerance)];
  return paid.some((date) => date >= from && date <= to);
}

const AMOUNT_LEEWAY = 0.1;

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
  payee: string | null;
  memo: string | null;
  categoryId: string | null;
  recurringId: string | null;
  transferAccountId: string | null;
}

export function automate(
  transaction: Matchable,
  rules: readonly Rule[],
  recurring: readonly RecurringTransaction[],
  names: QueryNames = NO_NAMES,
): Automation {
  const enabled = rules.filter((candidate) => candidate.enabled);
  const payee = enabled.find((rule) => rule.payee !== null && matchesQueryText(rule.query, transaction, names))?.payee ?? null;
  const named = payee === null ? [transaction] : [{ ...transaction, payee }, transaction];
  const memo = enabled.find((rule) => rule.memo !== null && matchesAny(rule.query, named, names))?.memo ?? null;
  const versions = memo === null ? named : [{ ...transaction, payee: payee ?? transaction.payee, memo }, ...named];
  const series = recurring.find((candidate) => versions.some((version) => recognises(candidate, version, names)));
  const rule = series?.categoryId ? undefined : findCategoryRule(enabled, transaction.accountId, versions, names);
  return {
    payee,
    memo,
    categoryId: series?.categoryId || (rule?.categoryId ?? null),
    recurringId: series?.id ?? null,
    transferAccountId: rule?.transferAccountId ?? null,
  };
}

const matchesAny = (query: string, versions: readonly Matchable[], names: QueryNames): boolean =>
  versions.some((version) => matchesQueryText(query, version, names));

const findCategoryRule = (rules: readonly Rule[], accountId: string, versions: readonly Matchable[], names: QueryNames): Rule | undefined =>
  rules.find((rule) => rule.categoryId !== null && rule.transferAccountId !== accountId && matchesAny(rule.query, versions, names));
