import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Loading } from '#src/components/core/Loading.tsx';

import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import { UpcomingPayments } from '#src/components/domain/payments/UpcomingPayments/UpcomingPayments.tsx';
import { AllGood } from '#src/pages/DashboardPage/AllGood.tsx';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { useUpcomingCard } from './useUpcomingCard.ts';

export function UpcomingCard() {
  const { upcoming, hasFailed, isLoading } = useUpcomingCard();
  return (
    <DashboardCard title="Coming up" extra={<Muted small>Scheduled for the next 7 days</Muted>}>
      {hasFailed && <LoadFailed what="what’s coming up" />}
      {isLoading && <Loading rows={2} />}
      {upcoming?.length === 0 && <AllGood>Nothing scheduled in the next 7 days.</AllGood>}
      {upcoming && upcoming.length > 0 && <UpcomingPayments payments={upcoming} />}
      <div style={{ marginTop: 12 }}>
        <Link to="/scheduled/coming-up">View all</Link>
      </div>
    </DashboardCard>
  );
}
