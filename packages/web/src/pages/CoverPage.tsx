import { currentMonth, INCOME_CATEGORY_ID, toDecimalString, type BillsDue, type BudgetMonth, type Minor } from '@budget/core';
import { CheckCircleOutlined, CheckCircleTwoTone, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Skeleton, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { SlideIn, useRoutePanel } from '../components/SlideIn.tsx';
import { formatDate, money, parseMoneyInput } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { useBudget, useDashboard, useOptimistic } from '../queries.ts';
import { moveInBudget } from './BudgetPage.tsx';
import { Amount, Muted } from '../ui.tsx';

/** Whether what a category has left still pays its bills this pay period, paid soonest first. */
export function billsLeft(left: Minor, due: BillsDue | undefined) {
  if (!due) return null;
  const short = due.needed - Math.max(left, 0);
  // Paid soonest first, so the first bill the money left can't reach is the one at risk.
  let paid = Math.max(left, 0);
  const atRisk = due.payments.find((payment) => (paid -= -(payment.amount as Minor)) < 0);
  return { needed: due.needed, spare: left - due.needed, short, atRisk };
}

/** What taking money from a category does to the bills it still has to pay this pay period. */
export function billRisk(available: Minor, taking: Minor, due: BillsDue | undefined) {
  const risk = billsLeft(available - Math.min(taking, available), due);
  return risk && { ...risk, spare: available - risk.needed };
}

/** Under a category you could take from or spend in: whether its bills would still be covered. */
export function RiskNote({ risk }: { risk: ReturnType<typeof billRisk> }) {
  if (!risk) return null;
  if (risk.atRisk) {
    return (
      <Typography.Text type="danger" style={{ fontSize: 12 }}>
        <WarningOutlined aria-hidden /> Puts {risk.atRisk.name} at risk, due {formatDate(risk.atRisk.date)}: its bills would be{' '}
        {money(risk.short)} short
      </Typography.Text>
    );
  }
  return (
    <Typography.Text type="success" style={{ fontSize: 12 }}>
      <CheckCircleOutlined aria-hidden /> Its {money(risk.needed)} of bills stay covered. {money(risk.spare)} is spare.
    </Typography.Text>
  );
}

/**
 * Slides in over the home page, for covering a category that has spent more
 * than it had, or can't pay the bills still to come this pay period: tap
 * where the money comes from and it moves.
 */
export function CoverPage() {
  const { categoryId = '' } = useParams();
  const month = currentMonth();
  const budget = useBudget(month);
  const dashboard = useDashboard();
  const panel = useRoutePanel();
  const [text, setText] = useState<string | null>(null);
  const move = useOptimistic({
    mutationFn: (input: { fromCategoryId: string; toCategoryId: string; amount: Minor }) =>
      unwrap(client.budget[':month'].move.$post({ param: { month }, json: input })),
    affects: [['budget'], ['dashboard']],
    update: (queryClient, input) => queryClient.setQueryData<BudgetMonth>(['budget', month], (data) => data && moveInBudget(data, input)),
  });

  const slideIn = (title: string, children: ReactNode) => (
    <SlideIn {...panel} title={title}>
      {children}
    </SlideIn>
  );
  if (budget.error) return slideIn('Cover', <Alert type="error" title={budget.error.message} />);
  if (!budget.data) return slideIn('Cover', <Skeleton active />);
  const lines = budget.data.groups.flatMap((group) => group.categories);
  const line = lines.find((candidate) => candidate.id === categoryId);
  if (!line) return slideIn('Cover', <Alert type="warning" title="That category no longer exists." />);

  // Bills still to pay this period, which the dashboard knows; the rest comes from the budget, so it follows each move at once.
  const bills = dashboard.data?.billsAtRisk.find((risk) => risk.categoryId === categoryId)?.needed ?? 0;
  const dueIn = new Map(dashboard.data?.billsDue.map((due) => [due.categoryId, due]));
  const over = Math.max(-line.available, 0);
  const short = Math.max(over, bills - Math.max(line.available, 0));
  const amount = text === null ? short : parseMoneyInput(text);

  const sources = [
    ...(budget.data.readyToAssign > 0
      ? [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Unassigned', available: budget.data.readyToAssign }]
      : []),
    ...budget.data.groups.flatMap((group) =>
      group.categories
        .filter((candidate) => candidate.id !== categoryId && candidate.available > 0)
        .map((candidate) => ({ id: candidate.id, name: candidate.name, group: group.name, available: candidate.available })),
    ),
  ];

  const take = (source: (typeof sources)[number]) => {
    const moved = Math.min(amount as Minor, source.available);
    move.mutate({ fromCategoryId: source.id, toCategoryId: categoryId, amount: moved });
    notifySuccess(`Moved ${money(moved)} from ${source.name} to ${line.name}`);
    setText(null);
    // Covered: back to the home page, where the warning has gone.
    if (moved >= short) panel.onClose();
  };

  return slideIn(
    `Cover ${line.name}`,
    <Flex vertical gap={16}>
      {short === 0 ? (
        <Flex vertical gap={12} align="start">
          <Flex gap={8} align="center">
            <CheckCircleTwoTone aria-hidden twoToneColor="#52c41a" />
            <Typography.Text>{line.name} has what it needs.</Typography.Text>
          </Flex>
          <Button type="primary" onClick={panel.onClose}>
            Back to Home
          </Button>
        </Flex>
      ) : (
        <>
          <Typography.Text data-testid="cover-need">
            {over > 0 && bills === 0
              ? `${line.name} has spent ${money(over)} more than it had.`
              : over > 0
                ? `${line.name} is ${money(over)} overspent, and ${money(short)} short with its bills still to pay.`
                : `${line.name} has ${money(line.available)} for ${money(bills)} of bills still to pay, ${money(short)} short.`}
          </Typography.Text>
          <Flex vertical gap={4}>
            <label htmlFor="cover-amount" style={{ fontWeight: 500 }}>
              Amount to move
            </label>
            <Input
              id="cover-amount"
              size="large"
              inputMode="decimal"
              prefix="£"
              value={text ?? toDecimalString(short)}
              onChange={(event) => setText(event.currentTarget.value)}
              status={amount === null || amount <= 0 ? 'error' : undefined}
            />
            <Muted small>
              Tap where it comes from. If that has less, it gives what it has. Each says whether its own bills due before your next pay
              would still be covered.
            </Muted>
          </Flex>
          {sources.length === 0 ? (
            <Alert type="warning" title="No category has money left to move this month." />
          ) : (
            <div role="list" aria-label="Take it from" className="cover-sources">
              {sources.map((source, index) => {
                const risk = billRisk(source.available, amount !== null && amount > 0 ? amount : 0, dueIn.get(source.id));
                return (
                  <div key={source.id} role="listitem" data-testid={`source-${source.name}`}>
                    {(index === 0 || sources[index - 1]?.group !== source.group) && <div className="picker-group">{source.group}</div>}
                    <button
                      type="button"
                      className={risk?.atRisk ? 'picker-option picker-option-risk' : 'picker-option'}
                      disabled={amount === null || amount <= 0}
                      aria-label={`Take it from ${source.name}`}
                      aria-describedby={risk ? `risk-${source.id}` : undefined}
                      onClick={() => take(source)}
                    >
                      <Flex vertical align="start" gap={2} style={{ textAlign: 'left' }}>
                        <span>{source.name}</span>
                        <span id={`risk-${source.id}`}>
                          <RiskNote risk={risk} />
                        </span>
                      </Flex>
                      <Amount value={source.available} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </Flex>,
  );
}
