import { type CategoryGroup, type Category, type Account, isPending, type PendingTransaction, type Transaction } from '@budget/core';
import { CategoryPill } from './CategoryPill.tsx';
import { PendingMark } from '#src/components/SlimRow/PendingMark.tsx';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentCategoryProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'accounts'> {
  readonly item: Transaction | PendingTransaction;
  readonly lists: { readonly groups: CategoryGroup[]; readonly categories: Category[]; readonly accounts: Account[] | undefined };
}

export function RecentCategory({ accounts, item, lists }: Readonly<RecentCategoryProperties>) {
  return (
    <>
      <CategoryPill item={item} categories={lists.categories} accounts={accounts} />
      {isPending(item) && <PendingMark />}
    </>
  );
}
