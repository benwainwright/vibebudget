import { addDays, toIsoDate, type Account } from '@budget/core';
import { CheckCircleTwoTone, PlusOutlined, WarningTwoTone } from '@ant-design/icons';
import { Alert, Button, Card, Col, Flex, Grid, Row, Skeleton, Table, Tag, Typography } from 'antd';
import { Link, useNavigate } from 'react-router';
import { WaitingForBank } from '../components/WaitingForBank.tsx';
import { formatDate, money } from '../format.ts';
import { useAccounts, useDashboard, useScheduleSuggestions } from '../queries.ts';
import { ScheduleSuggestions } from './RecurringPage.tsx';
import { Amount, CardTitle, Muted, PageHeader, tableLabel } from '../ui.tsx';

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
  if (accounts.error) return <Alert type="error" title={accounts.error.message} />;
  if (!accounts.data) return <Skeleton active />;
  const open = accounts.data.filter((account) => !account.closed && !account.hidden);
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
              render: (_, account) => <Link to={`/transactions?accountId=${account.id}`}>{account.name}</Link>,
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

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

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
  const suggestions = useScheduleSuggestions();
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

export function DashboardPage() {
  const dashboard = useDashboard();
  const data = dashboard.data;
  const screens = Grid.useBreakpoint();
  const navigate = useNavigate();

  return (
    <Flex vertical gap={16}>
      <PageHeader
        title="Home"
        extra={
          // On a phone, the round button above the tabs does this.
          screens.md !== false && (
            <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => navigate('/add')}>
              Add transaction
            </Button>
          )
        }
      />
      {dashboard.error && <Alert type="error" title={dashboard.error.message} />}
      <Row gutter={[16, 16]}>
        <Col xs={24} lg={12}>
          <Card title={<CardTitle>Accounts</CardTitle>}>
            <Balances />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Flex vertical gap={16}>
            <WaitingForBank />
            <Card title={<CardTitle>To categorise</CardTitle>}>
              {!data ? (
                <Skeleton active paragraph={{ rows: 1 }} />
              ) : data.uncategorised === 0 && data.uncategorisedPending === 0 ? (
                <AllGood>Every transaction has a category.</AllGood>
              ) : (
                <Flex vertical gap={4}>
                  {data.uncategorised > 0 && (
                    <Typography.Text>
                      {plural(data.uncategorised, 'transaction this month needs', 'transactions this month need')} a category.{' '}
                      <Link to={`/transactions?uncategorised=true&month=${data.month}`}>Categorise them</Link>
                    </Typography.Text>
                  )}
                  {data.uncategorisedPending > 0 && (
                    <Typography.Text>
                      {plural(data.uncategorisedPending, 'pending payment has', 'pending payments have')} no category yet.{' '}
                      <Link to="/transactions">See them</Link>
                    </Typography.Text>
                  )}
                </Flex>
              )}
            </Card>

            <Card title={<CardTitle>Coming up</CardTitle>} extra={<Muted small>Scheduled for the next 7 days</Muted>}>
              {!data ? (
                <Skeleton active paragraph={{ rows: 2 }} />
              ) : data.upcoming.length === 0 ? (
                <AllGood>Nothing scheduled in the next 7 days.</AllGood>
              ) : (
                <Flex vertical gap={6} data-testid="upcoming">
                  {data.upcoming.map((payment) => (
                    <Flex key={`${payment.recurringId}-${payment.date}`} justify="space-between" gap={8} align="center">
                      <Flex gap={6} align="center" wrap>
                        <Typography.Text style={{ minWidth: 90 }}>{formatDate(payment.date)}</Typography.Text>
                        <Link to={`/transactions?recurringId=${payment.recurringId}&accountId=all`}>{payment.name}</Link>
                        {payment.status === 'late' && (
                          <Tag color="red" title="Its date has passed and no transaction has matched it yet">
                            Overdue
                          </Tag>
                        )}
                      </Flex>
                      {payment.amount === null ? <Muted small>Any amount</Muted> : <Amount value={payment.amount} />}
                    </Flex>
                  ))}
                </Flex>
              )}
            </Card>

            <PossibleSchedules />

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
                        <Typography.Text type="danger">{money(risk.short)} short</Typography.Text>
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
          </Flex>
        </Col>
      </Row>
    </Flex>
  );
}
