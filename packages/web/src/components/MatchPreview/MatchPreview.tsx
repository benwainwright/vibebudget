import { useMutation } from '@tanstack/react-query';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { Flex, Button, Typography, Table } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { parseQuery, type Transaction, originalPayee } from '@budget/core';
import { formatDate } from '../../lib/format.ts';
import { Amount } from '../Amount/Amount.tsx';

export function MatchPreview({ query }: { query: string }) {
  const preview = useMutation({
    mutationFn: (input: string) => unwrap(client.rules.preview.$post({ json: { query: input } })),
  });
  const result = preview.variables === query ? preview.data : undefined;

  return (
    <Flex vertical gap={8}>
      <Flex gap={12} align="center" wrap>
        <Button
          size="small"
          icon={<SearchOutlined aria-hidden />}
          loading={preview.isPending}
          disabled={query.trim() === '' || !parseQuery(query).ok}
          onClick={() => {
            preview.mutate(query);
          }}
        >
          Preview matches
        </Button>
        {result && (
          <Typography.Text data-testid="match-count">
            Matches {result.count} saved transaction{result.count === 1 ? '' : 's'}
            {result.count > result.examples.length ? `, latest ${String(result.examples.length)} shown` : ''}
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
            { key: 'date', render: (_item, transaction) => formatDate(transaction.date) },
            { key: 'payee', render: (_item, transaction) => originalPayee(transaction) },
            { key: 'amount', align: 'right', render: (_item, transaction) => <Amount value={transaction.amount} /> },
          ]}
        />
      )}
    </Flex>
  );
}
