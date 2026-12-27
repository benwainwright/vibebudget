import {
  required,
  type IsoDate,
  type BudgetInput,
  type RecurringTransaction,
  type ScenarioPayment,
  type PaymentChange,
  monthOf,
  dateBounds,
  type ScenarioOverlay,
  type Month,
  paymentsIn,
  scenarioId,
} from '@budget/core';

export interface Base {
  today: IsoDate;
  budget: BudgetInput;
  recurring: RecurringTransaction[];
}

export const isIncome = (schedule: Pick<RecurringTransaction, 'amount' | 'isSalary'>) =>
  (schedule.amount ?? 0) > 0 || schedule.isSalary;

export const blankPayment = (
  fields: Partial<ScenarioPayment> & { date: IsoDate },
): ScenarioPayment => ({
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

interface StandInInput {
  schedule: RecurringTransaction;
  paymentChange: PaymentChange;
  today: IsoDate;
}

export const standIn = ({
  schedule,
  paymentChange: { date, due },
  today,
}: StandInInput): ScenarioPayment =>
  blankPayment({
    name: schedule.name,
    amount: schedule.amount ?? 0,
    frequency: schedule.frequency,
    date:
      schedule.frequency !== 'once' && monthOf(due) === monthOf(date) && due >= today ? due : date,
    until: dateBounds(schedule.query).to,
    categoryId: schedule.categoryId,
    isSalary: schedule.isSalary,
    recurringId: schedule.id,
  });

export type CellPayment = { payments: PaymentChange[] } & (
  | { kind: 'real' | 'stopping' | 'stopped'; schedule: RecurringTransaction }
  | { kind: 'own'; payment: ScenarioPayment }
);

interface CellPaymentsInput {
  base: Base;
  overlay: ScenarioOverlay;
  applied: readonly RecurringTransaction[];
  categoryId: string | null;
  month: Month;
}

export function cellPayments({
  base,
  overlay,
  applied,
  categoryId,
  month,
}: CellPaymentsInput): CellPayment[] {
  const known = new Set(base.budget.categories.map((category) => category.id));
  const isHere = (id: string | null) => (id !== null && known.has(id) ? id : null) === categoryId;
  const now = (id: string) =>
    paymentsIn(required(applied.find((schedule) => schedule.id === id)), month);
  const own = overlay.payments
    .filter((payment) => payment.amount < 0 && isHere(payment.categoryId))
    .map((payment) => ({ kind: 'own' as const, payment, payments: now(scenarioId(payment)) }))
    .filter(({ payments }) => payments.length > 0);
  const real = base.recurring
    .filter((schedule) => !isIncome(schedule) && isHere(schedule.categoryId))
    .flatMap((schedule): CellPayment[] => {
      const usual = paymentsIn(schedule, month);
      if (usual.length === 0) {
        return [];
      }
      if (overlay.stopped.every((stop) => stop.recurringId !== schedule.id)) {
        return [{ kind: 'real', schedule, payments: usual }];
      }
      const left = now(schedule.id);
      if (left.length > 0) {
        return [{ kind: 'stopping', schedule, payments: left }];
      }
      return own.some(({ payment }) => payment.recurringId === schedule.id)
        ? []
        : [{ kind: 'stopped', schedule, payments: usual }];
    });
  return [...real, ...own];
}
