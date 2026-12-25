import { useParams, useNavigate, useLocation, type Location, Link } from 'react-router';
import { useDashboard, useBudget, useAccounts } from '../../queries/use-queries.ts';
import {
  currentMonth,
  type ToCategorise,
  type Dashboard,
  recentKey,
  type BudgetMonth,
  isPending,
  INCOME_CATEGORY_ID,
  monthOf,
} from '@budget/core';
import { useRoutePanel } from '../../components/SlideIn/usePanelRoute.ts';
import { useState, type ReactNode } from 'react';
import { useOptimistic } from '../../queries/useOptimistic.ts';
import { unwrap } from '../../api/unwrap.ts';
import { client } from '../../api/client.ts';
import { updateRecent } from '../../cache/home-lists.ts';
import { spendInBudget } from '../../budget/spend-in-budget.ts';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { Alert, Skeleton, Flex, Typography, Button, Tag, Input } from 'antd';
import { CheckCircleTwoTone } from '@ant-design/icons';
import { notifySuccess } from '../../notify/notify.ts';
import { Amount } from '../../components/Amount/Amount.tsx';
import { Muted } from '../../components/Muted/Muted.tsx';
import { formatDate } from '../../lib/format.ts';
import { billsLeft } from '../../budget/bill-risk.ts';
import { LeftNote } from './LeftNote/LeftNote.tsx';
import { searchLink } from '../../lib/search-link.ts';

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
  const isOnBudget = (item: ToCategorise) => accountOf(item)?.onBudget !== false;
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
      if (item.importId === null && isOnBudget(item)) {
        queryClient.setQueryData<BudgetMonth>(
          ['budget', month],
          (data) => data && spendInBudget({ budget: data, categoryId, amount: item.amount }),
        );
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
  const others = dashboard.data.recent.filter(
    (candidate) => candidate.categoryId === null && toDo.every((other) => other.key !== recentKey(candidate)),
  );
  const list: ToCategorise[] = [
    ...toDo,
    ...others.map((other) => ({ ...other, key: recentKey(other), importId: isPending(other) ? other.importId : null })),
  ];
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
  const rest = list.filter((other) => other !== item);
  const next = rest.at(position) ?? rest[0];
  const due = new Map(dashboard.data.billsDue.map((bills) => [bills.categoryId, bills]));
  const account = accountOf(item)?.name;
  const spent = isOnBudget(item) ? item.amount : 0;
  const isAwaitingBank = item.importId !== null;
  const words = find.trim().toLowerCase();
  const options = [
    ...(item.amount > 0
      ? [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Income', available: budget.data.readyToAssign }]
      : []),
    ...budget.data.groups.flatMap((group) =>
      group.categories.map((line) => ({ id: line.id, name: line.name, group: group.name, available: line.available })),
    ),
  ].filter((option) => option.name.toLowerCase().includes(words));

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
          {isAwaitingBank && <Tag>Pending</Tag>}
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
          {isAwaitingBank ? ' once this settles' : ''}, and whether its bills due before your next pay would still be paid.
        </Muted>
      </Flex>
      {options.length === 0 ? (
        <Alert type="info" title={`No category is called “${find.trim()}”.`} />
      ) : (
        <div role="list" aria-label="Put it in" className="cover-sources">
          {options.map((option, index) => {
            const left = option.available + spent;
            const risk = option.id === INCOME_CATEGORY_ID ? null : billsLeft(left, due.get(option.id));
            const isWarn = left < 0 || Boolean(risk?.atRisk);
            return (
              <div key={option.id} role="listitem" data-testid={`option-${option.name}`}>
                {(index === 0 || options[index - 1]?.group !== option.group) && <div className="picker-group">{option.group}</div>}
                <button
                  type="button"
                  className={isWarn ? 'picker-option picker-option-risk' : 'picker-option'}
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
        <Link to={isAwaitingBank ? '/transactions' : searchLink(`category = none and month = ${monthOf(item.date)}`)}>
          Split it, or make it a transfer, in Transactions
        </Link>
      </Flex>
    </Flex>,
  );
}
