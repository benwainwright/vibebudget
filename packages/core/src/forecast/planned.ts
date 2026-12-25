import { isSnoozed, targetIn, type BudgetInput } from '../budget/index.ts';
import { LATE_DAYS, longestPeriod, type PaymentChange, type RecurringTransaction } from '../matching.ts';
import type { Minor } from '../money.ts';
import { addDays, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from '../month.ts';
import { payments, shares, unpaidPayments } from '../payments.ts';
import { isShortTarget, ruleOf, shareDate, targetDates, type TargetRule } from '../targets.ts';
import type { ForecastInput } from './types.ts';

export interface Planned {
  date: IsoDate;
  expected: IsoDate;
  name: string;
  kind: 'scheduled' | 'target' | 'share' | 'final';
  amount: Minor;
  recurringId: string | null;
  categoryId: string | null;
  parts: { categoryId: string | null; amount: Minor }[];
}

const ORDER_IN_DAY = { in: 0, out: 1, final: 2 };
const orderInDay = ({ kind, amount }: Planned): number => ORDER_IN_DAY[kind === 'final' ? 'final' : amount > 0 ? 'in' : 'out'];

const FOREVER: IsoDate = '9999-12-31';

const later = (a: IsoDate, b: IsoDate): IsoDate => (a > b ? a : b);
const earlier = (a: IsoDate, b: IsoDate): IsoDate => (a < b ? a : b);

const paidDatesOf = ({ matches }: ForecastInput, schedule: RecurringTransaction): IsoDate[] =>
  matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);

function lastPaymentDate(schedule: RecurringTransaction, paid: readonly IsoDate[], today: IsoDate, to: IsoDate): IsoDate | undefined {
  const ahead = schedule.frequency === 'once' ? FOREVER : addDays(to, longestPeriod(schedule.frequency));
  return [
    ...unpaidPayments(schedule, paid, addDays(today, -LATE_DAYS), today).map(() => today),
    ...payments(schedule, `${monthOf(today)}-01`, ahead).map((payment) => payment.date),
  ].at(-1);
}

function lastPaymentByCategory(input: ForecastInput, to: IsoDate): Map<string, IsoDate> {
  const until = new Map<string, IsoDate>();
  for (const schedule of input.recurring) {
    if (schedule.categoryId === null || schedule.amount === null || schedule.amount >= 0) continue;
    const last = lastPaymentDate(schedule, paidDatesOf(input, schedule), input.today, to);
    if (last) until.set(schedule.categoryId, later(last, until.get(schedule.categoryId) ?? ''));
  }
  return until;
}

const plannedPayment = (schedule: RecurringTransaction, payment: PaymentChange, amount: Minor, today: IsoDate): Planned => ({
  date: later(payment.date, today),
  expected: payment.date,
  parts: shares(schedule, payment) as Planned['parts'],
  name: schedule.name,
  amount,
  kind: 'scheduled',
  recurringId: schedule.id,
  categoryId: schedule.categoryId,
});

const plannedPayments = (input: ForecastInput, to: IsoDate): Planned[] =>
  input.recurring.flatMap((schedule) =>
    unpaidPayments(schedule, paidDatesOf(input, schedule), addDays(input.today, -LATE_DAYS), to).flatMap((payment) =>
      payment.amount === null ? [] : [plannedPayment(schedule, payment, payment.amount, input.today)],
    ),
  );

function ruleIn(budget: BudgetInput, categoryId: string, month: Month): TargetRule | null {
  const set = targetIn(budget.targets, categoryId, month);
  return set?.amount == null ? null : ruleOf({ ...set, amount: set.amount });
}

function targetDueDates(budget: BudgetInput, categoryId: string, rule: TargetRule, days: MonthDays, scheduledUntil: IsoDate): IsoDate[] {
  if (days.month <= monthOf(scheduledUntil)) return [];
  if (isShortTarget(rule) && isSnoozed(budget.snoozes, categoryId, days.month)) return [];
  return targetDates(rule, days.start, days.end);
}

interface MonthDays {
  month: Month;
  start: IsoDate;
  end: IsoDate;
}

function plannedTargets(budget: BudgetInput, days: MonthDays, scheduledUntil: ReadonlyMap<string, IsoDate>): Planned[] {
  return budget.categories.flatMap(({ id, name }): Planned[] => {
    const rule = ruleIn(budget, id, days.month);
    if (rule === null) return [];
    const item = { parts: [], name, amount: -rule.amount, recurringId: null, categoryId: id };
    const share = isShortTarget(rule) ? null : shareDate(rule, days.month);
    const kind = isShortTarget(rule) ? 'target' : 'final';
    const due = targetDueDates(budget, id, rule, days, scheduledUntil.get(id) ?? '');
    return [
      ...(share !== null && share >= days.start && share <= days.end
        ? [{ ...item, date: share, expected: share, kind: 'share' as const }]
        : []),
      ...due.map((date) => ({ ...item, date, expected: date, kind }) as const),
    ];
  });
}

export function planUntil(input: ForecastInput, to: IsoDate): Planned[] {
  const { today, budget } = input;
  const scheduledUntil = lastPaymentByCategory(input, to);
  const targets = monthRange(monthOf(today), monthOf(to)).flatMap((month) =>
    plannedTargets(budget, { month, start: later(`${month}-01`, today), end: earlier(lastDayOf(month), to) }, scheduledUntil),
  );
  return [...plannedPayments(input, to), ...targets].sort(
    (a, b) => a.date.localeCompare(b.date) || orderInDay(a) - orderInDay(b) || a.name.localeCompare(b.name),
  );
}
