import type { Account } from '@budget/core';
import type { TableProps } from 'antd';
import { isUnsaved } from '#src/cache/temporary-id.ts';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { AccountActions } from './AccountActions/AccountActions.tsx';
import { AccountBalance } from './AccountBalance.tsx';
import { AccountName } from './AccountName.tsx';
import { BankStatus } from './BankStatus.tsx';
import { SyncButtons } from './SyncButtons.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type Columns = NonNullable<TableProps<Account>['columns']>;
type ColumnsInput = Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'sync' | 'syncing'>;

const WIDTHS = {
  bank: '31%',
  balance: '7.5rem',
  narrowBalance: 'min(8.125rem, 41vw)',
  sync: '8.125rem',
  actions: 'min(3rem, 15vw)',
};

const describingColumns = (isNarrow: boolean): Columns => [
  {
    title: 'Account',
    key: 'account',
    rowScope: 'row',
    render: (_item, account) => <AccountName isNarrow={isNarrow} account={account} />,
  },
  ...(isNarrow
    ? []
    : ([
        {
          title: 'Bank',
          key: 'bank',
          width: WIDTHS.bank,
          render: (_item, account) => <BankStatus account={account} />,
        },
      ] satisfies Columns)),
];

export const accountColumns = ({ isNarrow, sync, syncing }: ColumnsInput): Columns => {
  const syncButtons = (account: Account) => (
    <SyncButtons account={account} sync={sync} syncing={syncing} />
  );
  return [
    ...describingColumns(isNarrow),
    {
      title: 'Balance',
      key: 'balance',
      width: isNarrow ? WIDTHS.narrowBalance : WIDTHS.balance,
      align: 'right',
      render: (_item, account) => (
        <AccountBalance account={account}>{isNarrow && syncButtons(account)}</AccountBalance>
      ),
    },
    ...(isNarrow
      ? []
      : ([
          {
            title: <SpokenOnly>Sync</SpokenOnly>,
            key: 'sync',
            width: WIDTHS.sync,
            align: 'right',
            render: (_item, account) => syncButtons(account),
          },
        ] satisfies Columns)),
    {
      title: <SpokenOnly>Actions</SpokenOnly>,
      key: 'actions',
      width: WIDTHS.actions,
      render: (_item, account) => !isUnsaved(account.id) && <AccountActions account={account} />,
    },
  ];
};
