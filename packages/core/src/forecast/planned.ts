import { computeFirstDifference } from '#src/collections.ts';
import { hasText } from '#src/text.ts';
import { isSnoozed, toRule, findTargetIn } from '#src/budget/target-in.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { LATE_DAYS, computeLongestPeriod, type PaymentChange, type RecurringTransaction } from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, getLastDayOf, getMonthOf, listMonths, type IsoDate, type Month } from '#src/month.ts';
import { listPayments, listShares, listUnpaidPayments } from '#src/payments.ts';
import { isShortTarget, shareDate, listTargetDates, type TargetRule } from '#src/targets.ts';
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
function rankInDay({ kind, amount }: Planned): number {
  if (kind === 'final') {
    return ORDER_IN_DAY.final;
  }
  return amount > 0 ? ORDER_IN_DAY.in : ORDER_IN_DAY.out;
}

const FOREVER: IsoDate = '9999-12-31';

const pickLater = (first: IsoDate, second: IsoDate): IsoDate => (first > second ? first : second);
const pickEarlier = (first: IsoDate, second: IsoDate): IsoDate => (first < second ? first : second);

const listPaidDatesOf = ({ matches }: ForecastInput, schedule: RecurringTransaction): IsoDate[] =>
  matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);

interface LastPaymentDateInput {
  schedule: RecurringTransaction;
  paid: readonly IsoDate[];
  today: IsoDate;
  to: IsoDate;
}

function findLastPaymentDate({ schedule, paid, today, to }: LastPaymentDateInput): IsoDate | undefined {
  const ahead = schedule.frequency === 'once' ? FOREVER : addDays(to, computeLongestPeriod(schedule.frequency));
  return [
    ...listUnpaidPayments({ schedule, paid, from: addDays(today, -LATE_DAYS), to: today }).map(() => today),
    ...listPayments({ schedule, from: `${getMonthOf(today)}-01`, to: ahead }).map((payment) => payment.date),
  ].at(-1);
}

function findLastPaymentByCategory(input: ForecastInput, to: IsoDate): Map<string, IsoDate> {
  const until = new Map<string, IsoDate>();
  for (const schedule of input.recurring) {
    if (schedule.categoryId === null || schedule.amount === null || schedule.amount >= 0) {
      continue;
    }
    const last = findLastPaymentDate({ schedule, paid: listPaidDatesOf(input, schedule), today: input.today, to });
    if (hasText(last)) {
      until.set(schedule.categoryId, pickLater(last, until.get(schedule.categoryId) ?? ''));
    }
  }
  return until;
}

interface PlannedPaymentInput {
  schedule: RecurringTransaction;
  payment: PaymentChange;
  amount: Minor;
  today: IsoDate;
}

const planPayment = ({ schedule, payment, amount, today }: PlannedPaymentInput): Planned => ({
  date: pickLater(payment.date, today),
  expected: payment.date,
  parts: listShares(schedule, { ...payment, amount }),
  name: schedule.name,
  amount,
  kind: 'scheduled',
  recurringId: schedule.id,
  categoryId: schedule.categoryId,
});

const planPayments = (input: ForecastInput, to: IsoDate): Planned[] =>
  input.recurring.flatMap((schedule) =>
    listUnpaidPayments({ schedule, paid: listPaidDatesOf(input, schedule), from: addDays(input.today, -LATE_DAYS), to }).flatMap(
      (payment) => (payment.amount === null ? [] : [planPayment({ schedule, payment, amount: payment.amount, today: input.today })]),
    ),
  );

const findRuleIn = ({ budget, categoryId, month }: { budget: BudgetInput; categoryId: string; month: Month }): TargetRule | null =>
  toRule(findTargetIn({ targets: budget.targets, categoryId, month }));

interface TargetDueDatesInput {
  budget: BudgetInput;
  categoryId: string;
  rule: TargetRule;
  days: MonthDays;
  scheduledUntil: IsoDate;
}

function listTargetDueDates({ budget, categoryId, rule, days, scheduledUntil }: TargetDueDatesInput): IsoDate[] {
  if (days.month <= getMonthOf(scheduledUntil)) {
    return [];
  }

  if (isShortTarget(rule) && isSnoozed({ snoozes: budget.snoozes, categoryId, month: days.month })) {
    return [];
  }
  return listTargetDates({ rule, start: days.start, to: days.end });
}

interface MonthDays {
  month: Month;
  start: IsoDate;
  end: IsoDate;
}

interface PlannedTargetsInput {
  budget: BudgetInput;
  days: MonthDays;
  scheduledUntil: ReadonlyMap<string, IsoDate>;
}

function planTargets({ budget, days, scheduledUntil }: PlannedTargetsInput): Planned[] {
  return budget.categories.flatMap(({ id, name }): Planned[] => {
    const rule = findRuleIn({ budget, categoryId: id, month: days.month });
    if (rule === null) {
      return [];
    }
    const item = { parts: [], name, amount: -rule.amount, recurringId: null, categoryId: id };
    const share = isShortTarget(rule) ? null : shareDate(rule, days.month);
    const kind = isShortTarget(rule) ? 'target' : 'final';
    const due = listTargetDueDates({ budget, categoryId: id, rule, days, scheduledUntil: scheduledUntil.get(id) ?? '' });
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
  const scheduledUntil = findLastPaymentByCategory(input, to);
  const targets = listMonths(getMonthOf(today), getMonthOf(to)).flatMap((month) =>
    planTargets({
      budget,
      days: { month, start: pickLater(`${month}-01`, today), end: pickEarlier(getLastDayOf(month), to) },
      scheduledUntil,
    }),
  );

  return [...planPayments(input, to), ...targets].toSorted((first, second) =>
    computeFirstDifference(
      first.date.localeCompare(second.date),
      rankInDay(first) - rankInDay(second),
      first.name.localeCompare(second.name),
    ),
  );
}
