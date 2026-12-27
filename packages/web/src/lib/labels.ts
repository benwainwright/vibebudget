import {
  type NamedFrequency,
  type Frequency,
  isCustom,
  valueFor,
  repeatOf,
  type Category,
  type Account,
  TRANSFER_CATEGORY_ID,
  INCOME_CATEGORY_ID,
  type Split,
  hasText,
} from '@budget/core';

export const FREQUENCY_LABELS: Record<NamedFrequency, string> = {
  once: 'One-off',
  weekly: 'Weekly',
  fortnightly: 'Fortnightly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

export function frequencyLabel(frequency: Frequency): string {
  if (!isCustom(frequency)) {
    return valueFor(FREQUENCY_LABELS, frequency);
  }
  const { count, unit } = repeatOf(frequency);
  return count === 1 ? `Every ${unit.slice(0, -1)}` : `Every ${String(count)} ${unit}`;
}

interface CategoryNameInput {
  categoryId: string | null;
  categories: readonly Pick<Category, 'id' | 'name'>[];
  accounts?: Account[] | undefined;
}

export function categoryName({ categoryId, categories, accounts = [] }: CategoryNameInput): string {
  if (categoryId === null) {
    return 'Uncategorised';
  }
  if (categoryId.startsWith(`${TRANSFER_CATEGORY_ID}:`)) {
    const accountId = categoryId.slice(TRANSFER_CATEGORY_ID.length + 1);
    return `Transfer: ${accounts.find((account) => account.id === accountId)?.name ?? 'another account'}`;
  }
  if (categoryId === INCOME_CATEGORY_ID) {
    return 'Ready to Assign';
  }
  if (categoryId === TRANSFER_CATEGORY_ID) {
    return 'Transfer between accounts';
  }
  return categories.find((category) => category.id === categoryId)?.name ?? 'Unknown category';
}

interface SplitNamesInput {
  splits: Split[];
  categories: Category[];
  accounts?: Account[] | undefined;
}

export const splitNames = ({ splits, categories, accounts }: SplitNamesInput) =>
  splits
    .map(
      (part) =>
        categoryName({
          categoryId: hasText(part.transferAccountId)
            ? `${TRANSFER_CATEGORY_ID}:${part.transferAccountId}`
            : part.categoryId,
          categories,
          accounts,
        }) + (part.payee ? ` (${part.payee})` : ''),
    )
    .join(', ');
