import type { Account } from '@budget/core';
import { Table } from 'antd';
import { SCROLL_SIDEWAYS } from '../../lib/scroll-sideways.ts';
import { rowTestId } from '../../lib/row-test-id.ts';
import { accountColumns } from './account-columns.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type AccountsTableProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'accounts' | 'sync' | 'syncing'>>;

export function AccountsTable({ isNarrow, accounts, sync, syncing }: AccountsTableProperties) {
  return (
    <Table<Account>
      {...(!isNarrow && { scroll: SCROLL_SIDEWAYS })}
      rowKey="id"
      dataSource={(accounts.data ?? []).filter((account) => !account.pot)}
      loading={accounts.isPending}
      pagination={false}
      onRow={rowTestId((account) => `account-${account.name}`)}
      locale={{ emptyText: accounts.data ? 'No accounts yet. Link Monzo or add one by hand.' : ' ' }}
      columns={accountColumns({ isNarrow, sync, syncing })}
    />
  );
}
