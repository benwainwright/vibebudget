import {
  isShortTarget,
  required,
  type Month,
  type RecurringTransaction,
  type TargetRule,
} from '@budget/core';
import {
  blankPayment,
  standIn,
  type Base,
  type CellPayment,
} from '#src/pages/ForecastPage/scenario/scenario.ts';
import type { EditedPayment } from '#src/pages/ForecastPage/ScenarioPaymentForm/ScenarioPaymentForm.tsx';

interface CellInput {
  base: Base;
  categoryId: string | null;
  month: Month;
  rule: TargetRule | null;
}

const kindOf = ({ frequency }: Pick<RecurringTransaction, 'frequency'>) =>
  frequency === 'once' ? 'one-off' : 'recurring';

const targetFor = (rule: TargetRule | null) => rule && { rule, short: isShortTarget(rule) };

export function addedPayment(
  kind: 'recurring' | 'one-off',
  { base, categoryId, month, rule }: CellInput,
): EditedPayment {
  const start = `${month}-01`;
  const date = start > base.today ? start : base.today;
  const payment = blankPayment({
    categoryId,
    date,
    frequency: kind === 'one-off' ? 'once' : 'monthly',
  });
  return { kind, payment, replaces: null, month, target: targetFor(rule) };
}

export function changedPayment(item: CellPayment, { base, month, rule }: CellInput): EditedPayment {
  if (item.kind === 'own') {
    const { payment } = item;
    const replaces = base.recurring.find((schedule) => schedule.id === payment.recurringId) ?? null;
    return {
      kind: kindOf(payment),
      payment,
      replaces,
      month,
      target: payment.recurringId === null ? targetFor(rule) : null,
    };
  }
  const { schedule, payments } = item;
  const payment = standIn({ schedule, paymentChange: required(payments[0]), today: base.today });
  return { kind: kindOf(schedule), payment, replaces: schedule, month, target: null };
}
