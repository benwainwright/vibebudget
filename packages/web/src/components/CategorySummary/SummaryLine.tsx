import { definedOnly, type Minor } from '@budget/core';
import { Flex, Typography } from 'antd';
import { money } from '../../lib/format.ts';

interface SummaryLineProperties {
  readonly label: string;
  readonly amount: Minor;
  readonly strong?: boolean;
}

export function SummaryLine({ label, amount, strong = false }: SummaryLineProperties) {
  return (
    <Flex justify="space-between" gap={12}>
      <dt>{label}</dt>
      <dd>
        <Typography.Text strong={strong} {...definedOnly({ type: strong && amount < 0 ? 'danger' : undefined })}>
          {money(amount)}
        </Typography.Text>
      </dd>
    </Flex>
  );
}
