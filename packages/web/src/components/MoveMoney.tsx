import { toDecimalString, type BudgetCategoryLine, type BudgetGroupLine, type Minor } from '@budget/core';
import { Button, Popover, Select, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useState, type FormEvent, type ReactNode } from 'react';
import { money, parseMoneyInput } from '../format.ts';

interface Props {
  category: BudgetCategoryLine;
  groups: BudgetGroupLine[];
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
export function MoveMoney({ category, groups, disabled, onMove, children }: Props) {
  const overspent = category.available < 0;
  const [opened, setOpened] = useState(false);
  const [other, setOther] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  const choices = groups
    .map((group) => ({
      group: group.name,
      items: group.categories
        .filter((line) => line.id !== category.id && !line.hidden)
        .map((line) => ({ value: line.id, label: `${line.name} (${money(line.available)})` })),
    }))
    .filter((group) => group.items.length > 0);

  const open = () => {
    setOther(null);
    setText(toDecimalString(Math.abs(category.available)));
    setInvalid(false);
    setOpened(true);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const amount = parseMoneyInput(text);
    if (amount === null || amount <= 0 || other === null) return setInvalid(true);
    setOpened(false);
    onMove(
      overspent
        ? { fromCategoryId: other, toCategoryId: category.id, amount }
        : { fromCategoryId: category.id, toCategoryId: other, amount },
    );
  };

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-end" withArrow trapFocus>
      <Popover.Target>
        <UnstyledButton aria-label={`Move money for ${category.name}`} disabled={disabled} onClick={open}>
          {children}
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <form onSubmit={submit}>
          <Stack gap="xs" w={260}>
            <Text size="sm" fw={500}>
              {overspent ? `Cover ${category.name}’s overspending` : `Move money from ${category.name}`}
            </Text>
            <TextInput
              aria-label="Amount to move"
              size="xs"
              inputMode="decimal"
              value={text}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setInvalid(false);
              }}
            />
            <Select
              aria-label={overspent ? 'Take it from' : 'Move it to'}
              placeholder={overspent ? 'Take it from…' : 'Move it to…'}
              size="xs"
              data={choices}
              value={other}
              onChange={(value) => {
                setOther(value);
                setInvalid(false);
              }}
              searchable
              comboboxProps={{ withinPortal: false }}
            />
            {invalid && (
              <Text size="xs" c="red">
                Enter an amount and choose a category.
              </Text>
            )}
            <Button size="xs" type="submit">
              Move
            </Button>
          </Stack>
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
