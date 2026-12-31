import { isShortTarget, requirePresent, type Month, type RecurringTransaction, type TargetRule } from '@budget/core';
import { buildBlankPayment, buildStandIn, type Base, type CellPayment } from '#src/pages/ForecastPage/scenario/scenario.ts';
import type { EditedPayment } from '#src/pages/ForecastPage/ScenarioPaymentForm/ScenarioPaymentForm.tsx';

interface CellInput {
  base: Base;
  categoryId: string | null;
  month: Month;
  rule: TargetRule | null;
}

const getKindOf = ({ frequency }: Pick<RecurringTransaction, 'frequency'>) => (frequency === 'once' ? 'one-off' : 'recurring');

const findTargetFor = (rule: TargetRule | null) => rule && { rule, short: isShortTarget(rule) };

export function buildAddedPayment(kind: 'recurring' | 'one-off', { base, categoryId, month, rule }: CellInput): EditedPayment {
  const start = `${month}-01`;
  const date = start > base.today ? start : base.today;
  const payment = buildBlankPayment({ categoryId, date, frequency: kind === 'one-off' ? 'once' : 'monthly' });
  return { kind, payment, replaces: null, month, target: findTargetFor(rule) };
}

export function buildChangedPayment(item: CellPayment, { base, month, rule }: CellInput): EditedPayment {
  if (item.kind === 'own') {
    const { payment } = item;
    const replaces = base.recurring.find((schedule) => schedule.id === payment.recurringId) ?? null;
    return { kind: getKindOf(payment), payment, replaces, month, target: payment.recurringId === null ? findTargetFor(rule) : null };
  }
  const { schedule, payments } = item;
  const payment = buildStandIn({ schedule, paymentChange: requirePresent(payments[0]), today: base.today });
  return { kind: getKindOf(schedule), payment, replaces: schedule, month, target: null };
}
