import type { Account, Category, CategoryGroup } from '@budget/core';

export interface CategorySelectProperties {
  readonly label: string;
  readonly value: string | null;
  readonly groups: CategoryGroup[];
  readonly categories: Category[];
  readonly onChange: (categoryId: string | null) => void;
  readonly transferAccounts?: Account[] | undefined;
}
