import { originalPayee, parseQuery, type Transaction } from '@budget/core';
import { SearchOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { Button, Flex, Table, Typography } from 'antd';
import { client, unwrap } from '../api.ts';
import { formatDate } from '../format.ts';
import { Amount } from '../ui.tsx';

/** Shows which saved transactions a query would match, so you can check it before saving. */
export function MatchPreview({ query }: { query: string }) {
  const preview = useMutation({
    mutationFn: (input: string) => unwrap(client.rules.preview.$post({ json: { query: input } })),
  });
  // Once the query changes, what the last one matched says nothing about it.
  const result = preview.variables === query ? (preview.data as { count: number; examples: Transaction[] } | undefined) : undefined;

  return (
    <Flex vertical gap={8}>
      <Flex gap={12} align="center" wrap>
        <Button
          size="small"
          icon={<SearchOutlined aria-hidden />}
          loading={preview.isPending}
          disabled={query.trim() === '' || !parseQuery(query).ok}
          onClick={() => preview.mutate(query)}
        >
          Preview matches
        </Button>
        {result && (
          <Typography.Text data-testid="match-count">
            Matches {result.count} saved transaction{result.count === 1 ? '' : 's'}
            {result.count > result.examples.length ? `, latest ${result.examples.length} shown` : ''}
          </Typography.Text>
        )}
        {preview.error && <Typography.Text type="danger">{preview.error.message}</Typography.Text>}
      </Flex>
      {result && result.examples.length > 0 && (
        <Table<Transaction>
          scroll={{ x: 'max-content' }}
          size="small"
          bordered
          showHeader={false}
          pagination={false}
          rowKey="id"
          dataSource={result.examples}
          columns={[
            { key: 'date', render: (_, transaction) => formatDate(transaction.date) },
            // The name a query for a rule would go by, for a transfer too.
            { key: 'payee', render: (_, transaction) => originalPayee(transaction) },
            { key: 'amount', align: 'right', render: (_, transaction) => <Amount value={transaction.amount} /> },
          ]}
        />
      )}
    </Flex>
  );
}
