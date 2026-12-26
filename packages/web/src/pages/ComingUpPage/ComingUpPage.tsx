import { Loading } from '#src/components/Loading.tsx';
import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { DatesShown } from './DatesShown.tsx';

import { Link } from 'react-router';
import { rangeProblem } from '#src/lib/upcoming-range.ts';

import { toIsoDate, formatMonth } from '@budget/core';
import { Flex, Typography, Card } from 'antd';
import { PageHeader } from '#src/components/PageHeader/PageHeader.tsx';
import { Outdated } from '#src/components/Outdated/Outdated.tsx';
import { Muted } from '#src/components/Muted.tsx';

import { CardTitle } from '#src/components/CardTitle.tsx';
import { UpcomingPayments } from '#src/components/UpcomingPayments/UpcomingPayments.tsx';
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
      {upcoming.error && <LoadFailed what="what’s coming up" error={upcoming.error} />}
      {upcoming.isPending && <Loading />}
      {upcoming.data?.length === 0 && <Muted>Nothing is scheduled between these dates.</Muted>}
      <Outdated isOutdated={upcoming.isPlaceholderData}>
        <Flex vertical gap={16} data-testid="coming-up">
          {months.map(([month, payments]) => (
            <Card key={month} title={<CardTitle>{formatMonth(month)}</CardTitle>}>
              <UpcomingPayments payments={payments} />
            </Card>
          ))}
        </Flex>
      </Outdated>
    </Flex>
  );
}
