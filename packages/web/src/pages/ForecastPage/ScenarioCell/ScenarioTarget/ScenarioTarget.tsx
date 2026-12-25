import type { Change } from '../ScenarioCell.tsx';
import { type ScenarioCell as Cell, type Month, setScenarioSnooze, formatMonth } from '@budget/core';

import { Snooze } from '../../../../components/TargetEditor/Snooze/Snooze.tsx';
import { TargetForm } from '../../../../components/TargetEditor/TargetForm/TargetForm.tsx';
import { SwitchField } from '../../../../components/SwitchField/SwitchField.tsx';
import { useScenarioTarget } from './useScenarioTarget.ts';

export interface ScenarioTargetProperties extends Change {
  readonly cell: Cell;
  readonly month: Month;
  readonly onClose: () => void;
}

export function ScenarioTarget({ base, overlay, cell, month, onClose, onChange }: ScenarioTargetProperties) {
  const { own, just, setJust, save } = useScenarioTarget({ overlay, cell, month, onChange });
  const { line } = cell;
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
