import type { RecurringSummary } from '@budget/core';
import { Flex } from 'antd';
import { Muted } from '#src/components/core/Muted.tsx';
import { formatDate, formatMoneyAmount } from '#src/lib/format.ts';
import { Matches } from './Matches.tsx';
import { SettledByHand } from './SettledByHand.tsx';

interface NarrowLastSeenProperties {
  readonly series: RecurringSummary;
}

export function NarrowLastSeen({ series }: NarrowLastSeenProperties) {
  const { lastDate, lastAmount, amount } = series;
  const isSeen = lastDate !== null && lastAmount !== null;
  return (
    <>
      <Flex gap="0 6px" align="baseline" wrap>
        <Muted small>
          {isSeen ? `Last ${formatDate(lastDate)}` : 'Not seen yet'}
          {isSeen && lastAmount !== amount && ` for ${formatMoneyAmount(lastAmount)}`}
        </Muted>
        {isSeen && <Matches series={series} />}
      </Flex>
      <SettledByHand series={series} />
    </>
  );
}
