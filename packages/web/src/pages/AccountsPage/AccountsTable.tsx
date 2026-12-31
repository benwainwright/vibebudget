import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import type { Account } from '@budget/core';
import { createRowTestId } from '#src/lib/row-test-id.ts';
import { NoAccounts } from './NoAccounts.tsx';
import { listAccountColumns } from './account-columns.tsx';
import type { useAccountsPage } from './useAccountsPage.ts';

type AccountsTableProperties = Readonly<
  Pick<ReturnType<typeof useAccountsPage>, 'isNarrow' | 'accounts' | 'sync' | 'syncing' | 'setAdding'>
>;

export function AccountsTable({ isNarrow, accounts, sync, syncing, setAdding }: AccountsTableProperties) {
  return (
    <DataTable<Account>
      className="page-table"
      label="Accounts"
      tableLayout="fixed"
      rowKey="id"
      dataSource={(accounts.data ?? []).filter((account) => !account.pot)}
      isLoading={accounts.isPending}
      onRow={createRowTestId((account) => `account-${account.name}`)}
      empty={<NoAccounts setAdding={setAdding} />}
      columns={listAccountColumns({ isNarrow, sync, syncing })}
    />
  );
}
