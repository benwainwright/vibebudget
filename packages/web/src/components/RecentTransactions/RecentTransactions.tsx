import styles from './RecentTransactions.module.css';
import { PendingPanel } from './PendingPanel.tsx';
import { RecentRow } from './RecentRow.tsx';

import { useRecentTransactions } from './useRecentTransactions.ts';

import { TransactionDialog } from '../TransactionDialog/TransactionDialog.tsx';
import { recentKey } from '@budget/core';
import { Alert, Skeleton } from 'antd';
import { Muted } from '../Muted.tsx';

export function RecentTransactions() {
  const { data, categories, accounts, actions, dialog, setDialog, pending, setPending } = useRecentTransactions();

  if (categories.error) return <Alert type="error" title={categories.error.message} />;
  if (!data || !categories.data) return <Skeleton active paragraph={{ rows: 3 }} />;
  if (data.recent.length === 0) return <Muted>No transactions yet.</Muted>;
  const lists = { groups: categories.data.groups, categories: categories.data.categories, accounts };
  return (
    <>
      <div className={styles['recentList']} data-testid="recent">
        {data.recent.map((item) => (
          <RecentRow key={recentKey(item)} accounts={accounts} setPending={setPending} setDialog={setDialog} item={item} lists={lists} />
        ))}
      </div>
      <TransactionDialog
        dialog={dialog}
        {...lists}
        onSplit={actions.split}
        onDialog={setDialog}
        onClose={() => {
          setDialog(null);
        }}
      />
      <PendingPanel pending={pending} setPending={setPending} actions={actions} lists={lists} />
    </>
  );
}
