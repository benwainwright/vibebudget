import type { Account } from '@budget/core';
import { money } from '../../../lib/format.ts';
import { useAccounts, usePotList } from '../../../queries/use-queries.ts';
import { Alert, Skeleton, Flex, Table } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { Link } from 'react-router';
import { tableLabel } from '../../../lib/table-label.tsx';
import { Amount } from '../../../components/Amount/Amount.tsx';

function total(accounts: readonly Account[]): string | null {
  const currencies = new Set(accounts.map((account) => account.currency));
  return currencies.size === 1
    ? money(
        accounts.reduce((sum, account) => sum + account.balance, 0),
        [...currencies][0],
      )
    : null;
}

export function Balances() {
  const accounts = useAccounts();
  const hiddenPots = new Set(usePotList().data?.hiddenPotIds);
  if (accounts.error) return <Alert type="error" title={accounts.error.message} />;
  if (!accounts.data) return <Skeleton active />;
  const open = accounts.data.filter((account) => !account.closed && !account.hidden && !hiddenPots.has(account.pot?.potId as string));
  const sections = [
    { title: 'On budget', list: open.filter((account) => account.onBudget) },
    { title: 'Tracking', list: open.filter((account) => !account.onBudget) },
  ].filter((section) => section.list.length > 0);
  if (sections.length === 0) {
    return (
      <Muted>
        No accounts yet. <Link to="/accounts">Add one</Link>
      </Muted>
    );
  }
  return (
    <Flex vertical gap={16}>
      {sections.map(({ title, list }) => (
        <Table<Account>
          key={title}
          components={tableLabel(`${title} accounts`)}
          size="small"
          pagination={false}
          rowKey="id"
          dataSource={list}
          columns={[
            {
              title,
              key: 'name',
              render: (_item, account) => (
                <Link to={account.pot ? `/pots/${account.pot.accountId}/${account.pot.potId}` : `/transactions?accountId=${account.id}`}>
                  {account.name}
                </Link>
              ),
            },
            {
              title: total(list),
              key: 'balance',
              align: 'right',
              render: (_item, account) => <Amount value={account.balance} currency={account.currency} />,
            },
          ]}
        />
      ))}
    </Flex>
  );
}
