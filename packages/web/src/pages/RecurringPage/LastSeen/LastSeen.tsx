import type { RecurringSummary } from '@budget/core';
import { Flex, Typography } from 'antd';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { SettledByHand } from '../SettledByHand/SettledByHand.tsx';
import { formatDate } from '../../../lib/format.ts';
import { Amount } from '../../../components/Amount/Amount.tsx';
import { Link } from 'react-router';
import { searchLink, clause } from '../../../lib/search-link.ts';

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
      <Link to={searchLink(clause('schedule', series.name))} style={{ fontSize: 12 }}>
        {series.matched} match{series.matched === 1 ? '' : 'es'}
      </Link>
      <SettledByHand series={series} />
    </Flex>
  );
}
