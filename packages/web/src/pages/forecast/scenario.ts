import {
  dateBounds,
  monthOf,
  paymentsIn,
  scenarioId,
  type BudgetInput,
  type IsoDate,
  type Month,
  type PaymentChange,
  type RecurringTransaction,
  type ScenarioOverlay,
  type ScenarioPayment,
} from '@budget/core';

/** The budget a scenario is laid over, as the server gives it. */
export interface Base {
  today: IsoDate;
  budget: BudgetInput;
  recurring: RecurringTransaction[];
}

export const isIncome = (schedule: Pick<RecurringTransaction, 'amount' | 'isSalary'>) => (schedule.amount ?? 0) > 0 || schedule.isSalary;

/** A payment to fill in, for an amount of nothing until it's entered. */
export const blankPayment = (fields: Partial<ScenarioPayment> & { date: IsoDate }): ScenarioPayment => ({
  id: crypto.randomUUID(),
  name: '',
  amount: 0,
  frequency: 'monthly',
  until: null,
  categoryId: null,
  isSalary: false,
  fromTarget: false,
  recurringId: null,
  ...fields,
});

/**
 * What stands in for one of the budget's schedules from a payment on: just the
 * same, until it's changed. A payment moved just once starts it from the day
 * it's usually due, as the ones after would otherwise move too, unless that's
 * in another month or gone by.
 */
export const standIn = (schedule: RecurringTransaction, { date, due }: PaymentChange, today: IsoDate): ScenarioPayment =>
  blankPayment({
    name: schedule.name,
    amount: schedule.amount ?? 0,
    frequency: schedule.frequency,
    date: schedule.frequency !== 'once' && monthOf(due) === monthOf(date) && due >= today ? due : date,
    until: dateBounds(schedule.query).to,
    categoryId: schedule.categoryId,
    isSalary: schedule.isSalary,
    recurringId: schedule.id,
  });

/**
 * A payment out of a category in a month.
 *
 * - `real`: one of the budget's schedules, as it is.
 * - `stopping`: one that's still there this month, but stops or changes later.
 * - `stopped`: one that isn't there any more.
 * - `own`: one the scenario adds, or puts in place of a schedule.
 */
export type CellPayment = { payments: PaymentChange[] } & (
  { kind: 'real' | 'stopping' | 'stopped'; schedule: RecurringTransaction } | { kind: 'own'; payment: ScenarioPayment }
);

/** The payments that make up a category's month, or with null, of those not in a category. */
export function cellPayments(
  base: Base,
  overlay: ScenarioOverlay,
  applied: readonly RecurringTransaction[],
  categoryId: string | null,
  month: Month,
): CellPayment[] {
  const known = new Set(base.budget.categories.map((category) => category.id));
  const here = (id: string | null) => (id !== null && known.has(id) ? id : null) === categoryId;
  const now = (id: string) => paymentsIn(applied.find((schedule) => schedule.id === id) as RecurringTransaction, month);
  const own = overlay.payments
    .filter((payment) => payment.amount < 0 && here(payment.categoryId))
    .map((payment) => ({ kind: 'own' as const, payment, payments: now(scenarioId(payment)) }))
    .filter(({ payments }) => payments.length > 0);
  const real = base.recurring
    .filter((schedule) => !isIncome(schedule) && here(schedule.categoryId))
    .flatMap((schedule): CellPayment[] => {
      const usual = paymentsIn(schedule, month);
      if (usual.length === 0) return [];
      if (!overlay.stopped.some((stop) => stop.recurringId === schedule.id)) return [{ kind: 'real', schedule, payments: usual }];
      const left = now(schedule.id);
      if (left.length > 0) return [{ kind: 'stopping', schedule, payments: left }];
      // What took its place this month is listed instead.
      return own.some(({ payment }) => payment.recurringId === schedule.id) ? [] : [{ kind: 'stopped', schedule, payments: usual }];
    });
  return [...real, ...own];
}
