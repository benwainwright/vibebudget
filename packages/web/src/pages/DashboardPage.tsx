import {
  addDays,
  currentMonth,
  DASHBOARD_SECTIONS,
  toIsoDate,
  type Account,
  type DashboardLayout,
  type DashboardSection,
} from '@budget/core';
import { CheckCircleTwoTone, PlusOutlined, SettingOutlined, WarningTwoTone } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Grid, Skeleton, Table, Tag, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { client, unwrap } from '../api.ts';
import { ChangedNote, ChangePayment } from '../components/ChangePayment.tsx';
import { DashboardCustomiser } from '../components/DashboardCustomiser.tsx';
import { ErrorBoundary, Failed } from '../components/ErrorBoundary.tsx';
import { useForecastTargets } from '../components/ForecastReport.tsx';
import { OverduePayment } from '../components/OverduePayment.tsx';
import { PanelLink, usePanelState } from '../components/SlideIn.tsx';
import { WaitingForBank } from '../components/WaitingForBank.tsx';
import { formatDate, money } from '../format.ts';
import {
  useAccounts,
  useBudget,
  useDashboard,
  useDashboardLayout,
  useForecast,
  useOptimistic,
  usePotList,
  useScheduleSuggestions,
} from '../queries.ts';
import { ScheduleSuggestions } from './schedules/ScheduleSuggestions.tsx';
import { Amount, CardTitle, Muted, PageHeader, tableLabel } from '../ui.tsx';
import { clause, searchLink } from '../searchLink.ts';

/** Adds up balances, as long as they're in one currency. */
function total(accounts: readonly Account[]): string | null {
  const currencies = new Set(accounts.map((account) => account.currency));
  if (currencies.size !== 1) return null;
  return money(
    accounts.reduce((sum, account) => sum + account.balance, 0),
    [...currencies][0],
  );
}

function Balances() {
  const accounts = useAccounts();
  // The pots you leave out of the sidebar are left out here too.
  const hiddenPots = new Set(usePotList().data?.hiddenPotIds);
  if (accounts.error) return <Alert type="error" title={accounts.error.message} />;
  if (!accounts.data) return <Skeleton active />;
  const open = accounts.data.filter((account) => !account.closed && !account.hidden && !hiddenPots.has(account.pot?.potId as string));
  const sections = [
    { title: 'On budget', list: open.filter((account) => account.onBudget) },
    { title: 'Tracking', list: open.filter((account) => !account.onBudget) },
  ].filter((section) => section.list.length > 0);
  if (sections.length === 0) {
    return (
      <Muted>
        No accounts yet. <Link to="/accounts">Add one</Link>
      </Muted>
    );
  }
  return (
    <Flex vertical gap={16}>
      {sections.map(({ title, list }) => (
        <Table<Account>
          key={title}
          components={tableLabel(`${title} accounts`)}
          size="small"
          pagination={false}
          rowKey="id"
          dataSource={list}
          columns={[
            {
              title,
              key: 'name',
              render: (_, account) => (
                <Link to={account.pot ? `/pots/${account.pot.accountId}/${account.pot.potId}` : `/transactions?accountId=${account.id}`}>
                  {account.name}
                </Link>
              ),
            },
            {
              title: total(list),
              key: 'balance',
              align: 'right',
              render: (_, account) => <Amount value={account.balance} currency={account.currency} />,
            },
          ]}
        />
      ))}
    </Flex>
  );
}

function AllGood({ children }: { children: string }) {
  return (
    <Flex gap={8} align="center">
      <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
      <Typography.Text>{children}</Typography.Text>
    </Flex>
  );
}

/** How recent a payment must be for its pattern to show here; the Scheduled page finds older ones. */
const NEW_DAYS = 14;

