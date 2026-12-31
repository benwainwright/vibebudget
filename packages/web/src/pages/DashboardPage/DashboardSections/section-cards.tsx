import type { DashboardSection } from '@budget/core';
import type { ReactNode } from 'react';
import { Muted } from '#src/components/core/Muted.tsx';
import { RecentTransactions } from '#src/components/features/home/RecentTransactions/RecentTransactions.tsx';
import { WaitingForBank } from '#src/components/features/home/WaitingForBank/WaitingForBank.tsx';
import { Balances } from '#src/pages/DashboardPage/Balances/Balances.tsx';
import { BillsAtRisk } from '#src/pages/DashboardPage/BillsAtRisk/BillsAtRisk.tsx';
import type { BudgetSummaryProperties } from '#src/pages/DashboardPage/BudgetSummary/BudgetSummary.tsx';
import { DashboardCard } from '#src/pages/DashboardPage/DashboardCard/DashboardCard.tsx';
import { FORECAST_MONTHS } from '#src/pages/DashboardPage/ForecastSummary/forecast-months.ts';
import { ForecastSummary } from '#src/pages/DashboardPage/ForecastSummary/ForecastSummary.tsx';
import { Overspent } from '#src/pages/DashboardPage/Overspent/Overspent.tsx';
import { PossibleSchedules } from '#src/pages/DashboardPage/PossibleSchedules/PossibleSchedules.tsx';
import { PriceRises } from '#src/pages/DashboardPage/PriceRises/PriceRises.tsx';
import { ReviewCard } from '#src/pages/DashboardPage/ReviewCard/ReviewCard.tsx';
import { SummaryCard } from '#src/pages/DashboardPage/SummaryCard.tsx';
import { UpcomingCard } from '#src/pages/DashboardPage/UpcomingCard/UpcomingCard.tsx';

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
  prices: () => <PriceRises />,
  review: () => <ReviewCard />,
  bills: () => <BillsAtRisk />,
};
