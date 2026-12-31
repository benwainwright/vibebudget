import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { pickDefined, type Minor } from '@budget/core';
import { Flex, Typography } from 'antd';
import { formatMoneyAmount } from '#src/lib/format.ts';

interface SummaryLineProperties {
  readonly label: string;
  readonly amount: Minor | null;
  readonly strong?: boolean;
  readonly show?: (amount: Minor) => string;
}

export function SummaryLine({ label, amount, strong = false, show = formatMoneyAmount }: SummaryLineProperties) {
  return (
    <Flex justify="space-between" gap={12}>
      <dt>{label}</dt>
      <dd>
        <Typography.Text strong={strong} {...pickDefined({ type: strong && amount !== null && amount < 0 ? 'danger' : undefined })}>
          {amount === null ? (
            <>
              <span aria-hidden>–</span>
              <SpokenOnly>Not known</SpokenOnly>
            </>
          ) : (
            show(amount)
          )}
        </Typography.Text>
      </dd>
    </Flex>
  );
}
