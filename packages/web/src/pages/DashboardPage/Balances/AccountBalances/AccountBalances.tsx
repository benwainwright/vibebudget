import { potPath } from '#src/lib/pot-path.ts';
import type { Account } from '@budget/core';
import { Table, type TableColumnsType } from 'antd';
import { Link } from 'react-router';
import { Amount } from '#src/components/Amount.tsx';
import { tableLabel } from '#src/lib/table-label.tsx';
import type { AccountSection } from '#src/pages/DashboardPage/Balances/useBalances.ts';
import { totalBalance } from './total-balance.ts';

const accountLink = ({ id, pot }: Account) => (pot ? potPath(pot) : `/transactions?accountId=${id}`);

const columns = ({ title, accounts }: AccountSection): TableColumnsType<Account> => [
  { title, key: 'name', render: (_item, account) => <Link to={accountLink(account)}>{account.name}</Link> },
  {
    title: totalBalance(accounts),
    key: 'balance',
    align: 'right',
    render: (_item, account) => <Amount value={account.balance} currency={account.currency} />,
  },
];

export function AccountBalances({ title, accounts }: AccountSection) {
  return (
    <Table<Account>
      components={tableLabel(`${title} accounts`)}
      size="small"
      pagination={false}
      rowKey="id"
      dataSource={accounts}
      columns={columns({ title, accounts })}
    />
  );
}
