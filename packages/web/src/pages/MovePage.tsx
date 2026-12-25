import { INCOME_CATEGORY_ID, toDecimalString, type BudgetCategoryLine } from '@budget/core';
import { Alert, Flex, Input, Skeleton, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { useParams } from 'react-router';
import { CategoryChoices, type CategoryChoice } from '../components/CategoryChoices.tsx';
import { SlideIn, useRoutePanel } from '../components/SlideIn.tsx';
import { money, parseMoneyInput } from '../format.ts';
import { notifySuccess } from '../notify.ts';
import { useBudget } from '../queries.ts';
import { Muted } from '../ui.tsx';
import { useMoveMoney, usePanelMonth } from './CoverPage.tsx';

/**
 * Slides in over the budget, for moving some of what a category has to
 * another, or back to Ready to Assign: tap where it goes and it moves.
 */
export function MovePage() {
  const { categoryId = '' } = useParams();
  const { month } = usePanelMonth();
  const budget = useBudget(month);
  const panel = useRoutePanel();
  const move = useMoveMoney(month);
  const [text, setText] = useState<string | null>(null);
  const [find, setFind] = useState('');
  // What it was as its money moved, to keep showing while the panel slides away.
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
  // Only money that's there can move, which the server checks too.
  const tooMuch = amount !== null && amount > line.available;
  const wrong = amount === null || amount <= 0 || tooMuch;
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
          status={wrong ? 'error' : undefined}
        />
        {tooMuch && (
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
        <CategoryChoices label="Move it to" choices={places} disabled={wrong || given !== null} onChoose={give} />
      )}
    </Flex>,
  );
}
