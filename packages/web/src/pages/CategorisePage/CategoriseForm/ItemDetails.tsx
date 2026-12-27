import { hasText, type ToCategorise } from '@budget/core';
import { Flex, Tag, Typography } from 'antd';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Announced } from '#src/components/core/Announced/Announced.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate, money } from '#src/lib/format.ts';

interface ItemDetailsProperties {
  readonly item: ToCategorise;
  readonly position: number;
  readonly count: number;
  readonly accountName: string | undefined;
}

export function ItemDetails({ item, position, count, accountName }: ItemDetailsProperties) {
  return (
    <Flex vertical gap={4} data-testid="categorise-item">
      <Announced
        text={`${String(position)} of ${String(count)}: ${item.payee}, ${money(item.amount)}`}
      />
      <Flex justify="space-between" align="baseline" gap={8}>
        <span style={{ fontSize: '1.25rem' }}>
          <Amount value={item.amount} strong />
        </span>
        <Muted small>
          {position} of {count}
        </Muted>
      </Flex>
      <Flex gap={6} align="center" wrap>
        <Typography.Text>{formatDate(item.date)}</Typography.Text>
        {hasText(accountName) && <Muted>· {accountName}</Muted>}
        {item.importId !== null && <Tag>Pending</Tag>}
      </Flex>
      {item.memo && <Muted small>{item.memo}</Muted>}
    </Flex>
  );
}
