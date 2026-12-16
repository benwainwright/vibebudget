import { Alert, Flex, Spin, Table, Typography } from 'antd';
import { useParams } from 'react-router';
import { formatDate } from '../format.ts';
import { useCategories, usePotActivity } from '../queries.ts';
import { Amount, Muted, PageHeader, tableLabel } from '../ui.tsx';

/** A pot: what's in it, what in the budget it holds money for, and what moved in and out of it lately. */
export function PotPage() {
  const { accountId, potId } = useParams() as { accountId: string; potId: string };
  const activity = usePotActivity(accountId, potId);
  const categories = useCategories();

  if (activity.error) return <Alert type="error" title={activity.error.message} />;
  if (!activity.data) {
    return (
      <Flex justify="center">
        <Spin size="small" />
      </Flex>
    );
  }
  const { pot, movements } = activity.data;
  const holds = [
    ...(categories.data?.groups ?? []).filter((group) => group.potId === potId).map((group) => group.name),
    ...(categories.data?.categories ?? []).filter((category) => category.potId === potId).map((category) => category.name),
  ];

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title={pot.name}
        extra={
          <Typography.Text style={{ fontSize: 20 }} data-testid="pot-balance">
            <Amount value={pot.balance} strong />
          </Typography.Text>
        }
      />
      <Muted>
        {holds.length > 0 ? `Holds the money budgeted for ${holds.join(', ')}.` : 'No part of the budget is kept in this pot.'} Money moved
        in and out of a pot doesn’t change the account’s balance here, so these moves aren’t in its transactions. Monzo shares the last 90
        days of them.
      </Muted>
      {movements.length === 0 ? (
        <Muted>No money moved in or out in the last 90 days.</Muted>
      ) : (
        <Table
          components={tableLabel('Money moved in and out')}
          pagination={false}
          rowKey="id"
          dataSource={movements}
          columns={[
            { title: 'Date', key: 'date', render: (_, movement) => formatDate(movement.date) },
            { title: 'Moved', key: 'moved', render: (_, movement) => (movement.amount > 0 ? 'Into the pot' : 'Out of the pot') },
            { title: 'Amount', key: 'amount', align: 'right', render: (_, movement) => <Amount value={movement.amount} strong /> },
          ]}
        />
      )}
    </Flex>
  );
}
