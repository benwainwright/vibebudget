import type { BudgetCategoryLine, Category, Month } from '@budget/core';
import type { LineEdits } from '../../../budget/useLineEdits.ts';
import type { Editing } from '../../../components/CategoryEditor/types.ts';

export interface RowTools {
  readonly month: Month;
  readonly isFixed: boolean;
  readonly lineEdits: LineEdits;
  readonly ticked: ReadonlySet<string>;
  readonly onTick: (ids: readonly string[], isOn: boolean) => void;
  readonly onEdit: (editing: Editing) => void;
  readonly savedCategory: (id: string) => Category | undefined;
}

export interface RowProperties {
  readonly category: BudgetCategoryLine;
  readonly tools: RowTools;
}
