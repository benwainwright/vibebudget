import styles from './RecentTransactions.module.css';
import type { CategoryGroup, Category, Account } from '@budget/core';
import { RecentDate } from './RecentDate.tsx';
import { Link } from 'react-router';
import { searchLink, clause } from '#src/lib/search-link.ts';
import { RecentCategory } from './RecentCategory.tsx';
import { RecentEdit } from './RecentEdit.tsx';
import { Amount } from '#src/components/Amount.tsx';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentRowProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'accounts' | 'setPending' | 'setDialog'> {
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

export function RecentRow({ accounts, setPending, setDialog, item, lists }: Readonly<RecentRowProperties>) {
  return (
    <div className={styles['recentRow']} data-testid={`recent-${item.payee}`}>
      <RecentDate date={item.date} />
      <Link className={styles['recentPayee']} to={searchLink(clause('payee', item.payee))} title={item.payee}>
        {item.payee}
      </Link>
      <RecentCategory accounts={accounts} item={item} lists={lists} />
      <RecentEdit setPending={setPending} setDialog={setDialog} item={item} />
      <span className={styles['recentAmount']}>
        <Amount value={item.amount} />
      </span>
    </div>
  );
}
