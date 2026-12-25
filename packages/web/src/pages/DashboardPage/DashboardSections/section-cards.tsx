import type { DashboardSection } from '@budget/core';
import type { ReactNode } from 'react';
import { Muted } from '../../../components/Muted/Muted.tsx';
import { RecentTransactions } from '../../../components/RecentTransactions/RecentTransactions.tsx';
import { WaitingForBank } from '../../../components/WaitingForBank/WaitingForBank.tsx';
import { Balances } from '../Balances/Balances.tsx';
import { BillsAtRisk } from '../BillsAtRisk/BillsAtRisk.tsx';
import type { BudgetSummaryProperties } from '../BudgetSummary/BudgetSummary.tsx';
import { DashboardCard } from '../DashboardCard/DashboardCard.tsx';
import { FORECAST_MONTHS } from '../ForecastSummary/forecast-months.ts';
import { ForecastSummary } from '../ForecastSummary/ForecastSummary.tsx';
import { Overspent } from '../Overspent/Overspent.tsx';
import { PossibleSchedules } from '../PossibleSchedules/PossibleSchedules.tsx';
import { SummaryCard } from '../SummaryCard/SummaryCard.tsx';
import { UpcomingCard } from '../UpcomingCard/UpcomingCard.tsx';

export const SECTION_CARDS: Record<DashboardSection, (summary: BudgetSummaryProperties) => ReactNode> = {
  accounts: () => (
    <DashboardCard title="Accounts">
      <Balances />
    </DashboardCard>
  ),
  waiting: () => <WaitingForBank />,
  forecast: () => (
    <DashboardCard title="Forecast" extra={<Muted small>Next {FORECAST_MONTHS} months</Muted>}>
      <ForecastSummary />
    </DashboardCard>
  ),
  overspent: () => <Overspent />,
  summary: (summary) => <SummaryCard {...summary} />,
  uncategorised: () => (
    <DashboardCard title="Recent">
      <RecentTransactions />
    </DashboardCard>
  ),
  upcoming: () => <UpcomingCard />,
  schedules: () => <PossibleSchedules />,
  bills: () => <BillsAtRisk />,
};
