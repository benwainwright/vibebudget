import { Skeleton } from 'antd';
import { Link } from 'react-router';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { UpcomingPayments } from '../../../components/UpcomingPayments/UpcomingPayments.tsx';
import { AllGood } from '../AllGood/AllGood.tsx';
import { DashboardCard } from '../DashboardCard/DashboardCard.tsx';
import { useUpcomingCard } from './useUpcomingCard.ts';

export function UpcomingCard() {
  const { upcoming } = useUpcomingCard();
  return (
    <DashboardCard title="Coming up" extra={<Muted small>Scheduled for the next 7 days</Muted>}>
      {!upcoming && <Skeleton active paragraph={{ rows: 2 }} />}
      {upcoming?.length === 0 && <AllGood>Nothing scheduled in the next 7 days.</AllGood>}
      {upcoming && upcoming.length > 0 && <UpcomingPayments payments={upcoming} />}
      <div style={{ marginTop: 12 }}>
        <Link to="/scheduled/coming-up">View all</Link>
      </div>
    </DashboardCard>
  );
}
