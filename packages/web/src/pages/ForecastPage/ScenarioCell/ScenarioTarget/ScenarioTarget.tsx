import { formatMonth, type Month, type ScenarioCell as Cell } from '@budget/core';
import { SwitchField } from '#src/components/core/SwitchField.tsx';
import { TargetForm } from '#src/components/domain/targets/TargetEditor/TargetForm/TargetForm.tsx';
import type { Change } from '#src/pages/ForecastPage/ScenarioCell/ScenarioCell.tsx';
import { SnoozeTarget } from './SnoozeTarget.tsx';
import { useScenarioTarget } from './useScenarioTarget.ts';

export interface ScenarioTargetProperties extends Change {
  readonly cell: Cell;
  readonly month: Month;
  readonly onClose: () => void;
}

export function ScenarioTarget({
  base,
  overlay,
  cell,
  month,
  onClose,
  onChange,
}: ScenarioTargetProperties) {
  const { isSetHere, just, setJust, save, remove } = useScenarioTarget({
    overlay,
    cell,
    month,
    onChange,
  });
  const justThisMonth = (
    <SwitchField
      label={`Just ${formatMonth(month)}`}
      description="Then it goes back to what it was."
      checked={just}
      onChange={setJust}
    />
  );
  return (
    <>
      <SnoozeTarget base={base} overlay={overlay} cell={cell} month={month} onChange={onChange} />
      <TargetForm
        month={month}
        rule={cell.line.targetRule}
        setHere={isSetHere}
        extra={(short) => short && justThisMonth}
        onCancel={onClose}
        onDelete={remove}
        onSave={save}
      />
    </>
  );
}
