import {
  INCOME_CATEGORY_ID,
  isCustom,
  repeatOf,
  TRANSFER_CATEGORY_ID,
  type Account,
  type Category,
  type Frequency,
  type NamedFrequency,
  type Split,
} from '@budget/core';

export const FREQUENCY_LABELS: Record<NamedFrequency, string> = {
  once: 'One-off',
  weekly: 'Weekly',
  fortnightly: 'Fortnightly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

/** How often a schedule repeats, such as "Monthly" or "Every 4 weeks". */
export function frequencyLabel(frequency: Frequency): string {
  if (!isCustom(frequency)) return FREQUENCY_LABELS[frequency];
  const { count, unit } = repeatOf(frequency);
  return count === 1 ? `Every ${unit.slice(0, -1)}` : `Every ${String(count)} ${unit}`;
}

/** A category's name; `transfer:<account>` names a transfer to or from that account. */
export function categoryName(categoryId: string | null, categories: Category[], accounts: Account[] = []): string {
  if (categoryId === null) return 'No category';
  if (categoryId.startsWith(`${TRANSFER_CATEGORY_ID}:`)) {
    const accountId = categoryId.slice(TRANSFER_CATEGORY_ID.length + 1);
    return `Transfer: ${accounts.find((account) => account.id === accountId)?.name ?? 'another account'}`;
  }
  if (categoryId === INCOME_CATEGORY_ID) return 'Ready to Assign';
  if (categoryId === TRANSFER_CATEGORY_ID) return 'Transfer between accounts';
  return categories.find((category) => category.id === categoryId)?.name ?? 'Unknown category';
}

/** What a split transaction's parts went to, such as "Food, Fun (Cinema)". */
export const splitNames = (splits: Split[], categories: Category[], accounts?: Account[]) =>
  splits
    .map(
      (part) =>
        categoryName(part.transferAccountId ? `${TRANSFER_CATEGORY_ID}:${part.transferAccountId}` : part.categoryId, categories, accounts) +
        (part.payee ? ` (${part.payee})` : ''),
    )
    .join(', ');
