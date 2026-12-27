import {
  TRANSFER_CATEGORY_ID,
  hasText,
  type Account,
  type Category,
  type CategoryExplanation,
  type Transaction,
} from '@budget/core';
import { categoryName, splitNames } from '#src/lib/labels.ts';
import { useCategoryExplanation } from '#src/queries/use-queries.ts';
import { reasonFor } from './reason.ts';
import { stepsOf, type NameCategory } from './steps.ts';

export interface WhyCategoryProperties {
  readonly transaction: Transaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

const naming =
  ({
    categories,
    accounts,
  }: Pick<WhyCategoryProperties, 'categories' | 'accounts'>): NameCategory =>
  (categoryId, transferAccountId = null) =>
    categoryName({
      categoryId:
        categoryId === TRANSFER_CATEGORY_ID && hasText(transferAccountId)
          ? `${TRANSFER_CATEGORY_ID}:${transferAccountId}`
          : categoryId,
      categories,
      accounts,
    });

function explained(
  why: CategoryExplanation,
  { transaction, categories, accounts }: WhyCategoryProperties,
) {
  const name = naming({ categories, accounts });
  return {
    category:
      why.source === 'split'
        ? `Split: ${splitNames({ splits: transaction.splits, categories, accounts })}`
        : name(why.categoryId, transaction.transferAccountId),
    reason: reasonFor({ why, transaction, name, accounts }),
    steps: stepsOf({ why, transaction, name }),
  };
}

export function useWhyCategory(properties: WhyCategoryProperties) {
  const { error, data: why } = useCategoryExplanation(properties.transaction.id);
  return { error, shown: why && explained(why, properties) };
}
