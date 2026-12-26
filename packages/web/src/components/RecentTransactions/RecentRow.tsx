import { type CategoryGroup, type Category, type Account, isPending } from '@budget/core';
import { SettleButton } from '#src/components/SettleButton.tsx';
import { SlimRow } from '#src/components/SlimRow/SlimRow.tsx';
import { searchLink, clause } from '#src/lib/search-link.ts';
import { RecentCategory } from './RecentCategory.tsx';
import { RecentEdit } from './RecentEdit.tsx';
import { Amount } from '#src/components/Amount.tsx';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentRowProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'accounts' | 'actions' | 'setPending' | 'setDialog'> {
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

export function RecentRow({ accounts, actions, setPending, setDialog, item, lists }: Readonly<RecentRowProperties>) {
  return (
    <SlimRow
      testId={`recent-${item.payee}`}
      date={item.date}
      name={item.payee}
      to={searchLink(clause('payee', item.payee))}
      category={<RecentCategory accounts={accounts} item={item} lists={lists} />}
      edit={
        <>
          {isPending(item) && <SettleButton className="row-action" payment={item} onSettle={actions.settle} />}
          <RecentEdit setPending={setPending} setDialog={setDialog} item={item} />
        </>
      }
      amount={<Amount value={item.amount} />}
    />
  );
}
