import {
  currentMonth,
  INCOME_CATEGORY_ID,
  isPending,
  monthOf,
  recentKey,
  type BudgetMonth,
  type Dashboard,
  type Minor,
  type ToCategorise,
} from '@budget/core';
import { CheckCircleTwoTone, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Skeleton, Tag, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useParams, type Location } from 'react-router';
import { client, unwrap } from '../api.ts';
import { updateRecent } from '../cache.ts';
import { SlideIn, useRoutePanel } from '../components/SlideIn.tsx';
import { formatDate, money } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { useAccounts, useBudget, useDashboard, useOptimistic } from '../queries.ts';
import { searchLink } from '../searchLink.ts';
import { Amount, Muted } from '../ui.tsx';
import { billsLeft, RiskNote } from './CoverPage.tsx';

/** Puts a transaction's amount into a category of the budget, as the server will once it has its category. */
export function spendInBudget(budget: BudgetMonth, categoryId: string, amount: Minor): BudgetMonth {
  if (categoryId === INCOME_CATEGORY_ID) return { ...budget, readyToAssign: budget.readyToAssign + amount };
  return {
    ...budget,
    groups: budget.groups.map((group) => ({
      ...group,
      categories: group.categories.map((line) =>
        line.id === categoryId ? { ...line, activity: line.activity + amount, available: line.available + amount } : line,
      ),
    })),
  };
}

/** Under a category: what it would have left, and whether that still pays its bills this pay period. */
function LeftNote({ left, risk }: { left: Minor; risk: ReturnType<typeof billsLeft> }) {
  if (left < 0) {
    return (
      <Typography.Text type="danger" style={{ fontSize: 12 }}>
        <WarningOutlined aria-hidden /> Would be {money(-left)} overspent
      </Typography.Text>
    );
  }
  if (risk) return <RiskNote risk={risk} />;
  return <Muted small>{money(left)} left after this</Muted>;
}

/**
 * Slides in over the home page, for giving the transactions the home page lists
 * a category, one after another: each category shows what it has, what it
 * would have after this one, and whether its bills would still be paid.
 */
