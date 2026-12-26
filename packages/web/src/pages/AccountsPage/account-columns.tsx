import type { Account } from '@budget/core';
import type { TableProps } from 'antd';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { AccountActions } from './AccountActions/AccountActions.tsx';
import { AccountBalance } from './AccountBalance.tsx';
import { AccountName } from './AccountName.tsx';
import { BankStatus } from './BankStatus.tsx';
import { SyncButtons } from './SyncButtons.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type Columns = NonNullable<TableProps<Account>['columns']>;
type ColumnsInput = Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'sync' | 'syncing'>;

const WIDTHS = { bank: 280, balance: 160, narrowBalance: 130, sync: 150, actions: 48 };

const describingColumns = (isNarrow: boolean): Columns => [
  { title: 'Account', key: 'account', render: (_item, account) => <AccountName isNarrow={isNarrow} account={account} /> },
  { title: 'Bank', key: 'bank', width: WIDTHS.bank, responsive: ['sm'], render: (_item, account) => <BankStatus account={account} /> },
];

export const accountColumns = ({ isNarrow, sync, syncing }: ColumnsInput): Columns => {
  const syncButtons = (account: Account) => <SyncButtons account={account} sync={sync} syncing={syncing} />;
  return [
    ...describingColumns(isNarrow),
    {
      title: 'Balance',
      key: 'balance',
      width: isNarrow ? WIDTHS.narrowBalance : WIDTHS.balance,
      align: 'right',
      render: (_item, account) => <AccountBalance account={account}>{isNarrow && syncButtons(account)}</AccountBalance>,
    },
    { key: 'sync', width: WIDTHS.sync, align: 'right', responsive: ['sm'], render: (_item, account) => syncButtons(account) },
    { key: 'actions', width: WIDTHS.actions, render: (_item, account) => !isUnsaved(account.id) && <AccountActions account={account} /> },
  ];
};
