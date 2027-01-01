import { Link } from 'react-router';
import { RecentTransactions } from '#src/components/features/home/RecentTransactions/RecentTransactions.tsx';
import { searchLink } from '#src/lib/search-link.ts';
import { DashboardCard } from './DashboardCard/DashboardCard.tsx';

export function RecentCard() {
  return (
    <DashboardCard title="Recent">
      <RecentTransactions />
      <div style={{ marginTop: 12 }}>
        <Link to={searchLink('account = all and transfer = no')}>Go to Transactions</Link>
      </div>
    </DashboardCard>
  );
}
