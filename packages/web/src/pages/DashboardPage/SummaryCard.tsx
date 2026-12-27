import { Muted } from '#src/components/core/Muted.tsx';
import { BudgetSummary, type BudgetSummaryProperties } from './BudgetSummary/BudgetSummary.tsx';
import { DashboardCard } from './DashboardCard/DashboardCard.tsx';

export function SummaryCard(properties: BudgetSummaryProperties) {
  return (
    <DashboardCard title="Budget summary" extra={<Muted small>Left this month</Muted>}>
      <BudgetSummary {...properties} />
    </DashboardCard>
  );
}