/** Repeating payments that a recent transaction suggests need a schedule. Shows nothing when there are none. */
function PossibleSchedules() {
  const suggestions = useScheduleSuggestions('recent');
  const since = addDays(toIsoDate(new Date()), -NEW_DAYS);
  const recent = (suggestions.data ?? []).filter((suggestion) => suggestion.lastDate >= since);
  if (recent.length === 0) return null;
  return (
    <Card title={<CardTitle>Possible scheduled transactions</CardTitle>} extra={<Link to="/scheduled">Scheduled</Link>}>
      <Flex vertical gap={12}>
        <Muted small>These recent payments look like they repeat.</Muted>
        <ScheduleSuggestions suggestions={recent} />
      </Flex>
    </Card>
  );
}

/** Categories that have spent more than they had this month. */
function Overspent() {
  const budget = useBudget(currentMonth());
  if (budget.error) return <Alert type="error" title={budget.error.message} />;
  if (!budget.data) return <Skeleton active paragraph={{ rows: 1 }} />;
  const over = budget.data.groups.flatMap((group) => group.categories).filter((line) => !line.hidden && line.available < 0);
  if (over.length === 0) return <AllGood>No category has spent more than it had this month.</AllGood>;
  return (
    <Flex vertical gap={8} data-testid="overspent">
      {over.map((line) => (
        <Flex key={line.id} justify="space-between" gap={8} align="center">
          <Flex gap={6} align="center">
            <WarningTwoTone aria-hidden twoToneColor="#ff4d4f" />
            <Typography.Text>{line.name}</Typography.Text>
          </Flex>
          <Flex gap={12} align="center">
            <Typography.Text type="danger">{money(-line.available)} over</Typography.Text>
            <PanelLink to={`/cover/${line.id}`} aria-label={`Cover ${line.name}`}>
              Cover
            </PanelLink>
          </Flex>
        </Flex>
      ))}
    </Flex>
  );
}

/** How many still to categorise the home page lists; the rest are a tap away. */
const CATEGORISE_ROWS = 5;

/** Transactions this month and pending payments with no category, each a tap from its own page. */
function ToCategoriseList() {
  const dashboard = useDashboard();
  if (!dashboard.data) return <Skeleton active paragraph={{ rows: 1 }} />;
  const list = dashboard.data.toCategorise;
  if (list.length === 0) return <AllGood>Every transaction has a category.</AllGood>;
  return (
    <Flex vertical gap={8} data-testid="to-categorise">
      {list.slice(0, CATEGORISE_ROWS).map((item) => (
        <Flex key={item.key} justify="space-between" gap={8} align="center">
          <Flex vertical style={{ minWidth: 0 }}>
            <Typography.Text ellipsis>{item.payee}</Typography.Text>
            <Muted small>
              {formatDate(item.date)}
              {item.importId !== null && ' · Pending'}
            </Muted>
          </Flex>
          <Flex gap={12} align="center">
            <Amount value={item.amount} />
            <PanelLink to={`/categorise/${encodeURIComponent(item.key)}`} aria-label={`Categorise ${item.payee}`}>
              Categorise
            </PanelLink>
          </Flex>
        </Flex>
      ))}
      {list.length > CATEGORISE_ROWS && <PanelLink to="/categorise">{`Categorise all ${list.length}`}</PanelLink>}
    </Flex>
  );
}

/** What's left in the categories chosen for it, this month. */
function BudgetSummary({ categories, onChoose }: { categories: readonly string[]; onChoose: () => void }) {
  const budget = useBudget(currentMonth());
  if (categories.length === 0) {
    return (
      <Flex vertical gap={8} align="start">
        <Muted>Choose the categories to keep an eye on here.</Muted>
        <Button onClick={onChoose}>Choose categories</Button>
      </Flex>
    );
  }
  if (budget.error) return <Alert type="error" title={budget.error.message} />;
  if (!budget.data) return <Skeleton active paragraph={{ rows: 2 }} />;
  const lines = new Map(budget.data.groups.flatMap((group) => group.categories).map((line) => [line.id, line]));
  return (
    <Flex vertical gap={8} data-testid="budget-summary">
      {categories.flatMap((id) => {
        const line = lines.get(id);
        if (!line) return [];
        return [
          <Flex key={id} justify="space-between" gap={8} align="center" data-testid={`summary-${line.name}`}>
            <Flex vertical>
              <Typography.Text>{line.name}</Typography.Text>
              {line.target !== null && (
                <Muted small>
                  {money(line.targetFunded)} of {money(line.target)} target
                </Muted>
              )}
            </Flex>
            <Amount value={line.available} strong />
          </Flex>,
        ];
      })}
    </Flex>
  );
}

