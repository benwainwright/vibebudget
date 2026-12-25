import type { ToCategorise } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { Amount } from '../../../../components/Amount/Amount.tsx';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { formatDate } from '../../../../lib/format.ts';

interface ItemDetailsProperties {
  readonly item: ToCategorise;
  readonly position: number;
  readonly count: number;
  readonly accountName: string | undefined;
}

export function ItemDetails({ item, position, count, accountName }: ItemDetailsProperties) {
  return (
    <Flex vertical gap={4} data-testid="categorise-item">
      <Flex justify="space-between" align="baseline" gap={8}>
        <span style={{ fontSize: 20 }}>
          <Amount value={item.amount} strong />
        </span>
        <Muted small>
          {position} of {count}
        </Muted>
      </Flex>
      <Flex gap={6} align="center" wrap>
        <Typography.Text>{formatDate(item.date)}</Typography.Text>
        {accountName && <Muted>· {accountName}</Muted>}
        {item.importId !== null && <Tag>Pending</Tag>}
      </Flex>
      {item.memo && <Muted small>{item.memo}</Muted>}
    </Flex>
  );
}
