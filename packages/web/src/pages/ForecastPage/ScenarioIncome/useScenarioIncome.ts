import { useState } from 'react';
import type { EditedPayment } from '#src/pages/ForecastPage/ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import {
  requirePresent,
  addMonths,
  getMonthOf,
  listMonths,
  buildScenarioId,
  type PaymentChange,
  type RecurringTransaction,
  type ScenarioOverlay,
} from '@budget/core';
import { isIncome } from '#src/pages/ForecastPage/scenario/scenario.ts';
import { findNextIn } from '#src/pages/ForecastPage/scenario/next-in.ts';
import type { ScenarioIncomeProperties } from './ScenarioIncome.tsx';

export interface ComingIncome {
  schedule: RecurringTransaction;
  next: PaymentChange;
  stop: ScenarioOverlay['stopped'][number] | undefined;
  isLeft: boolean;
}

const AHEAD_MONTHS = 60;

export function useScenarioIncome({ base, overlay, applied }: Pick<ScenarioIncomeProperties, 'base' | 'overlay' | 'applied'>) {
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const { today } = base;
  const months = listMonths(getMonthOf(today), addMonths(getMonthOf(today), AHEAD_MONTHS));
  const edit = (fields: Pick<EditedPayment, 'payment' | 'replaces'>) => {
    setEdited({ kind: 'income', month: null, target: null, ...fields });
  };
  const findComingFrom = (id: string) => findNextIn({ schedule: requirePresent(applied.find((each) => each.id === id)), months, today });
  const real = base.recurring.filter(isIncome).flatMap((schedule): ComingIncome[] => {
    const next = findNextIn({ schedule, months, today });
    if (!next) {
      return [];
    }
    const isLeft = findComingFrom(schedule.id) !== null;
    const isReplaced = overlay.payments.some((payment) => payment.recurringId === schedule.id);
    const stop = overlay.stopped.find((each) => each.recurringId === schedule.id);
    return isReplaced && !isLeft ? [] : [{ schedule, next, stop, isLeft }];
  });
  const own = overlay.payments
    .filter((payment) => payment.amount > 0)
    .map((payment) => ({ payment, next: findComingFrom(buildScenarioId(payment)) }));
  const stopEditing = () => {
    setEdited(null);
  };
  return { edited, stopEditing, today, edit, real, own };
}