/** How far ahead the home page looks. */
const FORECAST_MONTHS = 12;

/** Whether money runs out in the year ahead, or bills need what's set aside for longer targets. */
function ForecastSummary() {
  const [targets] = useForecastTargets();
  const forecast = useForecast(FORECAST_MONTHS, targets);
  const link = <Link to={`/reports?tab=forecast&months=${FORECAST_MONTHS}`}>See the forecast</Link>;
  if (forecast.error) return <Alert type="error" title={forecast.error.message} />;
  if (!forecast.data) return <Skeleton active paragraph={{ rows: 1 }} />;
  const { firstShortDay, firstEmptyDay, lowest } = forecast.data;
  return (
    <Flex vertical gap={6} data-testid="forecast-summary">
      {firstShortDay === null ? (
        <AllGood>{`Money stays above zero for the next ${FORECAST_MONTHS} months.`}</AllGood>
      ) : (
        <Flex gap={8} align="center">
          <WarningTwoTone aria-hidden twoToneColor={firstEmptyDay ? '#ff4d4f' : '#faad14'} />
          <Typography.Text strong type={firstEmptyDay ? 'danger' : 'warning'}>
            {firstEmptyDay
              ? `Money drops below zero on ${formatDate(firstEmptyDay)}`
              : `You’d need money set aside for longer targets on ${formatDate(firstShortDay)}`}
          </Typography.Text>
        </Flex>
      )}
      {firstShortDay !== null && firstEmptyDay !== null && firstShortDay < firstEmptyDay && (
        <Typography.Text type="warning">
          You’d be using money set aside for longer targets from {formatDate(firstShortDay)}.
        </Typography.Text>
      )}
      <Muted small>
        At its lowest, on {formatDate(lowest.date)}, you’d have <Amount value={lowest.balance} />
        {lowest.setAside > 0 ? `, and ${money(lowest.setAside)} set aside for longer targets` : ''}. Targets spend{' '}
        {targets === 'funded' ? 'what’s funded for them' : 'in full'}.
      </Muted>
      {link}
    </Flex>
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
    affects: [LAYOUT_KEY],
    update: (queryClient, next) => queryClient.setQueryData(LAYOUT_KEY, next),
  });

  const card = (title: string, children: ReactNode, extra?: ReactNode) => (
    <Card title={<CardTitle>{title}</CardTitle>} extra={extra}>
      {children}
    </Card>
  );
  const sections: Record<DashboardSection, () => ReactNode> = {
    accounts: () => card('Accounts', <Balances />),
    waiting: () => <WaitingForBank />,
    forecast: () => card('Forecast', <ForecastSummary />, <Muted small>Next {FORECAST_MONTHS} months</Muted>),
    overspent: () => card('Overspent', <Overspent />, <Muted small>This month</Muted>),
    summary: () =>
      card(
        'Budget summary',
        <BudgetSummary categories={layout.categories} onChoose={() => setCustomising(true)} />,
        <Muted small>Left this month</Muted>,
      ),
    uncategorised: () => card('To categorise', <ToCategoriseList />),
    upcoming: () => (
      <Card title={<CardTitle>Coming up</CardTitle>} extra={<Muted small>Scheduled for the next 7 days</Muted>}>
        {!data ? (
          <Skeleton active paragraph={{ rows: 2 }} />
        ) : data.upcoming.length === 0 ? (
          <AllGood>Nothing scheduled in the next 7 days.</AllGood>
        ) : (
          <Flex vertical gap={6} data-testid="upcoming">
            {data.upcoming.map((payment) => (
              <Flex key={`${payment.recurringId}-${payment.due}`} vertical>
                <Flex justify="space-between" gap={8} align="center">
                  <Flex gap={6} align="center" wrap>
                    <Typography.Text style={{ minWidth: 90 }}>{formatDate(payment.date)}</Typography.Text>
                    <Link to={searchLink(clause('schedule', payment.name))}>{payment.name}</Link>
                    {payment.status === 'late' && (
                      <>
                        <Tag color="red" title="Its date has passed and no transaction has matched it yet">
                          Overdue
                        </Tag>
                        <OverduePayment payment={payment} />
                      </>
                    )}
                    <ChangePayment payment={payment} />
                  </Flex>
                  {payment.amount === null ? <Muted small>Any amount</Muted> : <Amount value={payment.amount} />}
                </Flex>
                <ChangedNote payment={payment} />
              </Flex>
            ))}
          </Flex>
        )}
      </Card>
    ),
    schedules: () => <PossibleSchedules />,
    bills: () => (
      <Card
        title={<CardTitle>Bills at risk</CardTitle>}
        extra={
          data && (
            <Muted small>
              {data.period.fromPay ? 'This pay period' : 'This month'}: {formatDate(data.period.from)} to {formatDate(data.period.to)}
            </Muted>
          )
        }
      >
        {!data ? (
          <Skeleton active paragraph={{ rows: 2 }} />
        ) : data.billsAtRisk.length === 0 ? (
          <AllGood>Every bill still to pay this period has the money for it.</AllGood>
        ) : (
          <Flex vertical gap={12}>
            {data.billsAtRisk.map((risk) => (
              <Flex key={risk.categoryId} vertical gap={2} data-testid={`risk-${risk.name}`}>
                <Flex justify="space-between" gap={8}>
                  <Flex gap={6} align="center">
                    <WarningTwoTone aria-hidden twoToneColor="#fa8c16" />
                    <Typography.Text strong>{risk.name}</Typography.Text>
                  </Flex>
                  <Flex gap={12} align="center">
                    <Typography.Text type="danger">{money(risk.short)} short</Typography.Text>
                    <PanelLink to={`/cover/${risk.categoryId}`} aria-label={`Fund ${risk.name}`}>
                      Fund
                    </PanelLink>
                  </Flex>
                </Flex>
                <Muted small>
                  {risk.available < 0
                    ? `Overspent by ${money(-risk.available)}, with ${money(risk.needed)} of bills to pay`
                    : `Has ${money(risk.available)} for ${money(risk.needed)} of bills`}
                </Muted>
                {risk.payments.map((payment) => (
                  <Flex key={`${payment.recurringId}-${payment.date}`} gap={6} align="center" style={{ paddingLeft: 22 }}>
                    <Typography.Text style={{ fontSize: 12 }}>
                      {payment.name}, {money(-(payment.amount as number))} on {formatDate(payment.date)}
                    </Typography.Text>
                    {payment.status === 'late' && <Tag color="red">Late</Tag>}
                  </Flex>
                ))}
              </Flex>
            ))}
            <Link to="/budget">Assign money in the budget</Link>
          </Flex>
        )}
      </Card>
    ),
  };

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Home"
        extra={
          <>
            <Button icon={<SettingOutlined aria-hidden />} onClick={() => setCustomising(true)}>
              Customise
            </Button>
            {
              // On a phone, the round button above the tabs does this.
              screens.md !== false && (
                <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => navigate('/add', { state: panel })}>
                  Add transaction
                </Button>
              )
            }
          </>
        }
      />
      {dashboard.error && <Alert type="error" title={dashboard.error.message} />}
      <div className="dashboard-sections">
        {layout.order
          .filter((id) => !layout.hidden.includes(id))
          .map((id) => (
            <div key={id} className="dashboard-section" data-section={id}>
              {/* One card that can't be drawn shows a notice, and the rest of the page still shows. */}
              <ErrorBoundary fallback={<Failed title="This card couldn’t be shown" />}>{sections[id]()}</ErrorBoundary>
            </div>
          ))}
      </div>
      <DashboardCustomiser
        open={customising}
        layout={layout}
        onChange={(next) => save.mutate(next)}
        onClose={() => setCustomising(false)}
      />
    </Flex>
  );
}
