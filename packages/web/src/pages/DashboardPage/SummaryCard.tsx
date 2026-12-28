import { Link } from 'react-router';
import { Muted } from '#src/components/core/Muted.tsx';
import { BudgetSummary, type BudgetSummaryProperties } from './BudgetSummary/BudgetSummary.tsx';
import { DashboardCard } from './DashboardCard/DashboardCard.tsx';

export function SummaryCard(properties: BudgetSummaryProperties) {
  return (
    <DashboardCard title="Budget summary" extra={<Muted small>Left this month</Muted>}>
      <BudgetSummary {...properties} />
      <div style={{ marginTop: 12 }}>
        <Link to="/budget">Go to Budget</Link>
      </div>
    </DashboardCard>
  );
}
