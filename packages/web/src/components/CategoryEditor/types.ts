import type { Category, CategoryGroup } from '@budget/core';
import type { CategoriesData } from '#src/budget/arrange-budget.ts';
import type { CategoryEdits } from '#src/budget/useCategoryEdits.ts';

export type Editing =
  | { kind: 'category'; category: Category; isDeleting?: boolean }
  | { kind: 'group'; group: CategoryGroup; isDeleting?: boolean }
  | { kind: 'new-category'; group: CategoryGroup }
  | { kind: 'new-group' }
  | { kind: 'hidden' };

export interface FormProperties {
  readonly data: CategoriesData;
  readonly edits: CategoryEdits;
  readonly onClose: () => void;
}
