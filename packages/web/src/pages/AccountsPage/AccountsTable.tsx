import type { Account } from '@budget/core';
import { Table } from 'antd';
import { scrollBeyond } from '#src/lib/scroll-sideways.ts';
import { rowTestId } from '#src/lib/row-test-id.ts';
import { accountColumns } from './account-columns.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

const NARROWEST_TABLE = 840;

type AccountsTableProperties = Readonly<Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'accounts' | 'sync' | 'syncing'>>;

export function AccountsTable({ isNarrow, accounts, sync, syncing }: AccountsTableProperties) {
  return (
    <Table<Account>
      {...(!isNarrow && { scroll: scrollBeyond(NARROWEST_TABLE) })}
      tableLayout="fixed"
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
