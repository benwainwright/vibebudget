import { useState } from 'react';
import { type EditedPayment } from '../ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { scenarioMonth, type ScenarioCell as Cell, scenarioTargetIn, isShortTarget } from '@budget/core';
import { cellPayments, blankPayment, type CellPayment, standIn } from '../scenario/scenario.ts';
import { type ScenarioCellProperties } from './ScenarioCell.tsx';

export function useScenarioCell({
  base,
  overlay,
  applied,
  categoryId,
  month,
}: Pick<ScenarioCellProperties, 'base' | 'overlay' | 'applied' | 'categoryId' | 'month'>) {
  const [target, setTarget] = useState(false);
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const planned = scenarioMonth({ base, overlay, month, today: base.today });
  const cell = categoryId === null ? null : (planned.cells.get(categoryId) as Cell);
  const rule = cell?.line.targetRule ?? null;
  const own = categoryId === null ? null : scenarioTargetIn({ overlay, categoryId, month });
  const list = cellPayments({ base, overlay, applied, categoryId, month });
  const first = `${month}-01` > base.today ? `${month}-01` : base.today;
  const add = (kind: 'recurring' | 'one-off') => {
    setEdited({
      kind,
      payment: blankPayment({ categoryId, date: first, frequency: kind === 'one-off' ? 'once' : 'monthly' }),
      replaces: null,
      month,
      target: rule && { rule, short: isShortTarget(rule) },
    });
  };
  const edit = (item: CellPayment) => {
    if (item.kind === 'own') {
      const { payment } = item;
      setEdited({
        kind: payment.frequency === 'once' ? 'one-off' : 'recurring',
        payment,
        replaces: base.recurring.find((schedule) => schedule.id === payment.recurringId) ?? null,
        month,
        target: payment.recurringId === null && rule ? { rule, short: isShortTarget(rule) } : null,
      });
    } else {
      const { schedule, payments } = item;
      setEdited({
        kind: schedule.frequency === 'once' ? 'one-off' : 'recurring',
        payment: standIn({ schedule, paymentChange: payments[0]!, today: base.today }),
        replaces: schedule,
        month,
        target: null,
      });
    }
  };
  return { target, setTarget, edited, setEdited, planned, cell, rule, own, list, add, edit };
}
