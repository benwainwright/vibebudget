import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import type { Account } from '@budget/core';
import { rowTestId } from '#src/lib/row-test-id.ts';
import { accountColumns } from './account-columns.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type AccountsTableProperties = Readonly<
  Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'accounts' | 'sync' | 'syncing'>
>;

export function AccountsTable({ isNarrow, accounts, sync, syncing }: AccountsTableProperties) {
  return (
    <DataTable<Account>
      className="page-table"
      label="Accounts"
      tableLayout="fixed"
      rowKey="id"
      dataSource={(accounts.data ?? []).filter((account) => !account.pot)}
      loading={accounts.isPending}
      onRow={rowTestId((account) => `account-${account.name}`)}
      locale={{
        emptyText: accounts.data ? 'No accounts yet. Link Monzo or add one by hand.' : ' ',
      }}
      columns={accountColumns({ isNarrow, sync, syncing })}
    />
  );
}
