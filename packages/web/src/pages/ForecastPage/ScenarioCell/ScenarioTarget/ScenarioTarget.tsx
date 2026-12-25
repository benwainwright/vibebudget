import type { Change } from '../ScenarioCell.tsx';
import {
  type ScenarioCell as Cell,
  type Month,
  scenarioTargetIn,
  type TargetRule,
  setScenarioTarget,
  isShortTarget,
  setScenarioSnooze,
  formatMonth,
} from '@budget/core';
import { useState } from 'react';
import { Snooze } from '../../../../components/TargetEditor/Snooze/Snooze.tsx';
import { TargetForm } from '../../../../components/TargetEditor/TargetForm/TargetForm.tsx';
import { SwitchField } from '../../../../components/SwitchField/SwitchField.tsx';

export function ScenarioTarget({
  base,
  overlay,
  cell: { line },
  month,
  onClose,
  onChange,
}: Change & { cell: Cell; month: Month; onClose: () => void }) {
  const own = scenarioTargetIn({ overlay, categoryId: line.id, month });
  const [just, setJust] = useState(own?.until === month);
  const save = (rule: TargetRule | { amount: null }) => {
    onChange(
      setScenarioTarget(overlay, {
        ...(line.targetRule ?? { kind: 'monthly', mode: 'refill', dueDate: null, repeat: true, every: 1, unit: 'month' }),
        ...rule,
        categoryId: line.id,
        month,
        until: rule.amount !== null && just && isShortTarget(rule) ? month : null,
      }),
    );
  };
  return (
    <>
      {line.targetRule && (
        <Snooze
          month={month}
          rule={line.targetRule}
          snoozed={line.targetSnoozed}
          onChange={(snoozed) => {
            onChange(setScenarioSnooze({ overlay, budget: base.budget, categoryId: line.id, month, snoozed }));
          }}
        />
      )}
      <TargetForm
        month={month}
        rule={line.targetRule}
        setHere={own?.month === month}
        extra={(short) =>
          short && (
            <SwitchField
              label={`Just ${formatMonth(month)}`}
              description="Then it goes back to what it was."
              checked={just}
              onChange={setJust}
            />
          )
        }
        onCancel={onClose}
        onDelete={
          line.targetRule
            ? () => {
                save({ amount: null });
              }
            : undefined
        }
        onSave={save}
      />
    </>
  );
}
