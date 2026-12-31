import { findTargetAsks } from '#src/budget/budget-groups.ts';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { TargetEditor } from '#src/components/domain/targets/TargetEditor/TargetEditor.tsx';
import { buildTargetHandlers } from './target-handlers.ts';
import type { RowProperties } from './row-tools.ts';

export function CategoryTarget({ category, tools: { month, lineEdits } }: RowProperties) {
  return (
    <TargetEditor
      name={category.name}
      month={month}
      rule={category.targetRule}
      need={findTargetAsks(category)}
      funded={category.targetFunded}
      setHere={category.targetSetHere}
      before={category.targetBefore ?? null}
      snoozed={category.targetSnoozed}
      givenUp={category.targetGivenUp ?? 0}
      disabled={isUnsaved(category.id)}
      {...buildTargetHandlers({ category, lineEdits })}
    />
  );
}
