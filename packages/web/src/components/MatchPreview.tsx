import type { Condition, Transaction } from '@budget/core';
import { SearchOutlined } from '@ant-design/icons';
import { useMutation } from '@tanstack/react-query';
import { Button, Flex, Table, Typography } from 'antd';
import { client, unwrap } from '../api.ts';
import { formatDate } from '../format.ts';
import { Amount } from '../ui.tsx';

/** Shows which saved transactions some conditions would match, so you can check them before saving. */
export function MatchPreview({ conditions }: { conditions: Condition[] }) {
  const preview = useMutation({
    mutationFn: (input: Condition[]) => unwrap(client.rules.preview.$post({ json: { conditions: input } })),
  });
  const result = preview.data as { count: number; examples: Transaction[] } | undefined;

  return (
    <Flex vertical gap={8}>
      <Flex gap={12} align="center" wrap>
        <Button
          size="small"
          icon={<SearchOutlined aria-hidden />}
          loading={preview.isPending}
          disabled={conditions.length === 0}
          onClick={() => preview.mutate(conditions)}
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
            { key: 'payee', dataIndex: 'payee' },
            { key: 'amount', align: 'right', render: (_, transaction) => <Amount value={transaction.amount} /> },
          ]}
        />
      )}
    </Flex>
  );
}
