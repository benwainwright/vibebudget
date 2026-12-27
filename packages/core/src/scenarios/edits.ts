import type { ScenarioOverlay } from '#src/schemas/scenarios.ts';
import { type ScenarioTarget, inMonthOrder, type ScenarioPayment } from './types.ts';
import { type Month, type IsoDate, monthOf, addDays } from '#src/month.ts';
import type { BudgetInput } from '#src/budget/types.ts';
import { isSnoozed } from '#src/budget/target-in.ts';
import { type RecurringTransaction, longestPeriod, toleranceDays } from '#src/matching.ts';

import { SHORTEST_MONTH_DAYS } from '#src/units.ts';

export function setScenarioTarget(
  overlay: ScenarioOverlay,
  target: ScenarioTarget,
): ScenarioOverlay {
  const others = overlay.targets.filter(
    (each) => each.categoryId !== target.categoryId || each.month !== target.month,
  );
  return { ...overlay, targets: inMonthOrder([...others, target]) };
}

interface ScenarioTargetInInput {
  overlay: ScenarioOverlay;
  categoryId: string;
  month: Month;
}

export function scenarioTargetIn({
  overlay,
  categoryId,
  month,
}: ScenarioTargetInInput): ScenarioTarget | null {
  const own = overlay.targets.filter(
    (target) =>
      target.categoryId === categoryId &&
      target.month <= month &&
      (target.until === null || target.until >= month),
  );
  return inMonthOrder(own).at(-1) ?? null;
}

export const removeScenarioTarget = (
  overlay: ScenarioOverlay,
  target: ScenarioTarget,
): ScenarioOverlay => ({
  ...overlay,
  targets: overlay.targets.filter((each) => each !== target),
});

interface SetScenarioSnoozeInput {
  overlay: ScenarioOverlay;
  budget: BudgetInput;
  categoryId: string;
  month: Month;
  snoozed: boolean;
}

export function setScenarioSnooze({
  overlay,
  budget,
  categoryId,
  month,
  snoozed,
}: SetScenarioSnoozeInput): ScenarioOverlay {
  const others = overlay.snoozes.filter(
    (each) => each.categoryId !== categoryId || each.month !== month,
  );
  const isAsIs = isSnoozed({ snoozes: budget.snoozes, categoryId, month }) === snoozed;
  return { ...overlay, snoozes: isAsIs ? others : [...others, { categoryId, month, snoozed }] };
}

const ALWAYS: IsoDate = '2000-01-01';

interface StopScheduleInput {
  overlay: ScenarioOverlay;
  schedule: Pick<RecurringTransaction, 'id' | 'frequency'>;
  month: Month | null;
}

export function stopSchedule({ overlay, schedule, month }: StopScheduleInput): ScenarioOverlay {
  const from = month === null || schedule.frequency === 'once' ? ALWAYS : `${month}-01`;
  return {
    ...overlay,
    payments: overlay.payments.filter((payment) => payment.recurringId !== schedule.id),
    stopped: [
      ...overlay.stopped.filter((stop) => stop.recurringId !== schedule.id),
      { recurringId: schedule.id, from },
    ],
  };
}

export const restoreSchedule = (
  overlay: ScenarioOverlay,
  recurringId: string,
): ScenarioOverlay => ({
  ...overlay,
  payments: overlay.payments.filter((payment) => payment.recurringId !== recurringId),
  stopped: overlay.stopped.filter((stop) => stop.recurringId !== recurringId),
});

interface SavePaymentInput {
  overlay: ScenarioOverlay;
  payment: ScenarioPayment;
  replaces: RecurringTransaction | null;
  month: Month | null;
}

export function savePayment({
  overlay,
  payment,
  replaces,
  month,
}: SavePaymentInput): ScenarioOverlay {
  const isKnown = overlay.payments.some((each) => each.id === payment.id);
  const payments = isKnown
    ? overlay.payments.map((each) => (each.id === payment.id ? payment : each))
    : [...overlay.payments, payment];
  if (replaces === null) {
    return { ...overlay, payments };
  }
  const { frequency } = replaces;
  let from = ALWAYS;
  if (frequency !== 'once') {
    from =
      longestPeriod(frequency) >= SHORTEST_MONTH_DAYS
        ? `${monthOf(payment.date)}-01`
        : addDays(payment.date, -toleranceDays(frequency));
    if (month !== null && `${month}-01` < from) {
      from = `${month}-01`;
    }
  }
  const stopped = [
    ...overlay.stopped.filter((stop) => stop.recurringId !== replaces.id),
    { recurringId: replaces.id, from },
  ];
  return { ...overlay, payments, stopped };
}

export const removePayment = (overlay: ScenarioOverlay, id: string): ScenarioOverlay => ({
  ...overlay,
  payments: overlay.payments.filter((payment) => payment.id !== id),
});
