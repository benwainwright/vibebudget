import type { RecurringSummary } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { SettledByHand } from './SettledByHand.tsx';
import { formatDate } from '#src/lib/format.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Matches } from './Matches.tsx';

interface LastSeenProperties {
  readonly series: RecurringSummary;
}

export function LastSeen({ series }: LastSeenProperties) {
  if (series.lastDate === null || series.lastAmount === null) {
    return (
      <Flex vertical>
        <Muted>Not seen yet</Muted>
        <SettledByHand series={series} />
      </Flex>
    );
  }
  return (
    <Flex vertical>
      <Typography.Text>{formatDate(series.lastDate)}</Typography.Text>
      <Amount value={series.lastAmount} />
      <Matches series={series} />
      <SettledByHand series={series} />
    </Flex>
  );
}
