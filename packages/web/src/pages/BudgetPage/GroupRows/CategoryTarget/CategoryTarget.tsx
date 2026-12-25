import { targetAsks } from '../../../../budget/budget-groups.ts';
import { isUnsaved } from '../../../../cache/temporary-id.ts';
import { TargetEditor } from '../../../../components/TargetEditor/TargetEditor.tsx';
import type { RowProperties } from '../row-tools.ts';

export function CategoryTarget({ category, tools: { month, lineEdits } }: RowProperties) {
  const categoryId = category.id;
  return (
    <TargetEditor
      name={category.name}
      month={month}
      rule={category.targetRule}
      need={targetAsks(category)}
      funded={category.targetFunded}
      setHere={category.targetSetHere}
      before={category.targetBefore ?? null}
      snoozed={category.targetSnoozed}
      disabled={isUnsaved(categoryId)}
      onSave={(rule) => {
        lineEdits.setTarget.mutate({ categoryId, rule });
      }}
      onReset={(before) => {
        lineEdits.resetTarget.mutate({ categoryId, before });
      }}
      onSnooze={(snoozed) => {
        lineEdits.snooze.mutate({ categoryId, snoozed });
      }}
    />
  );
}
