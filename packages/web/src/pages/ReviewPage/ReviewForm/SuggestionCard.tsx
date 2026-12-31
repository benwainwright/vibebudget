import { Card, Flex, Typography } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { Muted } from '#src/components/core/Muted.tsx';
import { describeTarget } from '#src/lib/describe-target.ts';
import { formatMoneyAmount, formatShortMonth } from '#src/lib/format.ts';
import { describeWhy } from './describe-review.ts';
import { NewTarget, type NewTargetProperties } from './NewTarget.tsx';

export function SuggestionCard({ row, choose }: NewTargetProperties) {
  const { name, kind, rule, spent } = row.suggestion;
  return (
    <Card size="small" title={<CardTitle>{name}</CardTitle>} data-testid={`review-${name}`}>
      <Flex vertical gap={12}>
        <Flex vertical gap={2}>
          <Typography.Text>
            Its target is <strong>{describeTarget(rule)}</strong>. {describeWhy({ kind })}
          </Typography.Text>
          <Muted>{spent.map(({ month, amount }) => `${formatShortMonth(month)}: ${formatMoneyAmount(amount)}`).join(', ')}</Muted>
        </Flex>
        <NewTarget row={row} choose={choose} />
      </Flex>
    </Card>
  );
}
