import type { ExpectedPayment } from '@budget/core';
import { getCategoryName } from '#src/lib/labels.ts';
import { useAccounts, useCategories } from '#src/queries/use-queries.ts';

export interface UpcomingCategory {
  readonly name: string;
  readonly parts?: string;
}

export function useUpcomingPayments() {
  const categories = useCategories().data?.categories;
  const accounts = useAccounts().data;

  const findCategoryOf = ({ splits, usual }: Pick<ExpectedPayment, 'splits' | 'usual'>): UpcomingCategory | null => {
    if (!categories) {
      return null;
    }
    const nameOf = (categoryId: string) => getCategoryName({ categoryId, categories, accounts });
    if (splits.length > 0) {
      return { name: 'Split', parts: splits.map((part) => nameOf(part.categoryId)).join(', ') };
    }
    if (usual.categoryId === null) {
      return null;
    }
    return { name: nameOf(usual.categoryId) };
  };

  return { categoryOf: findCategoryOf };
}
