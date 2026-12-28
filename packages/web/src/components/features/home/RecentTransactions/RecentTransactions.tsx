import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { SlimList } from '#src/components/domain/transactions/SlimRow/SlimList.tsx';
import { RecentRow } from './RecentRow.tsx';

import { useRecentTransactions } from './useRecentTransactions.ts';

import { TransactionDialog } from '#src/components/domain/transactions/TransactionDialog/TransactionDialog.tsx';
import { Muted } from '#src/components/core/Muted.tsx';

export function RecentTransactions() {
  const { data, categories, hasFailed, accounts, actions, dialog, setDialog, closeDialog } = useRecentTransactions();

  if (hasFailed) {
    return <LoadFailed what="your recent transactions" />;
  }
  if (!data || !categories.data) {
    return <Loading rows={3} />;
  }
  if (data.recent.length === 0) {
    return <Muted>No transactions yet.</Muted>;
  }
  const lists = { categories: categories.data.categories, accounts };
  const row = { accounts, actions, setDialog, lists };
  return (
    <>
      <SlimList testId="recent">
        {data.recent.map((item) => (
          <RecentRow key={item.id} item={item} {...row} />
        ))}
      </SlimList>
      <TransactionDialog dialog={dialog} {...lists} onSplit={actions.split} onDialog={setDialog} onClose={closeDialog} />
    </>
  );
}
