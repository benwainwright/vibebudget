import { Loading } from '#src/components/Loading.tsx';
import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { SlimList } from '#src/components/SlimRow/SlimList.tsx';
import { PendingPanel } from './PendingPanel.tsx';
import { RecentRow } from './RecentRow.tsx';

import { useRecentTransactions } from './useRecentTransactions.ts';

import { TransactionDialog } from '#src/components/TransactionDialog/TransactionDialog.tsx';
import { recentKey } from '@budget/core';

import { Muted } from '#src/components/Muted.tsx';

export function RecentTransactions() {
  const { data, categories, hasFailed, accounts, actions, dialog, setDialog, closeDialog, pending, setPending } = useRecentTransactions();

  if (hasFailed) {
    return <LoadFailed what="your recent transactions" />;
  }
  if (!data || !categories.data) {
    return <Loading rows={3} />;
  }
  if (data.recent.length === 0) {
    return <Muted>No transactions yet.</Muted>;
  }
  const lists = { groups: categories.data.groups, categories: categories.data.categories, accounts };
  const row = { accounts, actions, setPending, setDialog, lists };
  return (
    <>
      <SlimList testId="recent">
        {data.recent.map((item) => (
          <RecentRow key={recentKey(item)} item={item} {...row} />
        ))}
      </SlimList>
      <TransactionDialog dialog={dialog} {...lists} onSplit={actions.split} onDialog={setDialog} onClose={closeDialog} />
      <PendingPanel pending={pending} setPending={setPending} actions={actions} lists={lists} />
    </>
  );
}
