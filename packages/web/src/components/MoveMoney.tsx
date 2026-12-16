import { INCOME_CATEGORY_ID, toDecimalString, type BudgetCategoryLine, type BudgetGroupLine, type Minor } from '@budget/core';
import { Button, Flex, Input, Popover, Select, Typography } from 'antd';
import { useState, type FormEvent, type ReactNode } from 'react';
import { money, parseMoneyInput } from '../format.ts';
import { PlainButton } from '../ui.tsx';

interface Props {
  category: BudgetCategoryLine;
  groups: BudgetGroupLine[];
  /** The month's unassigned money, which can cover overspending or take money back. */
  readyToAssign: Minor;
  disabled?: boolean;
  /** Moves `amount` of this month's assigned money from one category to another. */
  onMove: (move: { fromCategoryId: string; toCategoryId: string; amount: Minor }) => void;
  /** What to press: the category's available money. */
  children: ReactNode;
}

/**
 * Moves assigned money between categories in a month. Pressing an overspent
 * category's available money offers to cover it from another; pressing one
 * with money offers to move some elsewhere.
 */
export function MoveMoney({ category, groups, readyToAssign, disabled, onMove, children }: Props) {
  const overspent = category.available < 0;
  const [opened, setOpened] = useState(false);
  const [other, setOther] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const lineNamed = (id: string) => groups.flatMap((group) => group.categories).find((line) => line.id === id) as BudgetCategoryLine;
  const choices = [
    {
      label: 'Unassigned',
      title: 'Unassigned',
      options: [{ value: INCOME_CATEGORY_ID, label: `Ready to Assign (${money(readyToAssign)})` }],
    },
    ...groups.map((group) => ({
      label: group.name,
      title: group.name,
      options: group.categories
        .filter((line) => line.id !== category.id && !line.hidden)
        .map((line) => ({ value: line.id, label: `${line.name} (${money(line.available)})` })),
    })),
  ].filter((group) => group.options.length > 0);

  const open = () => {
    setOther(null);
    setText(toDecimalString(Math.abs(category.available)));
    setProblem(null);
    setOpened(true);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amount = parseMoneyInput(text);
    if (amount === null || amount <= 0 || other === null) return setProblem('Enter an amount and choose a category.');
    // Only money that's there can move, which the server checks too.
    const from = overspent ? other : category.id;
    const [name, has] =
      from === INCOME_CATEGORY_ID ? ['Ready to Assign', readyToAssign] : [lineNamed(from).name, lineNamed(from).available];
    if (amount > has) return setProblem(`${name} only has ${money(Math.max(has, 0))} to move.`);
    setOpened(false);
    onMove(
      overspent
        ? { fromCategoryId: other, toCategoryId: category.id, amount }
        : { fromCategoryId: category.id, toCategoryId: other, amount },
    );
  };

  return (
    <Popover
      open={opened}
      onOpenChange={setOpened}
      trigger="click"
      destroyOnHidden
      placement="bottomRight"
      content={
        <form onSubmit={submit}>
          <Flex vertical gap={8} style={{ width: 260 }}>
            <Typography.Text strong>
              {overspent ? `Cover ${category.name}’s overspending` : `Move money from ${category.name}`}
            </Typography.Text>
            <Input
              aria-label="Amount to move"
              size="small"
              inputMode="decimal"
              value={text}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setProblem(null);
              }}
            />
            <Select
              aria-label={overspent ? 'Take it from' : 'Move it to'}
              placeholder={overspent ? 'Take it from…' : 'Move it to…'}
              size="small"
              options={choices}
              value={other ?? undefined}
              onChange={(value: string) => {
                setOther(value);
                setProblem(null);
              }}
              showSearch={{ optionFilterProp: 'label' }}
              getPopupContainer={(node) => node.parentElement as HTMLElement}
            />
            {problem && (
              <Typography.Text type="danger" style={{ fontSize: 12 }}>
                {problem}
              </Typography.Text>
            )}
            <Button size="small" type="primary" htmlType="submit">
              Move
            </Button>
          </Flex>
        </form>
      }
    >
      <PlainButton aria-label={`Move money for ${category.name}`} disabled={disabled} onClick={open}>
        {children}
      </PlainButton>
    </Popover>
  );
}
