import { Muted } from '../../../components/Muted/Muted.tsx';
import { BudgetSummary, type BudgetSummaryProperties } from '../BudgetSummary/BudgetSummary.tsx';
import { DashboardCard } from '../DashboardCard/DashboardCard.tsx';

export function SummaryCard({ categories, onChoose }: BudgetSummaryProperties) {
  return (
    <DashboardCard title="Budget summary" extra={<Muted small>Left this month</Muted>}>
      <BudgetSummary categories={categories} onChoose={onChoose} />
    </DashboardCard>
  );
}
