import { PreviewButton } from './PreviewButton.tsx';
import { Flex, Table } from 'antd';

import { type Transaction, originalPayee } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/Amount.tsx';
import { SCROLL_SIDEWAYS } from '#src/lib/scroll-sideways.ts';
import { useMatchPreview } from './useMatchPreview.ts';

export interface MatchPreviewProperties {
  readonly query: string;
}

export function MatchPreview({ query }: MatchPreviewProperties) {
  const { preview, result } = useMatchPreview({ query });

  return (
    <Flex vertical gap={8}>
      <PreviewButton preview={preview} result={result} query={query} />
      {result && result.examples.length > 0 && (
        <Table<Transaction>
          scroll={SCROLL_SIDEWAYS}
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
