import { setScenarioSnooze } from '@budget/core';
import { Snooze } from '#src/components/domain/targets/TargetEditor/Snooze.tsx';
import type { ScenarioTargetProperties } from './ScenarioTarget.tsx';

type SnoozeTargetProperties = Omit<ScenarioTargetProperties, 'onClose'>;

export function SnoozeTarget({ base, overlay, cell, month, onChange }: SnoozeTargetProperties) {
  const { id: categoryId, targetRule, targetSnoozed } = cell.line;
  return (
    targetRule && (
      <Snooze
        month={month}
        rule={targetRule}
        snoozed={targetSnoozed}
        onChange={(snoozed) => {
          onChange(setScenarioSnooze({ overlay, budget: base.budget, categoryId, month, snoozed }));
        }}
      />
    )
  );
}
