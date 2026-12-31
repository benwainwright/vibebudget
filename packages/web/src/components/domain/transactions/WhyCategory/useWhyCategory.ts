import { TRANSFER_CATEGORY_ID, hasText, type Account, type Category, type CategoryExplanation, type Transaction } from '@budget/core';
import { findLoadError } from '#src/lib/find-load-error.ts';
import { getCategoryName, splitNames } from '#src/lib/labels.ts';
import { useCategoryExplanation } from '#src/queries/use-queries.ts';
import { getReasonFor } from './reason.ts';
import { listStepsOf, type NameCategory } from './steps.ts';

export interface WhyCategoryProperties {
  readonly transaction: Transaction;
  readonly categories: Category[];
  readonly accounts: Account[] | undefined;
}

const createNaming =
  ({ categories, accounts }: Pick<WhyCategoryProperties, 'categories' | 'accounts'>): NameCategory =>
  (categoryId, transferAccountId = null) =>
    getCategoryName({
      categoryId:
        categoryId === TRANSFER_CATEGORY_ID && hasText(transferAccountId) ? `${TRANSFER_CATEGORY_ID}:${transferAccountId}` : categoryId,
      categories,
      accounts,
    });

function buildExplanation(why: CategoryExplanation, { transaction, categories, accounts }: WhyCategoryProperties) {
  const name = createNaming({ categories, accounts });
  return {
    category:
      why.source === 'split'
        ? `Split: ${splitNames({ splits: transaction.splits, categories, accounts })}`
        : name(why.categoryId, transaction.transferAccountId),
    reason: getReasonFor({ why, transaction, name, accounts }),
    steps: listStepsOf({ why, transaction, name }),
  };
}

export function useWhyCategory(properties: WhyCategoryProperties) {
  const explanation = useCategoryExplanation(properties.transaction.id);
  return { error: findLoadError(explanation), shown: explanation.data && buildExplanation(explanation.data, properties) };
}
