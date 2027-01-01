import { BackLink } from '#src/components/core/BackLink.tsx';
import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { UpcomingDates } from './UpcomingDates.tsx';

import { Link } from 'react-router';

import { formatMonth } from '@budget/core';
import { Flex, Card } from 'antd';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { Outdated } from '#src/components/core/Outdated/Outdated.tsx';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';

import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { UpcomingPayments } from '#src/components/domain/payments/UpcomingPayments/UpcomingPayments.tsx';
import { useComingUpPage } from './useComingUpPage.ts';
import styles from './ComingUpPage.module.css';

export function ComingUpPage() {
  const { range, upcoming, show, months } = useComingUpPage();

  return (
    <Flex vertical gap={16}>
      <BackLink to="/">Home</BackLink>
      <PageHeader title="Coming up" extra={<Link to="/settings/scheduled">Go to Scheduled payments</Link>} />
      <UpcomingDates range={range} show={show} />
      {upcoming.isLoadingError && <LoadFailed what="what’s coming up" error={upcoming.error} />}
      {upcoming.isPending && <Loading />}
      {upcoming.data?.length === 0 && <EmptyPage>Nothing is scheduled between these dates.</EmptyPage>}
      <Outdated isOutdated={upcoming.isPlaceholderData}>
        <Flex vertical gap={16} data-testid="coming-up">
          {months.map(([month, payments]) => (
            <Card key={month} className={String(styles['month'])} title={<CardTitle>{formatMonth(month)}</CardTitle>}>
              <UpcomingPayments payments={payments} isDivided />
            </Card>
          ))}
        </Flex>
      </Outdated>
    </Flex>
  );
}
