import { scenarioTargetIn, type TargetRule, setScenarioTarget, isShortTarget } from '@budget/core';
import { useState } from 'react';
import { type ScenarioTargetProperties } from './ScenarioTarget.tsx';

export function useScenarioTarget({
  overlay,
  cell: { line },
  month,
  onChange,
}: Pick<ScenarioTargetProperties, 'overlay' | 'cell' | 'month' | 'onChange'>) {
  const own = scenarioTargetIn({ overlay, categoryId: line.id, month });
  const [just, setJust] = useState(own?.until === month);
  const save = (rule: TargetRule | { amount: null }) => {
    onChange(
      setScenarioTarget(overlay, {
        ...(line.targetRule ?? {
          kind: 'monthly',
          mode: 'refill',
          dueDate: null,
          repeat: true,
          every: 1,
          unit: 'month',
        }),
        ...rule,
        categoryId: line.id,
        month,
        until: just && rule.amount !== null && isShortTarget(rule) ? month : null,
      }),
    );
  };
  const isSetHere = own?.month === month;
  const remove = line.targetRule
    ? () => {
        save({ amount: null });
      }
    : undefined;
  return { isSetHere, just, setJust, save, remove };
}
