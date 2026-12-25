import { useParams } from 'react-router';
import { usePanelMonth } from '../../budget/usePanelMonth.ts';
import { useBudget } from '../../queries/use-queries.ts';
import { useRoutePanel } from '../../components/SlideIn/usePanelRoute.ts';
import { useMoveMoney } from '../../budget/useMoveMoney.ts';
import { useState, type ReactNode } from 'react';
import { type BudgetCategoryLine, INCOME_CATEGORY_ID, toDecimalString, definedOnly } from '@budget/core';
import { SlideIn } from '../../components/SlideIn/SlideIn.tsx';
import { Alert, Skeleton, Flex, Typography, Input } from 'antd';
import { parseMoneyInput } from '../../lib/money-input.ts';
import { type CategoryChoice, CategoryChoices } from '../../components/CategoryChoices/CategoryChoices.tsx';
import { notifySuccess } from '../../notify/notify.ts';
import { money } from '../../lib/format.ts';
import { Muted } from '../../components/Muted/Muted.tsx';

export function MovePage() {
  const { categoryId = '' } = useParams();
  const { month } = usePanelMonth();
  const budget = useBudget(month);
  const panel = useRoutePanel();
  const move = useMoveMoney(month);
  const [text, setText] = useState<string | null>(null);
  const [find, setFind] = useState('');
  const [given, setGiven] = useState<BudgetCategoryLine | null>(null);

  const slideIn = (title: string, children: ReactNode) => (
    <SlideIn {...panel} title={title}>
      {children}
    </SlideIn>
  );
  if (budget.error) return slideIn('Move money', <Alert type="error" title={budget.error.message} />);
  if (!budget.data) return slideIn('Move money', <Skeleton active />);
  const { groups, readyToAssign } = budget.data;
  const line = given ?? groups.flatMap((group) => group.categories).find((candidate) => candidate.id === categoryId);
  if (!line) return slideIn('Move money', <Alert type="warning" title="That category no longer exists." />);
  const title = `Move money from ${line.name}`;
  if (line.available <= 0) return slideIn(title, <Alert type="info" title={`${line.name} has no money to move this month.`} />);

  const amount = text === null ? line.available : parseMoneyInput(text);
  const isTooMuch = amount !== null && amount > line.available;
  const isWrong = amount === null || amount <= 0 || isTooMuch;
  const words = find.trim().toLowerCase();
  const places: CategoryChoice[] = [
    { id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Unassigned', available: readyToAssign },
    ...groups.flatMap((group) =>
      group.categories
        .filter((candidate) => candidate.id !== categoryId)
        .map(({ id, name, available }) => ({ id, name, group: group.name, available })),
    ),
  ].filter((place) => place.name.toLowerCase().includes(words));

  const give = (place: CategoryChoice) => {
    const moved = amount as number;
    move.mutate({ fromCategoryId: categoryId, toCategoryId: place.id, amount: moved });
    notifySuccess(`Moved ${money(moved)} from ${line.name} to ${place.name}`);
    setGiven(line);
    panel.onClose();
  };

  return slideIn(
    title,
    <Flex vertical gap={16}>
      <Typography.Text>
        {line.name} has {money(line.available)}.
      </Typography.Text>
      <Flex vertical gap={4}>
        <label htmlFor="move-amount" style={{ fontWeight: 500 }}>
          Amount to move
        </label>
        <Input
          id="move-amount"
          size="large"
          inputMode="decimal"
          prefix="£"
          value={text ?? toDecimalString(line.available)}
          onChange={(event) => {
            setText(event.currentTarget.value);
          }}
          {...definedOnly({ status: isWrong ? 'error' : undefined })}
        />
        {isTooMuch && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {line.name} only has {money(line.available)} to move.
          </Typography.Text>
        )}
      </Flex>
      <Flex vertical gap={4}>
        <label htmlFor="move-find" style={{ fontWeight: 500 }}>
          Find a category
        </label>
        <Input
          id="move-find"
          size="large"
          allowClear
          value={find}
          onChange={(event) => {
            setFind(event.currentTarget.value);
          }}
        />
        <Muted small>Tap where it goes.</Muted>
      </Flex>
      {places.length === 0 ? (
        <Alert type="info" title={`No category is called “${find.trim()}”.`} />
      ) : (
        <CategoryChoices label="Move it to" choices={places} disabled={isWrong || given !== null} onChoose={give} />
      )}
    </Flex>,
  );
}
