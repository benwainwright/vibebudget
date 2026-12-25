import { useState } from 'react';
import { type EditedPayment } from '../ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { monthRange, monthOf, addMonths, type RecurringTransaction } from '@budget/core';
import { isIncome } from '../scenario/scenario.ts';
import { nextIn } from '../scenario/next-in.ts';
import { type ScenarioIncomeProperties } from './ScenarioIncome.tsx';

const AHEAD_MONTHS = 60;

export function useScenarioIncome({ base, overlay, applied }: Pick<ScenarioIncomeProperties, 'base' | 'overlay' | 'applied'>) {
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const { today } = base;
  const months = monthRange(monthOf(today), addMonths(monthOf(today), AHEAD_MONTHS));
  const edit = (fields: Pick<EditedPayment, 'payment' | 'replaces'>) => {
    setEdited({ kind: 'income', month: null, target: null, ...fields });
  };
  const real = base.recurring.filter(isIncome).flatMap((schedule) => {
    const next = nextIn({ schedule, months, today });
    if (!next) return [];
    const stop = overlay.stopped.find((each) => each.recurringId === schedule.id);
    const left = nextIn({ schedule: applied.find((each) => each.id === schedule.id) as RecurringTransaction, months, today });
    const isReplaced = overlay.payments.some((payment) => payment.recurringId === schedule.id);
    return isReplaced && !left ? [] : [{ schedule, next, stop, left }];
  });
  const own = overlay.payments.filter((payment) => payment.amount > 0);
  return { edited, setEdited, today, months, edit, real, own };
}
