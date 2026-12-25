import { definedOnly, currentMonth, INCOME_CATEGORY_ID, toDecimalString, type BillsDue, type BudgetMonth, type Minor } from '@budget/core';
import { CheckCircleOutlined, CheckCircleTwoTone, WarningOutlined } from '@ant-design/icons';
import { Alert, Button, Flex, Input, Skeleton, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { client, unwrap } from '../api.ts';
import { CategoryChoices, type CategoryChoice } from '../components/CategoryChoices.tsx';
import { SlideIn, useRoutePanel } from '../components/SlideIn.tsx';
import { formatDate, money, parseMoneyInput } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { useBudget, useDashboard, useOptimistic } from '../queries.ts';
import { moveInBudget } from './BudgetPage.tsx';
import { Muted } from '../ui.tsx';

export function billsLeft(left: Minor, due: BillsDue | undefined) {
  if (!due) return null;
  const short = due.needed - Math.max(left, 0);
  let paid = Math.max(left, 0);
  const atRisk = due.payments.find((payment) => (paid -= -(payment.amount as Minor)) < 0);
  return { needed: due.needed, spare: left - due.needed, short, atRisk };
}

export function billRisk({ available, taking, due }: { available: Minor; taking: Minor; due: BillsDue | undefined }) {
  const risk = billsLeft(available - Math.min(taking, available), due);
  return risk && { ...risk, spare: available - risk.needed };
}

export function RiskNote({ risk }: { risk: NonNullable<ReturnType<typeof billRisk>> }) {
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

export function usePanelMonth() {
  const named = useSearchParams()[0].get('month');
  return { month: named ?? currentMonth(), fromBudget: named !== null };
}

export function useMoveMoney(month: string) {
  return useOptimistic({
    mutationFn: (input: { fromCategoryId: string; toCategoryId: string; amount: Minor }) =>
      unwrap(client.budget[':month'].move.$post({ param: { month }, json: input })),
    affects: [['budget'], ['dashboard']],
    update: (queryClient, input) => queryClient.setQueryData<BudgetMonth>(['budget', month], (data) => data && moveInBudget(data, input)),
  });
}

export function CoverPage() {
  const { categoryId = '' } = useParams();
  const { month, fromBudget } = usePanelMonth();
  const budget = useBudget(month);
  const dashboard = useDashboard();
  const panel = useRoutePanel();
  const [text, setText] = useState<string | null>(null);
  const move = useMoveMoney(month);

  const slideIn = (title: string, children: ReactNode) => (
    <SlideIn {...panel} title={title}>
      {children}
    </SlideIn>
  );
  if (budget.error) return slideIn('Cover', <Alert type="error" title={budget.error.message} />);
  const isNow = month === currentMonth();
  if (!budget.data || (isNow && dashboard.isPending)) return slideIn('Cover', <Skeleton active />);
  const lines = budget.data.groups.flatMap((group) => group.categories);
  const line = lines.find((candidate) => candidate.id === categoryId);
  if (!line) return slideIn('Cover', <Alert type="warning" title="That category no longer exists." />);

  const known = isNow ? dashboard.data : undefined;
  const bills = known?.billsAtRisk.find((risk) => risk.categoryId === categoryId)?.needed ?? 0;
  const dueIn = new Map(known?.billsDue.map((due) => [due.categoryId, due]));
  const over = Math.max(-line.available, 0);
  const short = Math.max(over, bills - Math.max(line.available, 0));
  const amount = text === null ? short : parseMoneyInput(text);

  const lineGroup = budget.data.groups.find((group) => group.categories.includes(line));
  const from = ({ id, name, group, available }: { id: string; name: string; group: string; available: Minor }) => {
    const risk = billRisk({ available, taking: amount !== null && amount > 0 ? amount : 0, due: dueIn.get(id) });
    return { id, name, group, available, note: risk && <RiskNote risk={risk} />, warn: Boolean(risk?.atRisk) };
  };
  const sources = [
    ...(budget.data.readyToAssign > 0
      ? [
          {
            rank: 1,
            choices: [from({ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Unassigned', available: budget.data.readyToAssign })],
          },
        ]
      : []),
    ...budget.data.groups.map((group) => {
      const choices = group.categories
        .filter((candidate) => candidate.id !== categoryId && candidate.available > 0)
        .map((candidate) => from({ id: candidate.id, name: candidate.name, group: group.name, available: candidate.available }));
      return { rank: group === lineGroup ? 0 : choices.some((choice) => choice.warn) ? 2 : 1, choices };
    }),
  ]
    .toSorted((first, second) => first.rank - second.rank)
    .flatMap((group) => group.choices);

  const take = (source: CategoryChoice) => {
    const moved = Math.min(amount as Minor, source.available);
    move.mutate({ fromCategoryId: source.id, toCategoryId: categoryId, amount: moved });
    notifySuccess(`Moved ${money(moved)} from ${source.name} to ${line.name}`);
    setText(null);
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
            {fromBudget ? 'Back to Budget' : 'Back to Home'}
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
              onChange={(event) => {
                setText(event.currentTarget.value);
              }}
              {...definedOnly({ status: amount === null || amount <= 0 ? 'error' : undefined })}
            />
            <Muted small>
              Tap where it comes from. If that has less, it gives what it has.
              {isNow && ' Each says whether its own bills due before your next pay would still be covered.'}
            </Muted>
          </Flex>
          {sources.length === 0 ? (
            <Alert type="warning" title="No category has money left to move this month." />
          ) : (
            <CategoryChoices label="Take it from" choices={sources} disabled={amount === null || amount <= 0} onChoose={take} />
          )}
        </>
      )}
    </Flex>,
  );
}
