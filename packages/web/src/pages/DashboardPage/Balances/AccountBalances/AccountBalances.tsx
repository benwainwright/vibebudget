import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import { getPotPath } from '#src/lib/pot-path.ts';
import type { Account } from '@budget/core';
import type { TableColumnsType } from 'antd';
import { Link } from 'react-router';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import type { AccountSection } from '#src/pages/DashboardPage/Balances/useBalances.ts';
import { findTotalBalance } from './total-balance.ts';

const getAccountLink = ({ id, pot }: Account) => (pot ? getPotPath(pot) : `/transactions?accountId=${id}`);

const listColumns = ({ title, accounts }: AccountSection): TableColumnsType<Account> => [
  { title, key: 'name', rowScope: 'row', render: (_item, account) => <Link to={getAccountLink(account)}>{account.name}</Link> },
  {
    title: findTotalBalance(accounts),
    key: 'balance',
    align: 'right',
    render: (_item, account) => <Amount value={account.balance} currency={account.currency} />,
  },
];

export function AccountBalances({ title, accounts }: AccountSection) {
  return (
    <DataTable<Account>
      label={`${title} accounts`}
      size="small"
      rowKey="id"
      dataSource={accounts}
      columns={listColumns({ title, accounts })}
    />
  );
}
