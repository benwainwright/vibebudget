import styles from './RecentTransactions.module.css';
import { type CategoryGroup, type Category, type Account, isPending } from '@budget/core';
import { CategoryPill } from './CategoryPill.tsx';
import { Muted } from '#src/components/Muted.tsx';
import { ClockCircleOutlined } from '@ant-design/icons';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentCategoryProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'accounts'> {
  readonly item:
    | {
        id: string;
        accountId: string;
        date: string;
        amount: number;
        payee: string;
        originalPayee?: string;
        memo: string;
        memoByHand: boolean;
        note: string;
        tags: string[];
        categoryId: string | null;
        categoryByHand: boolean;
        source: 'bank' | 'manual';
        recurringId: string | null;
        splits: { categoryId: string; amount: number; payee: string; transferAccountId: string | null }[];
        transferAccountId: string | null;
        balance?: number;
        awaitingBank?: boolean;
        pendingImportId?: string;
      }
    | {
        accountId: string;
        importId: string;
        date: string;
        amount: number;
        payee: string;
        originalPayee?: string;
        memo: string;
        categoryId: string | null;
        transferAccountId: string | null;
        chosen: boolean;
        recurringId: string | null;
        typedId?: string;
      };
  readonly lists: { readonly groups: CategoryGroup[]; readonly categories: Category[]; readonly accounts: Account[] | undefined };
}

export function RecentCategory({ accounts, item, lists }: Readonly<RecentCategoryProperties>) {
  return (
    <span className={styles['recentCategory']}>
      <CategoryPill item={item} categories={lists.categories} accounts={accounts} />
      {isPending(item) && (
        <Muted small>
          <span className={styles['recentPendingWord']}>Pending</span>
          <ClockCircleOutlined className={styles['recentPendingIcon']} title="Pending" aria-label="Pending" />
        </Muted>
      )}
    </span>
  );
}
