import { requirePresent, buildScenarioMonth, findScenarioTargetIn } from '@budget/core';
import { useState } from 'react';
import { listCellPayments, type CellPayment } from '#src/pages/ForecastPage/scenario/scenario.ts';
import type { EditedPayment } from '#src/pages/ForecastPage/ScenarioPaymentForm/ScenarioPaymentForm.tsx';
import { buildAddedPayment, buildChangedPayment } from './edited-payment.ts';
import type { ScenarioCellProperties } from './ScenarioCell.tsx';

export function useScenarioCell({ base, overlay, applied, categoryId, month }: Omit<ScenarioCellProperties, 'onChange'>) {
  const [target, setTarget] = useState(false);
  const [edited, setEdited] = useState<EditedPayment | null>(null);
  const planned = buildScenarioMonth({ base, overlay, month, today: base.today });
  const cell = categoryId === null ? null : requirePresent(planned.cells.get(categoryId));
  const rule = cell?.line.targetRule ?? null;
  const own = categoryId === null ? null : findScenarioTargetIn({ overlay, categoryId, month });
  const list = listCellPayments({ base, overlay, applied, categoryId, month });
  const here = { base, categoryId, month, rule };
  const editing = {
    edited,
    add: (kind: 'recurring' | 'one-off') => {
      setEdited(buildAddedPayment(kind, here));
    },
    edit: (item: CellPayment) => {
      setEdited(buildChangedPayment(item, here));
    },
    stopEditing: () => {
      setEdited(null);
    },
  };
  return { target, setTarget, ...editing, need: cell ? cell.need : planned.other, cell, rule, own, list };
}
