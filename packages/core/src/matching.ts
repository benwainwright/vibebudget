import { hasText } from '#src/text.ts';
import { requirePresent, getValue } from './lookup.ts';
import type { Minor } from './money.ts';
import { addDays, type IsoDate } from './month.ts';
import { findDateBounds } from './query/bounds.ts';
import { isQueryTextMatch, NO_NAMES, type QueryNames } from './query/match.ts';
import { createPossibleMatcher, type PossibleMatches } from './query/possible.ts';
import { addRepeats, computeLongestRepeatDays, listRepeatDates, type Repeat, type RepeatUnit, REPEAT_UNITS } from './repeats.ts';
import type { PriceRise } from './price-change.ts';
import type { ExpectedPayment } from './types.ts';
import { SHORTEST_MONTH_DAYS } from './units.ts';

export { LONGEST_MONTH_DAYS as LATE_DAYS } from './units.ts';

export interface Matchable {
  accountId: string;
  date: IsoDate;
  amount: Minor;
  payee: string;
  bankPayee?: string | null | undefined;
  memo: string;
}

export type NamedPayment = Pick<Matchable, 'payee' | 'bankPayee' | 'memo'>;

export function listUnderEachName<Value extends NamedPayment>(transaction: Value): Value[] {
  const { payee, bankPayee } = transaction;
  return bankPayee !== payee && hasText(bankPayee) ? [transaction, { ...transaction, payee: bankPayee }] : [transaction];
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

const EVERY = 'every ';

export const isCustom = (frequency: string): frequency is CustomFrequency => frequency.startsWith(EVERY);

export function findRepeat(frequency: RepeatingFrequency): Repeat {
  if (!isCustom(frequency)) {
    return getValue(NAMED_REPEATS, frequency);
  }
  const unit = requirePresent(REPEAT_UNITS.find((each) => frequency.endsWith(each)));
  return { count: Number(frequency.slice(EVERY.length, -unit.length)), unit };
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
  priceRise?: PriceRise | null;
}

type Scheduled = Pick<RecurringTransaction, 'frequency' | 'anchorDate'> & { nextDate?: IsoDate | null; query?: string };

export const stepDate = ({ date, frequency, count }: { date: IsoDate; frequency: RepeatingFrequency; count: number }): IsoDate =>
  addRepeats({ date, repeat: findRepeat(frequency), times: count });

export const computeLongestPeriod = (frequency: RepeatingFrequency): number => computeLongestRepeatDays(findRepeat(frequency));

interface Between {
  from: IsoDate;
  to: IsoDate;
}

const keepBetween = (date: IsoDate, { from, to }: Between): IsoDate[] => (date >= from && date <= to ? [date] : []);

function findQueryEnd({ query = '' }: Scheduled, to: IsoDate): IsoDate {
  const end = findDateBounds(query).to;
  return end !== null && end < to ? end : to;
}

export function listOccurrences({ schedule, from, to }: { schedule: Scheduled } & Between): IsoDate[] {
  const { anchorDate: anchor, nextDate: next = null, frequency } = schedule;
  if (anchor === null) {
    return [];
  }
  const until = findQueryEnd(schedule, to);
  if (frequency === 'once') {
    return keepBetween(anchor, { from, to: until });
  }
  const repeat = findRepeat(frequency);
  if (next === null || next <= anchor) {
    return listRepeatDates({ anchor, repeat, from, to: until });
  }
  const laterFrom = from > next ? from : next;
  return [...keepBetween(anchor, { from, to: until }), ...listRepeatDates({ anchor: next, repeat, from: laterFrom, to: until })];
}

export function addPeriod(date: IsoDate, frequency: RepeatingFrequency): IsoDate {
  return stepDate({ date, frequency, count: 1 });
}

const QUARTERLY_DAYS = 84;
const QUARTERLY_TOLERANCE_DAYS = 14;
const MONTHLY_TOLERANCE_DAYS = 7;
const MOST_FREQUENT_TOLERANCE_DAYS = 5;

const HALF = 2;

const computeUnderHalf = (days: number): number => Math.ceil(days / HALF) - 1;

export function computeToleranceDays(frequency: Frequency): number {
  if (frequency === 'once') {
    return MONTHLY_TOLERANCE_DAYS;
  }
  const days = computeLongestPeriod(frequency);
  if (days >= QUARTERLY_DAYS) {
    return QUARTERLY_TOLERANCE_DAYS;
  }
  if (days >= SHORTEST_MONTH_DAYS) {
    return MONTHLY_TOLERANCE_DAYS;
  }

  return Math.min(MOST_FREQUENT_TOLERANCE_DAYS, computeUnderHalf(days));
}

interface IsPaidInput {
  schedule: Pick<RecurringTransaction, 'frequency'>;
  due: IsoDate;
  paid: readonly IsoDate[];
}

export function isPaid({ schedule, due, paid }: IsPaidInput): boolean {
  const tolerance = computeToleranceDays(schedule.frequency);

  const [from, to] = [addDays(due, -tolerance), addDays(due, tolerance)];
  return paid.some((date) => date >= from && date <= to);
}

const AMOUNT_LEEWAY = 0.1;

interface RecognisesInput {
  schedule: Pick<RecurringTransaction, 'query' | 'frequency' | 'amount' | 'changes'>;
  transaction: Matchable;
  names?: QueryNames;
}

export function isRecognised({ schedule, transaction, names = NO_NAMES }: RecognisesInput): boolean {
  if (isQueryTextMatch({ text: schedule.query, item: transaction, names })) {
    return true;
  }
  return (schedule.changes ?? []).some((change) => {
    if (!isPaid({ schedule, due: change.date, paid: [transaction.date] })) {
      return false;
    }
    const { amount: expected } = change;
    const isNear = expected !== null && Math.abs(transaction.amount - expected) <= Math.abs(expected) * AMOUNT_LEEWAY;
    const amount = isNear && schedule.amount !== null ? schedule.amount : transaction.amount;
    return isQueryTextMatch({ text: schedule.query, item: { ...transaction, date: change.due, amount }, names });
  });
}

export interface Automation {
  payee: string | null;
  memo: string | null;
  categoryId: string | null;
  recurringId: string | null;
  transferAccountId: string | null;
}

interface AutomatorInput {
  rules: readonly Rule[];
  recurring: readonly RecurringTransaction[];
  names?: QueryNames;
}

export interface Automator {
  automate: (transaction: Matchable) => Automation;
  canChangeTransfer: (transfer: NamedPayment) => boolean;
}

interface Possible {
  rules: PossibleMatches<Rule>;
  schedules: PossibleMatches<RecurringTransaction>;
  names: QueryNames;
}

const listRenamedTo = <Value extends NamedPayment>(transaction: Value, payees: readonly string[]): Value[] => [
  ...payees.map((payee) => ({ ...transaction, payee })),
  ...listUnderEachName(transaction),
];

function automateWith({ rules, schedules, names }: Possible, transaction: Matchable): Automation {
  const payee = findPayeeFrom({ rules: rules([transaction]), versions: [transaction], names });
  const named = listRenamedTo(transaction, payee === null ? [] : [payee]);
  const memo = findMemoFrom({ rules: rules(named), versions: named, names });
  const versions = memo === null ? named : [{ ...requirePresent(named[0]), memo }, ...named];
  const series = schedules(versions).find((schedule) =>
    versions.some((version) => isRecognised({ schedule, transaction: version, names })),
  );
  const rule = hasText(series?.categoryId) ? undefined : findCategoryRuleFrom({ rules: rules(versions), versions, names });
  return { payee, memo, recurringId: series?.id ?? null, ...buildCategoryFrom(series, rule) };
}

function canChangeTransferWith({ rules, schedules }: Possible, transfer: NamedPayment): boolean {
  const payees = rules([transfer]).flatMap(({ payee }) => payee ?? []);
  const versions = listRenamedTo(transfer, payees);
  return schedules(versions).length > 0 || rules(versions).some(({ memo }) => memo !== null);
}

export function createAutomator({ rules, recurring, names = NO_NAMES }: AutomatorInput): Automator {
  const enabled = rules.filter((candidate) => candidate.enabled);
  const possible = { rules: createPossibleMatcher(enabled, names), schedules: createPossibleMatcher(recurring, names), names };
  return {
    automate: (transaction) => automateWith(possible, transaction),
    canChangeTransfer: (transfer) => canChangeTransferWith(possible, transfer),
  };
}

export const automate = ({ transaction, ...input }: AutomatorInput & { transaction: Matchable }): Automation =>
  createAutomator(input).automate(transaction);

function buildCategoryFrom(
  series: RecurringTransaction | undefined,
  rule: Rule | undefined,
): Pick<Automation, 'categoryId' | 'transferAccountId'> {
  return rule
    ? { categoryId: rule.categoryId, transferAccountId: rule.transferAccountId }
    : { categoryId: series?.categoryId ?? null, transferAccountId: null };
}

interface FindRuleInput {
  rules: readonly Rule[];
  versions: readonly Matchable[];
  names: QueryNames;
}

const hasAnyMatch = ({ query, versions, names }: { query: string } & Omit<FindRuleInput, 'rules'>): boolean =>
  versions.some((version) => isQueryTextMatch({ text: query, item: version, names }));

const findPayeeFrom = ({ rules, versions, names }: FindRuleInput): string | null =>
  rules.find((rule) => rule.payee !== null && hasAnyMatch({ query: rule.query, versions, names }))?.payee ?? null;

const findMemoFrom = ({ rules, versions, names }: FindRuleInput): string | null =>
  rules.find((rule) => rule.memo !== null && hasAnyMatch({ query: rule.query, versions, names }))?.memo ?? null;

function findCategoryRuleFrom({ rules, versions, names }: FindRuleInput): Rule | undefined {
  const { accountId } = requirePresent(versions[0]);
  return rules.find(
    (rule) => rule.categoryId !== null && rule.transferAccountId !== accountId && hasAnyMatch({ query: rule.query, versions, names }),
  );
}
