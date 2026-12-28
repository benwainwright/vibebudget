import type { Category, Account, Transaction } from '@budget/core';
import { CategoryPill } from './CategoryPill.tsx';
import { PendingMark } from '#src/components/domain/transactions/SlimRow/PendingMark.tsx';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentCategoryProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'accounts'> {
  readonly item: Transaction;
  readonly lists: { readonly categories: Category[]; readonly accounts: Account[] | undefined };
}

export function RecentCategory({ accounts, item, lists }: Readonly<RecentCategoryProperties>) {
  return (
    <>
      <CategoryPill item={item} categories={lists.categories} accounts={accounts} />
      {item.pending === true && <PendingMark />}
    </>
  );
}
