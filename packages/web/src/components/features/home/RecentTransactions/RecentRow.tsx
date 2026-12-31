import type { Category, Account, Transaction } from '@budget/core';
import { SettleButton } from '#src/components/domain/transactions/SettleButton.tsx';
import { SlimRow } from '#src/components/domain/transactions/SlimRow/SlimRow.tsx';
import { searchLink, getClause } from '#src/lib/search-link.ts';
import { RecentCategory } from './RecentCategory.tsx';
import { RecentEdit } from './RecentEdit.tsx';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import type { useRecentTransactions } from './useRecentTransactions.ts';

interface RecentRowProperties extends Pick<ReturnType<typeof useRecentTransactions>, 'accounts' | 'actions' | 'setDialog'> {
  readonly item: Transaction;
  readonly lists: { readonly categories: Category[]; readonly accounts: Account[] | undefined };
}

export function RecentRow({ accounts, actions, setDialog, item, lists }: Readonly<RecentRowProperties>) {
  return (
    <li>
      <SlimRow
        testId={`recent-${item.payee}`}
        date={item.date}
        name={item.payee}
        to={searchLink(getClause('payee', item.payee))}
        category={<RecentCategory accounts={accounts} item={item} lists={lists} />}
        edit={
          <>
            {item.pending === true && <SettleButton className="row-action" payment={item} onSettle={actions.settle} />}
            <RecentEdit setDialog={setDialog} item={item} />
          </>
        }
        amount={<Amount value={item.amount} />}
      />
    </li>
  );
}
