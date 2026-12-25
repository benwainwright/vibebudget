import type { Category, CategoryGroup } from '@budget/core';
import type { CategoriesData } from '../../budget/arrange-budget.ts';
import type { CategoryEdits } from '../../budget/useCategoryEdits.ts';

export type Editing =
  | { kind: 'category'; category: Category }
  | { kind: 'group'; group: CategoryGroup }
  | { kind: 'new-category'; group: CategoryGroup }
  | { kind: 'new-group' }
  | { kind: 'hidden' };

export interface FormProperties {
  readonly data: CategoriesData;
  readonly edits: CategoryEdits;
  readonly onClose: () => void;
}
