import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Account, type Category, type Frequency } from '@budget/core';

export const FREQUENCY_LABELS: Record<Frequency, string> = {
  once: 'One-off',
  weekly: 'Weekly',
  fortnightly: 'Fortnightly',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  yearly: 'Yearly',
};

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

/** Moves an item one place up or down, for the reorder buttons. */
export function moved<T>(items: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...items];
  const [item] = next.splice(index, 1) as [T];
  next.splice(index + by, 0, item);
  return next;
}

/** The first problem the API's own schema finds in a form, so mistakes show before anything is sent. */
export function firstProblem(result: { success: boolean; error?: { issues: { message: string }[] } }): string | null {
  return result.success ? null : (result.error as { issues: { message: string }[] }).issues[0]!.message;
}
