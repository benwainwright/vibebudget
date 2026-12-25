import type { ExpectedPayment } from '@budget/core';
import { categoryName } from '#src/lib/labels.ts';
import { useAccounts, useCategories } from '#src/queries/use-queries.ts';

export interface UpcomingCategory {
  readonly children: string;
  readonly title: string;
  readonly color?: 'blue';
}

export function useUpcomingPayments() {
  const categories = useCategories().data?.categories;
  const accounts = useAccounts().data;

  const categoryOf = ({ splits, usual }: Pick<ExpectedPayment, 'splits' | 'usual'>): UpcomingCategory | null => {
    if (!categories) {
      return null;
    }
    const nameOf = (categoryId: string) => categoryName({ categoryId, categories, accounts });
    if (splits.length > 0) {
      return { children: 'Split', title: splits.map((part) => nameOf(part.categoryId)).join(', ') };
    }
    if (usual.categoryId === null) {
      return null;
    }
    const name = nameOf(usual.categoryId);
    return { children: name, title: name, color: 'blue' };
  };

  return { categoryOf };
}
