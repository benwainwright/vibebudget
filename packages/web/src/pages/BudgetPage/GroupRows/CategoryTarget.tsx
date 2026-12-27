import { targetAsks } from '#src/budget/budget-groups.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { TargetEditor } from '#src/components/domain/targets/TargetEditor/TargetEditor.tsx';
import type { RowProperties } from './row-tools.ts';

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
      givenUp={category.targetGivenUp ?? 0}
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
      onAskAgain={() => {
        lineEdits.askAgain.mutate({ categoryId });
      }}
    />
  );
}
