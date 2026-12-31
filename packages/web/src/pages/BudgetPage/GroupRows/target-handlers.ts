import type { BudgetCategoryLine } from '@budget/core';
import type { LineEdits } from '#src/budget/useLineEdits.ts';
import type { Properties as TargetEditorProperties } from '#src/components/domain/targets/TargetEditor/types.ts';

interface Targeted {
  readonly category: BudgetCategoryLine;
  readonly lineEdits: LineEdits;
}

type Handlers = Pick<TargetEditorProperties, 'onSave' | 'onDelete' | 'onReset' | 'onSnooze' | 'onAskAgain'>;

export const buildTargetHandlers = ({ category, lineEdits }: Targeted): Handlers => {
  const categoryId = category.id;
  return {
    onSave: (rule) => {
      lineEdits.setTarget.mutate({ categoryId, rule });
    },
    onDelete: () => {
      lineEdits.deleteTarget(category);
    },
    onReset: (before) => {
      lineEdits.resetTarget.mutate({ categoryId, before });
    },
    onSnooze: (snoozed) => {
      lineEdits.snooze.mutate({ categoryId, snoozed });
    },
    onAskAgain: () => {
      lineEdits.askAgain.mutate({ categoryId });
    },
  };
};
