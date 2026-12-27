import { DataTable } from '#src/components/core/DataTable/DataTable.tsx';
import { PreviewButton } from './PreviewButton.tsx';
import { Flex } from 'antd';

import { type Transaction, originalPayee } from '@budget/core';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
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
        <DataTable<Transaction>
          scroll={SCROLL_SIDEWAYS}
          size="small"
          bordered
          label="Matching transactions"
          isHeadSpoken
          rowKey="id"
          dataSource={result.examples}
          columns={[
            {
              title: 'Date',
              key: 'date',
              render: (_item, transaction) => formatDate(transaction.date),
            },
            {
              title: 'Payee',
              key: 'payee',
              rowScope: 'row',
              render: (_item, transaction) => originalPayee(transaction),
            },
            {
              title: 'Amount',
              key: 'amount',
              align: 'right',
              render: (_item, transaction) => <Amount value={transaction.amount} />,
            },
          ]}
        />
      )}
    </Flex>
  );
}