export function CategorisePage() {
  const { key } = useParams();
  const dashboard = useDashboard();
  const month = currentMonth();
  const budget = useBudget(month);
  const accounts = useAccounts();
  const navigate = useNavigate();
  const { state } = useLocation() as Location<unknown>;
  const panel = useRoutePanel();
  const [find, setFind] = useState('');
  const accountOf = (item: ToCategorise) => accounts.data?.find((candidate) => candidate.id === item.accountId);
  const onBudget = (item: ToCategorise) => accountOf(item)?.onBudget !== false;
  const categorise = useOptimistic({
    mutationFn: ({ item, categoryId }: { item: ToCategorise; categoryId: string }): Promise<unknown> =>
      item.importId === null
        ? unwrap(client.transactions[':id'].$patch({ param: { id: item.key }, json: { categoryId, transferAccountId: null } }))
        : unwrap(
            client.pending[':accountId'][':importId'].$put({
              param: { accountId: item.accountId, importId: item.importId },
              json: { categoryId, transferAccountId: null },
            }),
          ),
    affects: [['dashboard'], ['budget'], ['transactions'], ['pending']],
    update: (queryClient, { item, categoryId }) => {
      queryClient.setQueryData<Dashboard>(
        ['dashboard'],
        (data) => data && { ...data, toCategorise: data.toCategorise.filter((other) => other.key !== item.key) },
      );
      updateRecent(queryClient, (other) => (recentKey(other) === item.key ? { ...other, categoryId } : other));
      // Pending payments count once they settle, and those in accounts off the budget never do.
      if (item.importId === null && onBudget(item)) {
        queryClient.setQueryData<BudgetMonth>(['budget', month], (data) => data && spendInBudget(data, categoryId, item.amount));
      }
    },
  });

  const slideIn = (title: string, children: ReactNode) => (
    <SlideIn {...panel} title={title}>
      {children}
    </SlideIn>
  );
  if (dashboard.error) return slideIn('Categorise', <Alert type="error" title={dashboard.error.message} />);
  if (budget.error) return slideIn('Categorise', <Alert type="error" title={budget.error.message} />);
  if (!dashboard.data || !budget.data) return slideIn('Categorise', <Skeleton active />);
  const toDo = dashboard.data.toCategorise;
  // The home page also lists ones from earlier months, or in accounts off the budget, which come after those.
  const others = dashboard.data.recent.filter(
    (candidate) => candidate.categoryId === null && !toDo.some((other) => other.key === recentKey(candidate)),
  );
  const list: ToCategorise[] = [
    ...toDo,
    ...others.map((other) => ({ ...other, key: recentKey(other), importId: isPending(other) ? other.importId : null })),
  ];
  // One already done, or none named: the first still to do.
  const item = list.find((candidate) => candidate.key === key) ?? list[0];
  if (!item) {
    return slideIn(
      'Categorise',
      <Flex vertical gap={16} align="start">
        <Flex gap={8} align="center">
          <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
          <Typography.Text>Every transaction has a category.</Typography.Text>
        </Flex>
        <Button type="primary" onClick={panel.onClose}>
          Back to Home
        </Button>
      </Flex>,
    );
  }

  const position = list.indexOf(item);
  // The one after it, or back round to the first.
  const rest = list.filter((other) => other !== item);
  const next = rest[position] ?? rest[0];
  const due = new Map(dashboard.data.billsDue.map((bills) => [bills.categoryId, bills]));
  const account = accountOf(item)?.name;
  const spent = onBudget(item) ? item.amount : 0;
  const pending = item.importId !== null;
  const words = find.trim().toLowerCase();
  const options = [
    // Money in is most often income.
    ...(item.amount > 0
      ? [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Income', available: budget.data.readyToAssign }]
      : []),
    ...budget.data.groups.flatMap((group) =>
      group.categories.map((line) => ({ id: line.id, name: line.name, group: group.name, available: line.available })),
    ),
  ].filter((option) => option.name.toLowerCase().includes(words));

  // In place of this one, so going back always goes home rather than through each one done.
  const open = (other: ToCategorise) => void navigate(`/categorise/${encodeURIComponent(other.key)}`, { replace: true, state });
  const choose = (option: (typeof options)[number]) => {
    categorise.mutate({ item, categoryId: option.id });
    notifySuccess(`Put ${item.payee} in ${option.name}`);
    setFind('');
    if (next) open(next);
    else panel.onClose();
  };
  const skip = next && (
    <Button
      onClick={() => {
        open(next);
      }}
      aria-label="Skip this one"
    >
      Skip
    </Button>
  );

  return slideIn(
    `Categorise ${item.payee}`,
    <Flex vertical gap={16}>
      <Flex vertical gap={4} data-testid="categorise-item">
        <Flex justify="space-between" align="baseline" gap={8}>
          <span style={{ fontSize: 20 }}>
            <Amount value={item.amount} strong />
          </span>
          <Muted small>
            {position + 1} of {list.length}
          </Muted>
        </Flex>
        <Flex gap={6} align="center" wrap>
          <Typography.Text>{formatDate(item.date)}</Typography.Text>
          {account && <Muted>· {account}</Muted>}
          {pending && <Tag>Pending</Tag>}
        </Flex>
        {item.memo && <Muted small>{item.memo}</Muted>}
      </Flex>
      <Flex vertical gap={4}>
        <label htmlFor="categorise-find" style={{ fontWeight: 500 }}>
          Find a category
        </label>
        <Input
          id="categorise-find"
          size="large"
          allowClear
          value={find}
          onChange={(event) => {
            setFind(event.currentTarget.value);
          }}
        />
        <Muted small>
          Tap the category it belongs in. Each says what it would have left
          {pending ? ' once this settles' : ''}, and whether its bills due before your next pay would still be paid.
        </Muted>
      </Flex>
      {options.length === 0 ? (
        <Alert type="info" title={`No category is called “${find.trim()}”.`} />
      ) : (
        <div role="list" aria-label="Put it in" className="cover-sources">
          {options.map((option, index) => {
            const left = option.available + spent;
            const risk = option.id === INCOME_CATEGORY_ID ? null : billsLeft(left, due.get(option.id));
            const warn = left < 0 || Boolean(risk?.atRisk);
            return (
              <div key={option.id} role="listitem" data-testid={`option-${option.name}`}>
                {(index === 0 || options[index - 1]?.group !== option.group) && <div className="picker-group">{option.group}</div>}
                <button
                  type="button"
                  className={warn ? 'picker-option picker-option-risk' : 'picker-option'}
                  aria-label={`Put it in ${option.name}`}
                  aria-describedby={`left-${option.id}`}
                  onClick={() => {
                    choose(option);
                  }}
                >
                  <Flex vertical align="start" gap={2} style={{ textAlign: 'left' }}>
                    <span>{option.name}</span>
                    <span id={`left-${option.id}`}>
                      <LeftNote left={left} risk={risk} />
                    </span>
                  </Flex>
                  <Amount value={option.available} />
                </button>
              </div>
            );
          })}
        </div>
      )}
      <Flex gap={8} align="center" wrap>
        {skip}
        <Link to={pending ? '/transactions' : searchLink(`category = none and month = ${monthOf(item.date)}`)}>
          Split it, or make it a transfer, in Transactions
        </Link>
      </Flex>
    </Flex>,
  );
}
