import { required, scenarioMonth, scenarioTargetIn } from '@budget/core';
import { useState } from 'react';
import { cellPayments, type CellPayment } from '#src/pages/ForecastPage/scenario/scenario.ts';
import type { EditedPayment } from '#src/pages/ForecastPage/ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { addedPayment, changedPayment } from './edited-payment.ts';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';

export function useScenarioCell({
  base,
  overlay,
  applied,
  categoryId,
  month,
}: Omit<ScenarioCellProperties, 'onChange'>) {
  const [target, setTarget] = useState(false);
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const planned = scenarioMonth({ base, overlay, month, today: base.today });
  const cell = categoryId === null ? null : required(planned.cells.get(categoryId));
  const rule = cell?.line.targetRule ?? null;
  const own = categoryId === null ? null : scenarioTargetIn({ overlay, categoryId, month });
  const list = cellPayments({ base, overlay, applied, categoryId, month });
  const here = { base, categoryId, month, rule };
  const editing = {
    edited,
    add: (kind: 'recurring' | 'one-off') => {
      setEdited(addedPayment(kind, here));
    },
    edit: (item: CellPayment) => {
      setEdited(changedPayment(item, here));
    },
    stopEditing: () => {
      setEdited(null);
    },
  };
  return {
    target,
    setTarget,
    ...editing,
    need: cell ? cell.need : planned.other,
    cell,
    rule,
    own,
    list,
  };
}
