import { type ReactNode, useState } from 'react';
import { Card, Grid, Skeleton, Flex, Button, Alert } from 'antd';
import { CardTitle } from '../../components/CardTitle/CardTitle.tsx';
import { type DashboardLayout, DASHBOARD_SECTIONS, type DashboardSection, valueFor } from '@budget/core';
import { useDashboard, useDashboardLayout } from '../../queries/use-queries.ts';
import { useNavigate, Link } from 'react-router';
import { usePanelState } from '../../components/SlideIn/usePanelRoute.ts';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { Balances } from './Balances/Balances.tsx';
import { WaitingForBank } from '../../components/WaitingForBank/WaitingForBank.tsx';
import { ForecastSummary, FORECAST_MONTHS } from './ForecastSummary/ForecastSummary.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { Overspent } from './Overspent/Overspent.tsx';
import { BudgetSummary } from './BudgetSummary/BudgetSummary.tsx';
import { RecentTransactions } from '../../components/RecentTransactions/RecentTransactions.tsx';
import { AllGood } from './AllGood/AllGood.tsx';
import { UpcomingPayments } from '../../components/UpcomingPayments/UpcomingPayments.tsx';
import { PossibleSchedules } from './PossibleSchedules/PossibleSchedules.tsx';
import { BillsAtRisk } from './BillsAtRisk/BillsAtRisk.tsx';
import { PageHeader } from '../../components/PageHeader/PageHeader.tsx';
import { SettingOutlined, PlusOutlined } from '@ant-design/icons';
import { ErrorBoundary } from '../../components/ErrorBoundary/ErrorBoundary.tsx';
import { Failed } from '../../components/Failed/Failed.tsx';
import { DashboardCustomiser } from '../../components/DashboardCustomiser/DashboardCustomiser.tsx';

export function card({ title, children, extra }: { title: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <Card title={<CardTitle>{title}</CardTitle>} extra={extra}>
      {children}
    </Card>
  );
}

const LAYOUT_KEY = ['dashboard-layout'];

const DEFAULT_LAYOUT: DashboardLayout = { order: [...DASHBOARD_SECTIONS], hidden: [], categories: [] };

export function DashboardPage() {
  const dashboard = useDashboard();
  const data = dashboard.data;
  const screens = Grid.useBreakpoint();
  const navigate = useNavigate();
  const panel = usePanelState();
  const layout = useDashboardLayout().data ?? DEFAULT_LAYOUT;
  const [customising, setCustomising] = useState(false);
  const save = useOptimistic({
    mutationFn: (next: DashboardLayout) => unwrap(client.settings.dashboard.$put({ json: next })),
    scope: 'dashboard-layout',
    affects: [LAYOUT_KEY],
    update: (queryClient, next) => queryClient.setQueryData(LAYOUT_KEY, next),
  });

  const sections: Record<DashboardSection, () => ReactNode> = {
    accounts: () => card({ title: 'Accounts', children: <Balances /> }),
    waiting: () => <WaitingForBank />,
    forecast: () => card({ title: 'Forecast', children: <ForecastSummary />, extra: <Muted small>Next {FORECAST_MONTHS} months</Muted> }),
    overspent: () => <Overspent />,
    summary: () =>
      card({
        title: 'Budget summary',
        children: (
          <BudgetSummary
            categories={layout.categories}
            onChoose={() => {
              setCustomising(true);
            }}
          />
        ),
        extra: <Muted small>Left this month</Muted>,
      }),
    uncategorised: () => card({ title: 'Recent', children: <RecentTransactions /> }),
    upcoming: () => (
      <Card title={<CardTitle>Coming up</CardTitle>} extra={<Muted small>Scheduled for the next 7 days</Muted>}>
        {data ? (
          data.upcoming.length === 0 ? (
            <AllGood>Nothing scheduled in the next 7 days.</AllGood>
          ) : (
            <UpcomingPayments payments={data.upcoming} />
          )
        ) : (
          <Skeleton active paragraph={{ rows: 2 }} />
        )}
        <div style={{ marginTop: 12 }}>
          <Link to="/scheduled/coming-up">View all</Link>
        </div>
      </Card>
    ),
    schedules: () => <PossibleSchedules />,
    bills: () => <BillsAtRisk />,
  };

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Home"
        extra={
          <>
            <Button
              icon={<SettingOutlined aria-hidden />}
              onClick={() => {
                setCustomising(true);
              }}
            >
              Customise
            </Button>
            {screens.md !== false && (
              <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => navigate('/add', { state: panel })}>
                Add transaction
              </Button>
            )}
          </>
        }
      />
      {dashboard.error && <Alert type="error" title={dashboard.error.message} />}
      <div className="dashboard-sections">
        {layout.order
          .filter((id) => !layout.hidden.includes(id))
          .map((id) => (
            <div key={id} className="dashboard-section" data-section={id}>
              <ErrorBoundary fallback={<Failed title="This card couldn’t be shown" />}>{valueFor(sections, id)()}</ErrorBoundary>
            </div>
          ))}
      </div>
      <DashboardCustomiser
        open={customising}
        layout={layout}
        onChange={(next) => {
          save.mutate(next);
        }}
        onClose={() => {
          setCustomising(false);
        }}
      />
    </Flex>
  );
}
