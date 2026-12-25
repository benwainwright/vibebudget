import type { Account } from '@budget/core';
import type { TableProps } from 'antd';
import { isUnsaved } from '../../cache/temporary-id.ts';
import { AccountActions } from './AccountActions/AccountActions.tsx';
import { AccountBalance } from './AccountBalance.tsx';
import { AccountName } from './AccountName.tsx';
import { BankStatus } from './BankStatus.tsx';
import { SyncButtons } from './SyncButtons.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type Columns = NonNullable<TableProps<Account>['columns']>;
type ColumnsInput = Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'sync' | 'syncing'>;

const ACTIONS_WIDTH = 48;

const describingColumns = (isNarrow: boolean): Columns => [
  { title: 'Account', key: 'account', render: (_item, account) => <AccountName isNarrow={isNarrow} account={account} /> },
  { title: 'Bank', key: 'bank', responsive: ['sm'], render: (_item, account) => <BankStatus account={account} /> },
];

export const accountColumns = ({ isNarrow, sync, syncing }: ColumnsInput): Columns => {
  const syncButtons = (account: Account) => <SyncButtons account={account} sync={sync} syncing={syncing} />;
  return [
    ...describingColumns(isNarrow),
    {
      title: 'Balance',
      key: 'balance',
      align: 'right',
      render: (_item, account) => <AccountBalance account={account}>{isNarrow && syncButtons(account)}</AccountBalance>,
    },
    { key: 'sync', align: 'right', responsive: ['sm'], render: (_item, account) => syncButtons(account) },
    { key: 'actions', width: ACTIONS_WIDTH, render: (_item, account) => !isUnsaved(account.id) && <AccountActions account={account} /> },
  ];
};
