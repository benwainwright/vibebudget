import { DatesShown } from './DatesShown/DatesShown.tsx';

import { Link } from 'react-router';
import { rangeProblem } from '../../lib/upcoming-range.ts';

import { toIsoDate, formatMonth } from '@budget/core';
import { Flex, Typography, Alert, Skeleton, Card } from 'antd';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';

import { CardTitle } from '../../components/CardTitle/CardTitle.tsx';
import { UpcomingPayments } from '../../components/UpcomingPayments/UpcomingPayments.tsx';
import { useComingUpPage } from './useComingUpPage.ts';

export function ComingUpPage() {
  const { range, draft, shown, upcoming, pickPreset, pickDates, months } = useComingUpPage();

  return (
    <Flex vertical gap={16}>
      <PageHeader title="Coming up" extra={<Link to="/settings/scheduled">Scheduled transactions</Link>} />
      <Muted>Changing a payment here changes just that one. Later ones stay as scheduled.</Muted>
      <Flex vertical gap={4}>
        <DatesShown range={range} pickPreset={pickPreset} shown={shown} pickDates={pickDates} />
        {draft && <Typography.Text type="danger">{rangeProblem(draft, toIsoDate(new Date()))}</Typography.Text>}
      </Flex>
      {upcoming.error && <Alert type="error" title={upcoming.error.message} />}
      {upcoming.isPending && <Skeleton active />}
      {upcoming.data?.length === 0 && <Muted>Nothing is scheduled between these dates.</Muted>}
      <Flex vertical gap={16} data-testid="coming-up">
        {[...months].map(([month, payments]) => (
          <Card key={month} title={<CardTitle>{formatMonth(month)}</CardTitle>}>
            <UpcomingPayments payments={payments} />
          </Card>
        ))}
      </Flex>
    </Flex>
  );
}
