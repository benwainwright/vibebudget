import { TRANSFER_CATEGORY_ID, type Account, type Category, type Transaction } from '@budget/core';
import { categoryName } from '../../lib/labels.ts';
import { useCategoryExplanation } from '../../queries/use-queries.ts';

export interface WhyCategoryProperties {
  readonly transaction: Transaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

export function useWhyCategory({ transaction, categories, accounts }: WhyCategoryProperties) {
  const { error, data: why } = useCategoryExplanation(transaction.id);
  const name = (categoryId: string | null, transferAccountId: string | null = null) =>
    categoryName({
      categoryId: categoryId === TRANSFER_CATEGORY_ID && transferAccountId ? `${TRANSFER_CATEGORY_ID}:${transferAccountId}` : categoryId,
      categories,
      accounts,
    });
  return { error, why, name };
}
