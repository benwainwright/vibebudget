import { firstDifference } from '#src/collections.ts';
import { hasText } from '#src/text.ts';
import { isSnoozed, ruleFrom, targetIn } from '#src/budget/target-in.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import {
  LATE_DAYS,
  longestPeriod,
  type PaymentChange,
  type RecurringTransaction,
} from '#src/matching.ts';
import type { Minor } from '#src/money.ts';
import { addDays, lastDayOf, monthOf, monthRange, type IsoDate, type Month } from '#src/month.ts';
import { payments, shares, unpaidPayments } from '#src/payments.ts';
import { isShortTarget, shareDate, targetDates, type TargetRule } from '#src/targets.ts';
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
function orderInDay({ kind, amount }: Planned): number {
  if (kind === 'final') {
    return ORDER_IN_DAY.final;
  }
  return amount > 0 ? ORDER_IN_DAY.in : ORDER_IN_DAY.out;
}

const FOREVER: IsoDate = '9999-12-31';

const later = (first: IsoDate, second: IsoDate): IsoDate => (first > second ? first : second);
const earlier = (first: IsoDate, second: IsoDate): IsoDate => (first < second ? first : second);

const paidDatesOf = ({ matches }: ForecastInput, schedule: RecurringTransaction): IsoDate[] =>
  matches.filter((match) => match.recurringId === schedule.id).map((match) => match.date);

interface LastPaymentDateInput {
  schedule: RecurringTransaction;
  paid: readonly IsoDate[];
  today: IsoDate;
  to: IsoDate;
}

function lastPaymentDate({ schedule, paid, today, to }: LastPaymentDateInput): IsoDate | undefined {
  const ahead =
    schedule.frequency === 'once' ? FOREVER : addDays(to, longestPeriod(schedule.frequency));
  return [
    ...unpaidPayments({ schedule, paid, from: addDays(today, -LATE_DAYS), to: today }).map(
      () => today,
    ),
    ...payments({ schedule, from: `${monthOf(today)}-01`, to: ahead }).map(
      (payment) => payment.date,
    ),
  ].at(-1);
}

function lastPaymentByCategory(input: ForecastInput, to: IsoDate): Map<string, IsoDate> {
  const until = new Map<string, IsoDate>();
  for (const schedule of input.recurring) {
    if (schedule.categoryId === null || schedule.amount === null || schedule.amount >= 0) {
      continue;
    }
    const last = lastPaymentDate({
      schedule,
      paid: paidDatesOf(input, schedule),
      today: input.today,
      to,
    });
    if (hasText(last)) {
      until.set(schedule.categoryId, later(last, until.get(schedule.categoryId) ?? ''));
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

const plannedPayment = ({ schedule, payment, amount, today }: PlannedPaymentInput): Planned => ({
  date: later(payment.date, today),
  expected: payment.date,
  parts: shares(schedule, { ...payment, amount }),
  name: schedule.name,
  amount,
  kind: 'scheduled',
  recurringId: schedule.id,
  categoryId: schedule.categoryId,
});

const plannedPayments = (input: ForecastInput, to: IsoDate): Planned[] =>
  input.recurring.flatMap((schedule) =>
    unpaidPayments({
      schedule,
      paid: paidDatesOf(input, schedule),
      from: addDays(input.today, -LATE_DAYS),
      to,
    }).flatMap((payment) =>
      payment.amount === null
        ? []
        : [plannedPayment({ schedule, payment, amount: payment.amount, today: input.today })],
    ),
  );

const ruleIn = ({
  budget,
  categoryId,
  month,
}: {
  budget: BudgetInput;
  categoryId: string;
  month: Month;
}): TargetRule | null => ruleFrom(targetIn({ targets: budget.targets, categoryId, month }));

interface TargetDueDatesInput {
  budget: BudgetInput;
  categoryId: string;
  rule: TargetRule;
  days: MonthDays;
  scheduledUntil: IsoDate;
}

function targetDueDates({
  budget,
  categoryId,
  rule,
  days,
  scheduledUntil,
}: TargetDueDatesInput): IsoDate[] {
  if (days.month <= monthOf(scheduledUntil)) {
    return [];
  }

  if (
    isShortTarget(rule) &&
    isSnoozed({ snoozes: budget.snoozes, categoryId, month: days.month })
  ) {
    return [];
  }
  return targetDates({ rule, start: days.start, to: days.end });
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

function plannedTargets({ budget, days, scheduledUntil }: PlannedTargetsInput): Planned[] {
  return budget.categories.flatMap(({ id, name }): Planned[] => {
    const rule = ruleIn({ budget, categoryId: id, month: days.month });
    if (rule === null) {
      return [];
    }
    const item = { parts: [], name, amount: -rule.amount, recurringId: null, categoryId: id };
    const share = isShortTarget(rule) ? null : shareDate(rule, days.month);
    const kind = isShortTarget(rule) ? 'target' : 'final';
    const due = targetDueDates({
      budget,
      categoryId: id,
      rule,
      days,
      scheduledUntil: scheduledUntil.get(id) ?? '',
    });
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
    plannedTargets({
      budget,
      days: { month, start: later(`${month}-01`, today), end: earlier(lastDayOf(month), to) },
      scheduledUntil,
    }),
  );

  return [...plannedPayments(input, to), ...targets].toSorted((first, second) =>
    firstDifference(
      first.date.localeCompare(second.date),
      orderInDay(first) - orderInDay(second),
      first.name.localeCompare(second.name),
    ),
  );
}
